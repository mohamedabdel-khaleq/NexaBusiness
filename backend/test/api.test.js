const assert = require("node:assert/strict");
const { after, before, beforeEach, test } = require("node:test");
const bcrypt = require("bcrypt");
const http = require("node:http");
const Module = require("node:module");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const demoData = require("../../docs/demo-data.json");

const jwtSecret = "nexabusiness-api-test-secret";
process.env.JWT_SECRET = jwtSecret;
const allowedTestOrigin = "https://allowed.example.test";
const originalCorsOrigin = process.env.CORS_ORIGIN;
process.env.CORS_ORIGIN = allowedTestOrigin;

const customers = new Map();
let nextCustomerId = 1;
let passwordHash;
let customerSalesQueryCount = 0;

const adminPermissions = [
  "sales.read",
  "customers.read",
  "customers.create",
  "customers.update",
  "customers.delete",
  "support.read",
  "support.create",
  "support.update",
  "products.read",
  "categories.read",
  "inventory.read",
  "employees.read",
  "payments.read",
  "users.manage",
  "assistant.use",
];
const readOnlyPermissions = ["sales.read"];

const roleForUser = (id) => {
  const permissions =
    id === 1
      ? adminPermissions
      : id === 3
        ? ["customers.read"]
        : readOnlyPermissions;
  return {
    name: id === 1 ? "ADMIN" : "USER",
    permissions: permissions.map((name) => ({ name })),
  };
};

const customerRecord = (id, fields = {}) => ({
  ...demoData.customers[0],
  id,
  createdAt: new Date(demoData.customers[0].createdAt),
  ...fields,
});

const fakePrisma = {
  user: {
    findUnique: async ({ where }) => {
      if (where.email && where.email !== "admin@example.test") {
        return null;
      }

      const id = where.id || 1;
      return {
        id,
        name: id === 1 ? "Demo Admin" : "Read-only User",
        email: id === 1 ? "admin@example.test" : "reader@example.test",
        password: passwordHash,
        roleId: id === 1 ? 1 : id === 3 ? 3 : 2,
        role: roleForUser(id),
      };
    },
  },
  customer: {
    create: async ({ data }) => {
      const customer = customerRecord(nextCustomerId++, data);
      customers.set(customer.id, customer);
      return customer;
    },
    findMany: async ({ skip = 0, take = 10 }) =>
      Array.from(customers.values()).slice(skip, skip + take),
    count: async ({ where = {} } = {}) =>
      where.createdAt ? 3 : customers.size,
    findUnique: async ({ where, include }) => {
      const customer = customers.get(where.id);
      if (!customer) return null;
      if (!include?.sales) return customer;

      return {
        ...customer,
        sales: [
          {
            id: 21,
            createdAt: new Date("2026-02-01T10:00:00.000Z"),
            totalAmount: 125,
            status: "COMPLETED",
            items: [
              {
                quantity: 1,
                subtotal: 125,
                product: {
                  id: demoData.products[0].id,
                  name: demoData.products[0].name,
                  sku: demoData.products[0].sku,
                },
              },
            ],
          },
        ],
      };
    },
    findFirst: async () => null,
    update: async ({ where, data }) => {
      const updatedCustomer = {
        ...customers.get(where.id),
        ...data,
      };
      customers.set(where.id, updatedCustomer);
      return updatedCustomer;
    },
    delete: async ({ where }) => {
      const customer = customers.get(where.id);
      customers.delete(where.id);
      return customer;
    },
  },
  product: {
    count: async ({ where } = {}) => (where?.stock ? 2 : 12),
    findMany: async () => demoData.products,
  },
  employee: {
    count: async () => 4,
  },
  payment: {
    count: async () => 10,
    aggregate: async () => ({ _sum: { amount: 400 } }),
  },
  sale: {
    count: async ({ where = {} }) => {
      if (where.customerId) {
        customerSalesQueryCount += 1;
        return 2;
      }
      if (!where.createdAt) return 20;

      const date = where.createdAt.gte;
      const now = new Date();
      if (
        date.getUTCMonth() === now.getUTCMonth() &&
        date.getUTCDate() === now.getUTCDate()
      ) {
        return 2;
      }
      return date.getUTCMonth() === now.getUTCMonth() ? 7 : 5;
    },
    aggregate: async ({ where = {} }) => {
      if (where.customerId) {
        customerSalesQueryCount += 1;
        return { _sum: { totalAmount: 250 } };
      }
      if (!where.createdAt) return { _sum: { totalAmount: 1200 } };

      const date = where.createdAt.gte;
      const now = new Date();
      if (
        date.getUTCMonth() === now.getUTCMonth() &&
        date.getUTCDate() === now.getUTCDate()
      ) {
        return { _sum: { totalAmount: 200 } };
      }
      return {
        _sum: {
          totalAmount: date.getUTCMonth() === now.getUTCMonth() ? 700 : 600,
        },
      };
    },
  },
  supportTicket: {
    findUnique: async () => ({ id: 44 }),
  },
  supportMessage: {
    create: async ({ data }) => ({ id: 3, ...data }),
  },
  $queryRaw: async () => [
    { date: "2026-11-27", salesCount: 2, amount: 200 },
  ],
};

