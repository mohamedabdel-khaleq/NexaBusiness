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
const departments = new Map();
const employees = new Map();
const managedUsers = new Map();
const managedProducts = new Map();
const deliveryOrders = new Map();
const productInventoryTransactions = [];
const managedRoles = [
  { id: 11, name: "ADMIN", description: "Administrator", permissions: [] },
  { id: 29, name: "USER", description: "Standard user", permissions: [] },
  { id: 42, name: "AUDITOR", description: "Read-only auditor", permissions: [] },
  { id: 43, name: "PENDING", description: "Awaiting administrator approval", permissions: [] },
];
let nextCustomerId = 1;
let nextDepartmentId = 1;
let nextEmployeeId = 1;
let nextManagedUserId = 100;
let nextManagedProductId = 1000;
let nextProductInventoryTransactionId = 1;
let passwordHash;
let customerSalesQueryCount = 0;

const adminPermissions = [
  "sales.read",
  "sales.manage",
  "customers.read",
  "customers.create",
  "customers.update",
  "customers.delete",
  "support.read",
  "support.create",
  "support.update",
  "products.read",
  "products.create",
  "products.update",
  "products.delete",
  "categories.read",
  "inventory.read",
  "employees.read",
  "employees.create",
  "employees.update",
  "employees.delete",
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

const createManagedUser = (id, roleId, fields = {}) => {
  const role =
    managedRoles.find((item) => item.id === roleId) || managedRoles[2];
  return {
    id,
    name: `Managed User ${id}`,
    email: `managed-${id}@example.test`,
    password: passwordHash,
    tokenVersion: 0,
    roleId,
    role,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    _count: { sales: 0, notifications: 0 },
    ...fields,
  };
};

const selectFields = (record, selection) => {
  if (!selection) return record;
  if (Array.isArray(record)) {
    return record.map((item) => selectFields(item, selection));
  }

  const result = {};
  for (const [field, instruction] of Object.entries(selection)) {
    if (instruction === true) {
      result[field] = record[field];
    } else if (instruction?.select && record[field]) {
      result[field] = selectFields(record[field], instruction.select);
    }
  }
  return result;
};

const customerRecord = (id, fields = {}) => ({
  ...demoData.customers[0],
  id,
  createdAt: new Date(demoData.customers[0].createdAt),
  ...fields,
});

const testCategory = {
  id: 1,
  name: "Test Category",
  description: null,
};

const productsMatchingWhere = (where = {}) => {
  let products = [
    ...demoData.products,
    ...Array.from(managedProducts.values()),
  ];

  if (where.OR) {
    products = products.filter((product) =>
      where.OR.some((condition) => {
        const [field, { contains }] = Object.entries(condition)[0];
        return String(product[field] || "")
          .toLowerCase()
          .includes(String(contains).toLowerCase());
      })
    );
  }

  if (where.categoryId !== undefined) {
    products = products.filter(
      (product) => product.categoryId === where.categoryId
    );
  }

  return products;
};

const departmentRecord = (id, fields = {}) => ({
  id,
  name: `Department ${id}`,
  description: null,
  ...fields,
});

const departmentWithEmployees = (department) => ({
  ...department,
  employees: Array.from(employees.values()).filter(
    (employee) => employee.departmentId === department.id
  ),
});

const fakePrisma = {
  user: {
    findUnique: async ({ where, select }) => {
      const managedUser = where.id
        ? managedUsers.get(where.id)
        : Array.from(managedUsers.values()).find(
            (item) => item.email === where.email
          );
      if (managedUser) return selectFields(managedUser, select);

      if (where.email && where.email !== "admin@example.test") return null;

      const id = where.id || 1;
      if (![1, 2, 3].includes(id)) return null;
      return selectFields({
        id,
        name: id === 1 ? "Demo Admin" : "Read-only User",
        email: id === 1 ? "admin@example.test" : "reader@example.test",
        password: passwordHash,
        roleId: id === 1 ? 1 : id === 3 ? 3 : 2,
        tokenVersion: 0,
        role: roleForUser(id),
        _count: { sales: 0, notifications: 0 },
      }, select);
    },
    findMany: async ({ where, select } = {}) =>
      Array.from(managedUsers.values())
        .filter(
          (item) =>
            !where?.role?.name || item.role.name === where.role.name
        )
        .map((item) => selectFields(item, select)),
    count: async ({ where } = {}) =>
      Array.from(managedUsers.values()).filter(
        (item) =>
          !where?.role?.name || item.role.name === where.role.name
      ).length,
    create: async ({ data, select }) => {
      if (
        data.email === "admin@example.test" ||
        Array.from(managedUsers.values()).some(
          (item) => item.email === data.email
        )
      ) {
        const error = new Error("Unique constraint failed");
        error.code = "P2002";
        throw error;
      }

      const user = createManagedUser(
        nextManagedUserId++,
        data.roleId,
        { ...data, role: managedRoles.find((role) => role.id === data.roleId) }
      );
      managedUsers.set(user.id, user);
      return selectFields(user, select);
    },
    update: async ({ where, data, select }) => {
      const existing = managedUsers.get(where.id);
      const role =
        data.roleId === undefined
          ? existing.role
          : managedRoles.find((item) => item.id === data.roleId);
      const updatedData = { ...data };
      if (data.tokenVersion?.increment) {
        updatedData.tokenVersion =
          (existing.tokenVersion || 0) + data.tokenVersion.increment;
      }
      const updated = { ...existing, ...updatedData, role };
      managedUsers.set(where.id, updated);
      return selectFields(updated, select);
    },
    delete: async ({ where }) => {
      const user = managedUsers.get(where.id);
      managedUsers.delete(where.id);
      return user;
    },
  },
  role: {
    findUnique: async ({ where, select }) => {
      const role = where.id
        ? managedRoles.find((item) => item.id === where.id)
        : managedRoles.find((item) => item.name === where.name);
      return role ? selectFields(role, select) : null;
    },
    upsert: async ({ where, update, create, select }) => {
      let role = managedRoles.find((item) => item.name === where.name);
      if (!role) {
        role = { ...create, id: 43, permissions: [] };
        managedRoles.push(role);
      }
      if (update.permissions?.set?.length === 0) {
        role.permissions = [];
      }
      return selectFields(role, select);
    },
    findMany: async ({ where, select } = {}) =>
      managedRoles
        .filter(
          (role) => !where?.name?.in || where.name.in.includes(role.name)
        )
        .map((role) => selectFields(role, select)),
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
    count: async ({ where } = {}) =>
      where?.stock
        ? 2
        : where?.OR || where?.categoryId !== undefined
          ? productsMatchingWhere(where).length
          : 12 + managedProducts.size,
    findMany: async ({ where = {}, skip = 0, take } = {}) =>
      productsMatchingWhere(where).slice(
        skip,
        take === undefined ? undefined : skip + take
      ),
    findUnique: async ({ where }) => {
      const allProducts = [
        ...demoData.products,
        ...Array.from(managedProducts.values()),
      ];
      return allProducts.find(
        (product) =>
          (where.id !== undefined && product.id === where.id) ||
          (where.sku !== undefined && product.sku === where.sku) ||
          (where.barcode !== undefined && product.barcode === where.barcode)
      ) || null;
    },
    create: async ({ data }) => {
      const { inventoryTransactions, ...productData } = data;
      const product = {
        id: nextManagedProductId++,
        ...productData,
        category: testCategory,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      managedProducts.set(product.id, product);

      if (inventoryTransactions?.create) {
        productInventoryTransactions.push({
          id: nextProductInventoryTransactionId++,
          productId: product.id,
          ...inventoryTransactions.create,
        });
      }

      return product;
    },
  },
  category: {
    findUnique: async ({ where }) =>
      where.id === testCategory.id ? testCategory : null,
    findMany: async () => [testCategory],
  },
  department: {
    findMany: async () =>
      Array.from(departments.values()).map(departmentWithEmployees),
    findUnique: async ({ where, include }) => {
      const department = where.id
        ? departments.get(where.id)
        : Array.from(departments.values()).find(
            (item) => item.name === where.name
          );
      if (!department) return null;
      return include?.employees
        ? departmentWithEmployees(department)
        : department;
    },
    findFirst: async ({ where }) =>
      Array.from(departments.values()).find(
        (department) =>
          department.name === where.name &&
          department.id !== where.NOT?.id
      ) || null,
    create: async ({ data }) => {
      const department = departmentRecord(nextDepartmentId++, data);
      departments.set(department.id, department);
      return department;
    },
    update: async ({ where, data }) => {
      const department = {
        ...departments.get(where.id),
        ...data,
      };
      departments.set(where.id, department);
      return department;
    },
    delete: async ({ where }) => {
      const department = departments.get(where.id);
      departments.delete(where.id);
      return department;
    },
  },
  employee: {
    count: async ({ where } = {}) =>
      where?.departmentId
        ? Array.from(employees.values()).filter(
            (employee) => employee.departmentId === where.departmentId
          ).length
        : 4,
    findUnique: async ({ where, include }) => {
      const employee = where.id
        ? employees.get(where.id)
        : Array.from(employees.values()).find(
            (item) => item.email === where.email
          );
      if (!employee) return null;
      return include?.department
        ? {
            ...employee,
            department: departments.get(employee.departmentId),
          }
        : employee;
    },
    findFirst: async ({ where }) =>
      Array.from(employees.values()).find(
        (employee) =>
          employee.email === where.email &&
          employee.id !== where.NOT?.id
      ) || null,
    create: async ({ data }) => {
      const employee = {
        id: nextEmployeeId++,
        ...data,
      };
      employees.set(employee.id, employee);
      return {
        ...employee,
        department: departments.get(employee.departmentId),
      };
    },
    update: async ({ where, data }) => {
      const employee = {
        ...employees.get(where.id),
        ...data,
      };
      employees.set(where.id, employee);
      return {
        ...employee,
        department: departments.get(employee.departmentId),
      };
    },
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
  deliveryOrder: {
    findUnique: async ({ where }) => deliveryOrders.get(where.id) || null,
    update: async ({ where, data }) => {
      const deliveryOrder = {
        ...deliveryOrders.get(where.id),
        ...data,
      };
      deliveryOrders.set(where.id, deliveryOrder);
      return deliveryOrder;
    },
  },
  deliveryDriver: {
    findUnique: async ({ where }) =>
      where.id === 5 ? { id: 5, isActive: true } : null,
  },
  notification: {
    createMany: async ({ data }) => ({ count: data.length }),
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
  departments.clear();
  employees.clear();
  managedUsers.clear();
  managedProducts.clear();
  deliveryOrders.clear();
  productInventoryTransactions.length = 0;
  deliveryOrders.set(1, {
    id: 1,
    saleId: 1,
    driverId: 5,
    status: "PENDING",
    address: "123 Test Street",
    pickedUpAt: null,
    deliveredAt: null,
    estimatedDeliveryTime: new Date("2026-11-29T12:00:00.000Z"),
    createdAt: new Date("2026-11-28T17:44:59.769Z"),
    driver: {
      id: 5,
      name: "Test Driver",
      latitude: 30,
      longitude: 31,
      locationUpdatedAt: new Date("2026-09-23T15:46:07.722Z"),
    },
    sale: {
      customer: { id: 1, name: "Test Customer", address: "Test Address" },
    },
  });
  managedUsers.set(70, createManagedUser(70, 11));
  managedUsers.set(
    71,
    createManagedUser(71, 29, { _count: { sales: 1, notifications: 0 } })
  );
  managedUsers.set(72, createManagedUser(72, 11));
  managedUsers.set(73, createManagedUser(73, 29));
  nextCustomerId = 1;
  nextDepartmentId = 1;
  nextEmployeeId = 1;
  nextManagedUserId = 100;
  nextManagedProductId = 1000;
  nextProductInventoryTransactionId = 1;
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
      tokenVersion: 0,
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

test("changing a password revokes previous tokens and rotates the current session", async () => {
  const previousToken = tokenFor(71);
  const changedPassword = await request("/auth/me/change-password", {
    method: "POST",
    token: previousToken,
    body: {
      currentPassword: "test-password",
      newPassword: "new-secure-password",
    },
  });
  assert.equal(changedPassword.status, 200);

  const result = await changedPassword.json();
  assert.ok(result.token);
  assert.equal(managedUsers.get(71).tokenVersion, 1);

  const rejectedPreviousToken = await request("/auth/me", {
    token: previousToken,
  });
  assert.equal(rejectedPreviousToken.status, 401);

  const acceptedRotatedToken = await request("/auth/me", {
    token: result.token,
  });
  assert.equal(acceptedRotatedToken.status, 200);
});

test("changing a user's role revokes their previous access tokens", async () => {
  const previousToken = tokenFor(71);
  const roleChange = await request("/users/71/role", {
    method: "PUT",
    token: tokenFor(1),
    body: { roleId: 11 },
  });
  assert.equal(roleChange.status, 200);
  assert.equal(managedUsers.get(71).tokenVersion, 1);

  const staleSession = await request("/auth/me", { token: previousToken });
  assert.equal(staleSession.status, 401);
});

test("public registration creates permission-free pending accounts and hides duplicate addresses", async () => {
  const credentials = {
    name: "Pending User",
    email: "pending@example.test",
    password: "a-long-unique-password",
  };
  const created = await request("/auth/register", {
    method: "POST",
    body: credentials,
  });
  assert.equal(created.status, 202);
  const createdBody = await created.json();
  assert.match(createdBody.message, /administrator approval/i);

  const pendingUser = Array.from(managedUsers.values()).find(
    (item) => item.email === credentials.email
  );
  assert.equal(pendingUser.role.name, "PENDING");
  assert.deepEqual(pendingUser.role.permissions, []);

  const duplicate = await request("/auth/register", {
    method: "POST",
    body: credentials,
  });
  assert.equal(duplicate.status, created.status);
  assert.deepEqual(await duplicate.json(), createdBody);

  const login = await request("/auth/login", {
    method: "POST",
    body: { email: credentials.email, password: credentials.password },
  });
  assert.equal(login.status, 403);
  assert.match((await login.json()).message, /administrator approval/i);

  const approval = await request(`/users/${pendingUser.id}/role`, {
    method: "PUT",
    token: tokenFor(1),
    body: { roleId: 29 },
  });
  assert.equal(approval.status, 200);
  assert.equal(managedUsers.get(pendingUser.id).tokenVersion, 1);

  const approvedLogin = await request("/auth/login", {
    method: "POST",
    body: { email: credentials.email, password: credentials.password },
  });
  assert.equal(approvedLogin.status, 200);
  assert.equal((await approvedLogin.json()).user.roleName, "USER");
});

test("delivery status updates require sales.manage and preserve denied orders", async () => {
  const deniedResponse = await request("/delivery-orders/1", {
    method: "PUT",
    token: tokenFor(2),
    body: { status: "ASSIGNED" },
  });
  assert.equal(deniedResponse.status, 403);
  assert.equal(deliveryOrders.get(1).status, "PENDING");

  const authorizedResponse = await request("/delivery-orders/1", {
    method: "PUT",
    token: tokenFor(1),
    body: { status: "ASSIGNED" },
  });
  assert.equal(authorizedResponse.status, 200);
  assert.equal(
    (await authorizedResponse.json()).deliveryOrder.status,
    "ASSIGNED"
  );
});

test("delivery tracking includes the delivery timestamp for location freshness checks", async () => {
  const response = await request("/delivery-orders/1/tracking", {
    token: tokenFor(2),
  });
  assert.equal(response.status, 200);

  const { tracking } = await response.json();
  assert.equal(tracking.deliveryCreatedAt, "2026-11-28T17:44:59.769Z");
  assert.equal(tracking.status, "PENDING");
  assert.equal(tracking.deliveredAt, null);
  assert.equal(
    tracking.estimatedDeliveryTime,
    "2026-11-29T12:00:00.000Z"
  );
  assert.equal(
    tracking.driver.locationUpdatedAt,
    "2026-09-23T15:46:07.722Z"
  );
});

test("delivered tracking returns its actual completion timestamp", async () => {
  const deliveryOrder = deliveryOrders.get(1);
  deliveryOrders.set(1, {
    ...deliveryOrder,
    status: "DELIVERED",
    deliveredAt: new Date("2026-11-28T19:30:00.000Z"),
  });

  const response = await request("/delivery-orders/1/tracking", {
    token: tokenFor(2),
  });
  assert.equal(response.status, 200);

  const { tracking } = await response.json();
  assert.equal(tracking.status, "DELIVERED");
  assert.equal(tracking.deliveredAt, "2026-11-28T19:30:00.000Z");
  assert.equal(
    tracking.estimatedDeliveryTime,
    "2026-11-29T12:00:00.000Z"
  );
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

test("department management validates input and protects employee assignments", async () => {
  const adminToken = tokenFor(1);

  const forbiddenList = await request("/departments", {
    token: tokenFor(2),
  });
  assert.equal(forbiddenList.status, 403);

  const invalidCreate = await request("/departments", {
    method: "POST",
    token: adminToken,
    body: { name: "   " },
  });
  assert.equal(invalidCreate.status, 400);

  const oversizedDepartmentResponse = await request("/departments", {
    method: "POST",
    token: adminToken,
    body: { name: "D".repeat(101) },
  });
  assert.equal(oversizedDepartmentResponse.status, 400);

  const createdResponse = await request("/departments", {
    method: "POST",
    token: adminToken,
    body: { name: "Operations", description: "Operations team" },
  });
  assert.equal(createdResponse.status, 201);
  const { department } = await createdResponse.json();

  const duplicateResponse = await request("/departments", {
    method: "POST",
    token: adminToken,
    body: { name: "Operations" },
  });
  assert.equal(duplicateResponse.status, 409);

  const listResponse = await request("/departments", { token: adminToken });
  assert.equal(listResponse.status, 200);
  assert.equal((await listResponse.json()).departments.length, 1);

  const detailResponse = await request(`/departments/${department.id}`, {
    token: adminToken,
  });
  assert.equal(detailResponse.status, 200);

  const updateResponse = await request(`/departments/${department.id}`, {
    method: "PUT",
    token: adminToken,
    body: { description: "Updated operations team" },
  });
  assert.equal(updateResponse.status, 200);
  assert.equal(
    (await updateResponse.json()).department.description,
    "Updated operations team"
  );

  const emptyUpdateResponse = await request(`/departments/${department.id}`, {
    method: "PUT",
    token: adminToken,
    body: {},
  });
  assert.equal(emptyUpdateResponse.status, 400);

  const employeePayload = {
    name: "Test Employee",
    email: "employee@example.test",
    hireDate: "2026-01-15",
    departmentId: Number.MAX_SAFE_INTEGER,
  };
  const invalidEmployeeResponse = await request("/employees", {
    method: "POST",
    token: adminToken,
    body: employeePayload,
  });
  assert.equal(invalidEmployeeResponse.status, 404);
  assert.equal((await invalidEmployeeResponse.json()).message, "Department not found");

  const invalidIdResponse = await request("/employees", {
    method: "POST",
    token: adminToken,
    body: { ...employeePayload, departmentId: "not-an-id" },
  });
  assert.equal(invalidIdResponse.status, 400);

  const validEmployeeResponse = await request("/employees", {
    method: "POST",
    token: adminToken,
    body: { ...employeePayload, departmentId: department.id },
  });
  assert.equal(validEmployeeResponse.status, 201);
  const { employee } = await validEmployeeResponse.json();

  const invalidUpdateResponse = await request(`/employees/${employee.id}`, {
    method: "PUT",
    token: adminToken,
    body: {
      ...employeePayload,
      email: employee.email,
      departmentId: Number.MAX_SAFE_INTEGER,
    },
  });
  assert.equal(invalidUpdateResponse.status, 404);

  const unchangedEmployeeResponse = await request(
    `/employees/${employee.id}`,
    { token: adminToken }
  );
  assert.equal(
    (await unchangedEmployeeResponse.json()).employee.departmentId,
    department.id
  );

  const protectedDeleteResponse = await request(
    `/departments/${department.id}`,
    { method: "DELETE", token: adminToken }
  );
  assert.equal(protectedDeleteResponse.status, 400);

  const emptyDepartmentResponse = await request("/departments", {
    method: "POST",
    token: adminToken,
    body: { name: "Empty Department" },
  });
  const { department: emptyDepartment } = await emptyDepartmentResponse.json();
  const deleteResponse = await request(`/departments/${emptyDepartment.id}`, {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(deleteResponse.status, 200);

  const deletedDetailResponse = await request(
    `/departments/${emptyDepartment.id}`,
    { token: adminToken }
  );
  assert.equal(deletedDetailResponse.status, 404);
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
  const originalApiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const response = await request("/assistant/chat", {
      method: "POST",
      token: tokenFor(1),
      body: { messages: [{ role: "user", content: "Give a stock tip." }] },
    });
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.match(result.message, /GEMINI_API_KEY/);
  } finally {
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});

test("assistant reports rejected provider credentials with a safe message", async () => {
  const originalApiKey = process.env.GEMINI_API_KEY;
  const originalFetch = global.fetch;
  const testKey = "invalid-test-key";
  process.env.GEMINI_API_KEY = testKey;
  global.fetch = async (url, options) =>
    url.startsWith("https://generativelanguage.googleapis.com/")
      ? new Response(
          JSON.stringify({
            error: {
              code: 401,
              message: `Rejected credential ${testKey}`,
              status: "UNAUTHENTICATED",
            },
          }),
          { status: 401, headers: { "content-type": "application/json" } }
        )
      : originalFetch(url, options);

  try {
    const response = await request("/assistant/chat", {
      method: "POST",
      token: tokenFor(1),
      body: { messages: [{ role: "user", content: "Check configuration." }] },
    });
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.match(result.message, /check GEMINI_API_KEY/i);
    assert.doesNotMatch(result.message, new RegExp(testKey));
  } finally {
    global.fetch = originalFetch;
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});

test("user management enforces permissions, supported roles, and account safety", async () => {
  const adminToken = tokenFor(1);
  const readerToken = tokenFor(2);

  const listResponse = await request("/users", { token: adminToken });
  assert.equal(listResponse.status, 200);
  const listing = await listResponse.json();
  assert.equal(listing.users.length, 4);
  assert.deepEqual(
    listing.roles.map(({ id, name }) => [id, name]),
    [
      [11, "ADMIN"],
      [29, "USER"],
      [42, "AUDITOR"],
      [43, "PENDING"],
    ]
  );
  assert.ok(listing.users.every((managedUser) => !("password" in managedUser)));
  assert.equal(listing.users[0].roleId, 11);

  const detailResponse = await request("/users/70", { token: adminToken });
  assert.equal(detailResponse.status, 200);
  assert.equal("password" in (await detailResponse.json()).user, false);
  const invalidDetailResponse = await request("/users/70invalid", {
    token: adminToken,
  });
  assert.equal(invalidDetailResponse.status, 400);

  const deniedList = await request("/users", { token: readerToken });
  assert.equal(deniedList.status, 403);
  const deniedCreate = await request("/users", {
    method: "POST",
    token: readerToken,
    body: {
      name: "Blocked User",
      email: "blocked@example.test",
      password: "secure-password",
      roleId: 29,
    },
  });
  assert.equal(deniedCreate.status, 403);

  const createdResponse = await request("/users", {
    method: "POST",
    token: adminToken,
    body: {
      name: "Created User",
      email: "created@example.test",
      password: "secure-password",
      roleId: 29,
    },
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.equal(created.user.role.name, "USER");
  assert.equal("password" in created.user, false);

  const originalPasswordHash = managedUsers.get(71).password;
  const editResponse = await request("/users/71", {
    method: "PUT",
    token: adminToken,
    body: { name: "Updated Managed User", email: "updated-managed@example.test" },
  });
  assert.equal(editResponse.status, 200);
  const edited = await editResponse.json();
  assert.equal(edited.user.name, "Updated Managed User");
  assert.equal("password" in edited.user, false);
  assert.equal(managedUsers.get(71).password, originalPasswordHash);

  const unsupportedRole = await request("/users", {
    method: "POST",
    token: adminToken,
    body: {
      name: "Unsupported Role User",
      email: "unsupported@example.test",
      password: "secure-password",
      roleId: 42,
    },
  });
  assert.equal(unsupportedRole.status, 400);

  const shortPassword = await request("/users", {
    method: "POST",
    token: adminToken,
    body: {
      name: "Short Password",
      email: "short@example.test",
      password: "short",
      roleId: 29,
    },
  });
  assert.equal(shortPassword.status, 400);

  const selfRoleChange = await request("/users/1/role", {
    method: "PUT",
    token: adminToken,
    body: { roleId: 29 },
  });
  assert.equal(selfRoleChange.status, 400);

  const selfEditRoleChange = await request("/users/1", {
    method: "PUT",
    token: adminToken,
    body: { roleId: 29 },
  });
  assert.equal(selfEditRoleChange.status, 400);

  const allowedRoleChange = await request("/users/70/role", {
    method: "PUT",
    token: adminToken,
    body: { roleId: 29 },
  });
  assert.equal(allowedRoleChange.status, 200);
  assert.equal((await allowedRoleChange.json()).user.role.name, "USER");

  const lastAdminDemotion = await request("/users/72/role", {
    method: "PUT",
    token: adminToken,
    body: { roleId: 29 },
  });
  assert.equal(lastAdminDemotion.status, 409);

  const selfDelete = await request("/users/1", {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(selfDelete.status, 400);

  const accountWithHistoryDelete = await request("/users/71", {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(accountWithHistoryDelete.status, 409);

  const safeDelete = await request("/users/73", {
    method: "DELETE",
    token: adminToken,
  });
  assert.equal(safeDelete.status, 200);
  assert.equal(managedUsers.has(73), false);
});

test("product creation enforces permissions and records initial stock", async () => {
  const adminToken = tokenFor(1);
  const readerToken = tokenFor(2);
  const payload = {
    name: "New Test Product",
    sku: "FLOW-SKU-001",
    barcode: "FLOW-BARCODE-001",
    categoryId: 1,
    price: 18.5,
    costPrice: 10,
    stock: 6,
    description: "Created by the isolated API test",
  };

  const deniedCreate = await request("/products", {
    method: "POST",
    token: readerToken,
    body: payload,
  });
  assert.equal(deniedCreate.status, 403);
  assert.equal(managedProducts.size, 0);

  const invalidStock = await request("/products", {
    method: "POST",
    token: adminToken,
    body: { ...payload, stock: -1 },
  });
  assert.equal(invalidStock.status, 400);

  const createResponse = await request("/products", {
    method: "POST",
    token: adminToken,
    body: payload,
  });
  assert.equal(createResponse.status, 201);
  const { product } = await createResponse.json();
  assert.equal(product.stock, 6);
  assert.equal(product.categoryId, 1);
  assert.equal(managedProducts.has(product.id), true);
  assert.deepEqual(productInventoryTransactions, [
    {
      id: 1,
      productId: product.id,
      type: "ADJUSTMENT",
      quantity: 6,
      note: "Opening stock recorded when the product was created",
    },
  ]);

  const noOpeningStockResponse = await request("/products", {
    method: "POST",
    token: adminToken,
    body: {
      ...payload,
      name: "Stockless Test Product",
      sku: "FLOW-SKU-002",
      barcode: "FLOW-BARCODE-002",
      stock: 0,
    },
  });
  assert.equal(noOpeningStockResponse.status, 201);
  assert.equal((await noOpeningStockResponse.json()).product.stock, 0);
  assert.equal(productInventoryTransactions.length, 1);

  const duplicateSku = await request("/products", {
    method: "POST",
    token: adminToken,
    body: { ...payload, barcode: "DIFFERENT-BARCODE" },
  });
  assert.equal(duplicateSku.status, 409);

  const listResponse = await request("/products?search=FLOW-SKU-001", {
    token: adminToken,
  });
  assert.equal(listResponse.status, 200);
  const listing = await listResponse.json();
  assert.equal(
    listing.products.some((listedProduct) => listedProduct.id === product.id),
    true
  );
});