const prismaModulePath = path.resolve(__dirname, "../src/config/prisma.js");
const originalModuleLoad = Module._load;
Module._load = function loadWithFakePrisma(request, parent, isMain) {
  if (
    parent &&
    Module._resolveFilename(request, parent, isMain) === prismaModulePath
  ) {
    return fakePrisma;
  }
  return originalModuleLoad.call(this, request, parent, isMain);
};

let app;
try {
  app = require("../src/app");
} finally {
  Module._load = originalModuleLoad;
  if (originalCorsOrigin === undefined) {
    delete process.env.CORS_ORIGIN;
  } else {
    process.env.CORS_ORIGIN = originalCorsOrigin;
  }
}
app.set("trust proxy", "loopback");

let server;
let baseUrl;

before(async () => {
  passwordHash = await bcrypt.hash("test-password", 4);
  server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

beforeEach(() => {
  customers.clear();
  nextCustomerId = 1;
  customerSalesQueryCount = 0;
});

after(async () => {
  if (!server) return;
  await new Promise((resolve) => server.close(resolve));
});

const tokenFor = (id) =>
  jwt.sign(
    {
      id,
      email: id === 1 ? "admin@example.test" : "reader@example.test",
      roleId: id === 1 ? 1 : id === 3 ? 3 : 2,
    },
    jwtSecret,
    { expiresIn: "5m" }
  );

const request = (route, { method = "GET", token, body, headers = {} } = {}) =>
  fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

test("authentication returns permissions and rejects invalid credentials", async () => {
  const response = await request("/auth/login", {
    method: "POST",
    body: { email: "admin@example.test", password: "test-password" },
  });
  assert.equal(response.status, 200);

  const result = await response.json();
  assert.ok(result.token);
  assert.equal(result.user.roleName, "ADMIN");
  assert.ok(result.user.permissions.includes("assistant.use"));

  const currentUserResponse = await request("/auth/me", {
    token: result.token,
  });
  assert.equal(currentUserResponse.status, 200);
  const currentUser = await currentUserResponse.json();
  assert.ok(currentUser.user.permissions.includes("customers.read"));

  const invalidLogin = await request("/auth/login", {
    method: "POST",
    body: { email: "admin@example.test", password: "wrong-password" },
  });
  assert.equal(invalidLogin.status, 401);

  const invalidRegistration = await request("/auth/register", {
    method: "POST",
    body: { name: "x", email: "invalid", password: "123" },
  });
  assert.equal(invalidRegistration.status, 400);
});

test("authentication rate limits failed sign-in and invalid registration attempts", async () => {
  const loginHeaders = { "X-Forwarded-For": "192.0.2.10" };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await request("/auth/login", {
      method: "POST",
      headers: loginHeaders,
      body: { email: "missing@example.test", password: "wrong-password" },
    });
    assert.equal(response.status, 401);
  }
  const blockedLogin = await request("/auth/login", {
    method: "POST",
    headers: loginHeaders,
    body: { email: "missing@example.test", password: "wrong-password" },
  });
  assert.equal(blockedLogin.status, 429);

  const registrationHeaders = { "X-Forwarded-For": "192.0.2.11" };
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await request("/auth/register", {
      method: "POST",
      headers: registrationHeaders,
      body: { name: "x", email: "invalid", password: "123" },
    });
    assert.equal(response.status, 400);
  }
  const blockedRegistration = await request("/auth/register", {
    method: "POST",
    headers: registrationHeaders,
    body: { name: "x", email: "invalid", password: "123" },
  });
  assert.equal(blockedRegistration.status, 429);
});

test("CORS allows configured origins and blocks unconfigured production origins", async () => {
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  try {
    const allowed = await request("/auth/register", {
      method: "POST",
      headers: { Origin: allowedTestOrigin },
      body: { name: "x", email: "invalid", password: "123" },
    });
    assert.equal(
      allowed.headers.get("access-control-allow-origin"),
      allowedTestOrigin
    );

    const unconfigured = await request("/auth/register", {
      method: "POST",
      headers: { Origin: "https://unlisted.example.test" },
      body: { name: "x", email: "invalid", password: "123" },
    });
    assert.equal(
      unconfigured.headers.get("access-control-allow-origin"),
      null
    );

    const localOrigin = await request("/auth/register", {
      method: "POST",
      headers: { Origin: "http://localhost:5173" },
      body: { name: "x", email: "invalid", password: "123" },
    });
    assert.equal(localOrigin.headers.get("access-control-allow-origin"), null);
  } finally {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  }
});

test("authentication and role permissions protect business APIs", async () => {
  const unauthenticated = await request("/dashboard");
  assert.equal(unauthenticated.status, 401);

  const readOnlyToken = tokenFor(2);
  const dashboard = await request("/dashboard", { token: readOnlyToken });
  assert.equal(dashboard.status, 200);

  const forbiddenCustomers = await request("/customers", {
    token: readOnlyToken,
  });
  assert.equal(forbiddenCustomers.status, 403);

  const forbiddenAssistant = await request("/assistant/chat", {
    method: "POST",
    token: readOnlyToken,
    body: { messages: [{ role: "user", content: "Summarize operations." }] },
  });
  assert.equal(forbiddenAssistant.status, 403);
});

test("customer CRUD and purchase history return validated business data", async () => {
  const adminToken = tokenFor(1);
  const createdResponse = await request("/customers", {
    method: "POST",
    token: adminToken,
    body: {
      name: "Demo Customer",
      email: "customer@example.test",
      phone: "+201000000000",
      address: "Demo address",
    },
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.equal(created.customer.id, 1);

  const listResponse = await request("/customers?page=1&limit=5", {
    token: adminToken,
  });
  assert.equal(listResponse.status, 200);
  const list = await listResponse.json();
  assert.equal(list.pagination.totalCustomers, 1);

  const detailsResponse = await request("/customers/1", {
    token: adminToken,
  });
  assert.equal(detailsResponse.status, 200);
  const details = await detailsResponse.json();
  assert.deepEqual(details.customer.purchaseSummary, {
    totalPurchases: 2,
    totalSpent: 250,
  });
  assert.equal(details.customer.sales[0].items[0].product.sku, "DEMO-7");
  assert.equal(details.customer.salesHistoryAvailable, true);

  const queryCountBeforeCustomerOnlyRead = customerSalesQueryCount;
  const customerOnlyToken = tokenFor(3);
  const restrictedDetailsResponse = await request("/customers/1", {
    token: customerOnlyToken,
  });
  assert.equal(restrictedDetailsResponse.status, 200);
  const restrictedDetails = await restrictedDetailsResponse.json();
  assert.equal(restrictedDetails.customer.salesHistoryAvailable, false);
  assert.equal(restrictedDetails.customer.sales, undefined);
  assert.equal(restrictedDetails.customer.purchaseSummary, undefined);
  assert.equal(customerSalesQueryCount, queryCountBeforeCustomerOnlyRead);

  const updateResponse = await request("/customers/1", {
    method: "PUT",
    token: adminToken,
    body: { name: "Updated Customer", email: null },
  });
  assert.equal(updateResponse.status, 200);
  const updated = await updateResponse.json();
  assert.equal(updated.customer.name, "Updated Customer");
  assert.equal(updated.customer.email, null);

  const deleteResponse = await request("/customers/1", {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(deleteResponse.status, 200);
  assert.equal(customers.size, 0);
});

test("dashboard API returns calculated metrics and low-stock products", async () => {
  const response = await request("/dashboard", { token: tokenFor(1) });
  assert.equal(response.status, 200);
  const dashboard = await response.json();

  assert.equal(dashboard.totalProducts, 12);
  assert.equal(dashboard.totalCustomers, 0);
  assert.equal(dashboard.totalEmployees, 4);
  assert.equal(dashboard.totalSales, 20);
  assert.equal(dashboard.totalRevenue, 1200);
  assert.equal(dashboard.totalPaidAmount, 400);
  assert.equal(dashboard.totalOutstandingAmount, 800);
  assert.equal(dashboard.averageOrderValue, 60);
  assert.equal(dashboard.todaySales, 2);
  assert.equal(dashboard.todayRevenue, 200);
  assert.equal(dashboard.monthToDateSales, 7);
  assert.equal(dashboard.previousMonthToDateSales, 5);
  assert.equal(dashboard.lowStockItems[0].sku, demoData.products[0].sku);
});

test("sales trend validates its date range and returns daily aggregates", async () => {
  const token = tokenFor(2);
  const validResponse = await request(
    "/reports/sales/trend?from=2026-11-26&to=2026-11-27",
    { token }
  );
  assert.equal(validResponse.status, 200);
  const valid = await validResponse.json();
  assert.deepEqual(valid.trend, [
    { date: "2026-11-27", salesCount: 2, amount: 200 },
  ]);

  const invalidResponse = await request(
    "/reports/sales/trend?from=2026-02-31&to=2026-03-01",
    { token }
  );
  assert.equal(invalidResponse.status, 400);
});

test("support messages use the authenticated author instead of request input", async () => {
  const response = await request("/support-tickets/44/messages", {
    method: "POST",
    token: tokenFor(1),
    body: { sender: "Spoofed Sender", message: "Please review this ticket." },
  });
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.supportMessage.sender, "admin@example.test");
});

test("assistant reports missing server configuration without calling a provider", async () => {
  const originalApiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;

  try {
    const response = await request("/assistant/chat", {
      method: "POST",
      token: tokenFor(1),
      body: { messages: [{ role: "user", content: "Give a stock tip." }] },
    });
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.match(result.message, /OPENAI_API_KEY/);
  } finally {
    if (originalApiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = originalApiKey;
    }
  }
});
