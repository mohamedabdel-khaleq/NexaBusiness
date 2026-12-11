const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { test } = require("node:test");

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (
  process.env.npm_lifecycle_event === "test:integration" &&
  !testDatabaseUrl
) {
  throw new Error("Set TEST_DATABASE_URL to the isolated test database first.");
}

test(
  "isolated PostgreSQL covers business workflows, reports, support, and permissions",
  { skip: !testDatabaseUrl },
  async () => {
    const databaseUrl = new URL(testDatabaseUrl);
    assert.equal(databaseUrl.protocol, "postgresql:");
    assert.equal(databaseUrl.hostname, "127.0.0.1");
    assert.equal(databaseUrl.port, "55432");
    assert.equal(
      databaseUrl.pathname,
      "/nexabusiness_isolated_test",
      "integration tests must use the dedicated isolated test database"
    );

    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    process.env.GEMINI_API_KEY = "";

    const bcrypt = require("bcrypt");
    const prisma = require("../src/config/prisma");
    const app = require("../src/app");
    const http = require("node:http");
    const server = http.createServer(app);

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });

    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    const request = (route, { method = "GET", token, body } = {}) =>
      fetch(`${baseUrl}${route}`, {
        method,
        headers: {
          ...(body && { "Content-Type": "application/json" }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        ...(body && { body: JSON.stringify(body) }),
      });

    try {
      const requiredPermissions = [
        "categories.create",
        "categories.read",
        "customers.create",
        "customers.read",
        "employees.create",
        "employees.read",
        "inventory.create",
        "inventory.read",
        "payments.create",
        "payments.read",
        "products.create",
        "products.read",
        "sales.create",
        "sales.manage",
        "sales.read",
        "support.create",
        "support.read",
        "support.update",
        "users.manage",
      ];
      const permissions = await Promise.all(
        requiredPermissions.map((name) =>
          prisma.permission.upsert({
            where: { name },
            update: {},
            create: { name },
          })
        )
      );
      const standardRole = await prisma.role.findUniqueOrThrow({
        where: { name: "USER" },
        include: { permissions: { select: { name: true } } },
      });
      assert.deepEqual(
        standardRole.permissions.map(({ name }) => name).sort(),
        [
          "categories.read",
          "customers.read",
          "employees.read",
          "inventory.read",
          "payments.read",
          "products.read",
          "sales.read",
          "support.read",
        ].sort()
      );

      const adminRole = await prisma.role.upsert({
        where: { name: "ADMIN" },
        update: {},
        create: { name: "ADMIN" },
      });
      await prisma.role.update({
        where: { id: adminRole.id },
        data: {
          permissions: {
            connect: permissions.map(({ id }) => ({ id })),
          },
        },
      });

      const auditorPermission = await prisma.permission.findUniqueOrThrow({
        where: { name: "customers.read" },
      });
      const auditorRole = await prisma.role.upsert({
        where: { name: "CUSTOMER_AUDITOR_TEST" },
        update: {},
        create: { name: "CUSTOMER_AUDITOR_TEST" },
      });
      await prisma.role.update({
        where: { id: auditorRole.id },
        data: {
          permissions: {
            set: [{ id: auditorPermission.id }],
          },
        },
      });

      const password = randomBytes(24).toString("hex");
      const adminEmail = `integration-admin-${randomUUID()}@example.test`;
      const provisionAdminScript = path.join(
        __dirname,
        "../src/utils/provisionAdmin.js"
      );
      const provisionAdmin = () =>
        spawnSync(process.execPath, [provisionAdminScript], {
          encoding: "utf8",
          env: {
            ...process.env,
            ADMIN_NAME: "Isolated Integration Administrator",
            ADMIN_EMAIL: adminEmail,
            ADMIN_PASSWORD: password,
          },
        });
      const provisionResult = provisionAdmin();
      assert.equal(
        provisionResult.status,
        0,
        provisionResult.stderr || provisionResult.stdout
      );
      assert.doesNotMatch(provisionResult.stdout, new RegExp(password));
      const provisionedAdmin = await prisma.user.findUniqueOrThrow({
        where: { email: adminEmail },
        include: { role: { select: { name: true } } },
      });
      assert.equal(provisionedAdmin.role.name, "ADMIN");
      const duplicateProvisionResult = provisionAdmin();
      assert.notEqual(duplicateProvisionResult.status, 0);
      assert.match(duplicateProvisionResult.stderr, /already exists/i);

      const auditorEmail = `integration-auditor-${randomUUID()}@example.test`;
      await prisma.user.create({
        data: {
          name: "Isolated Customer Auditor",
          email: auditorEmail,
          password: await bcrypt.hash(password, 10),
          roleId: auditorRole.id,
        },
      });

      const unauthenticatedResponse = await request("/customers");
      assert.equal(unauthenticatedResponse.status, 401);

      const loginResponse = await request("/auth/login", {
        method: "POST",
        body: { email: adminEmail, password },
      });
      assert.equal(loginResponse.status, 200);
      const { token } = await loginResponse.json();
      assert.ok(token);

      const registeredEmail = `integration-user-${randomUUID()}@example.test`;
      const registrationResponse = await request("/auth/register", {
        method: "POST",
        body: {
          name: "Isolated Standard User",
          email: registeredEmail,
          password,
        },
      });
      assert.equal(registrationResponse.status, 202);
      const pendingUser = await prisma.user.findUniqueOrThrow({
        where: { email: registeredEmail },
        include: {
          role: { include: { permissions: { select: { name: true } } } },
        },
      });
      assert.equal(pendingUser.role.name, "PENDING");
      assert.deepEqual(pendingUser.role.permissions, []);

      const pendingLoginResponse = await request("/auth/login", {
        method: "POST",
        body: { email: registeredEmail, password },
      });
      assert.equal(pendingLoginResponse.status, 403);
      assert.match(
        (await pendingLoginResponse.json()).message,
        /administrator approval/i
      );

      const standardUserRecord = await prisma.user.create({
        data: {
          name: "Isolated Standard User",
          email: `approved-user-${randomUUID()}@example.test`,
          password: await bcrypt.hash(password, 10),
          roleId: standardRole.id,
        },
      });
      const standardLoginResponse = await request("/auth/login", {
        method: "POST",
        body: { email: standardUserRecord.email, password },
      });
      assert.equal(standardLoginResponse.status, 200);
      const { token: standardToken, user: standardUser } =
        await standardLoginResponse.json();
      assert.equal(standardUser.roleName, "USER");
      assert.ok(standardUser.permissions.includes("products.read"));
      assert.equal(standardUser.permissions.includes("products.create"), false);
      assert.equal(standardUser.permissions.includes("users.manage"), false);

      const currentUserResponse = await request("/auth/me", { token });
      assert.equal(currentUserResponse.status, 200);
      assert.equal((await currentUserResponse.json()).user.email, adminEmail);

      const auditorLoginResponse = await request("/auth/login", {
        method: "POST",
        body: { email: auditorEmail, password },
      });
      assert.equal(auditorLoginResponse.status, 200);
      const { token: auditorToken } = await auditorLoginResponse.json();

      const deniedProductRead = await request("/products", {
        token: auditorToken,
      });
      assert.equal(deniedProductRead.status, 403);

      const categoryResponse = await request("/categories", {
        method: "POST",
        token,
        body: { name: `Integration ${randomUUID()}`, description: "Test only" },
      });
      assert.equal(categoryResponse.status, 201);
      const { category } = await categoryResponse.json();

      const productResponse = await request("/products", {
        method: "POST",
        token,
        body: {
          name: "Isolated Test Product",
          sku: `TEST-${randomUUID()}`,
          price: 12.5,
          costPrice: 7,
          stock: 0,
          categoryId: category.id,
        },
      });
      assert.equal(productResponse.status, 201);
      const { product } = await productResponse.json();

      const customerResponse = await request("/customers", {
        method: "POST",
        token,
        body: {
          name: "Isolated Test Customer",
          email: `customer-${randomUUID()}@example.test`,
          phone: "555-0100",
          address: "Fictional test address",
        },
      });
      assert.equal(customerResponse.status, 201);
      const { customer } = await customerResponse.json();

      const inventoryResponse = await request("/inventory", {
        method: "POST",
        token,
        body: {
          productId: product.id,
          type: "PURCHASE",
          quantity: 8,
          note: "Isolated integration-test stock",
        },
      });
      assert.equal(inventoryResponse.status, 201);
      assert.equal((await inventoryResponse.json()).product.stock, 8);

      const invalidSaleResponse = await request("/sales", {
        method: "POST",
        token,
        body: {
          customerId: customer.id,
          items: [{ productId: product.id, quantity: 0 }],
        },
      });
      assert.equal(invalidSaleResponse.status, 400);

      const saleResponse = await request("/sales", {
        method: "POST",
        token,
        body: {
          customerId: customer.id,
          items: [{ productId: product.id, quantity: 3 }],
        },
      });
      assert.equal(saleResponse.status, 201);
      const { sale } = await saleResponse.json();
      assert.equal(Number(sale.totalAmount), 37.5);
      assert.equal(sale.items.length, 1);
      assert.equal(sale.status, "COMPLETED");
      assert.deepEqual(sale.payments, []);

      const refreshedProduct = await prisma.product.findUniqueOrThrow({
        where: { id: product.id },
      });
      assert.equal(refreshedProduct.stock, 5);
      const inventoryTransactions =
        await prisma.inventoryTransaction.findMany({
          where: { productId: product.id },
          orderBy: { createdAt: "asc" },
        });
      assert.deepEqual(
        inventoryTransactions.map(({ type, quantity }) => [type, quantity]),
        [
          ["PURCHASE", 8],
          ["SALE", 3],
        ]
      );

      const historyResponse = await request(`/customers/${customer.id}`, {
        token,
      });
      assert.equal(historyResponse.status, 200);
      const { customer: customerWithHistory } = await historyResponse.json();
      assert.equal(customerWithHistory.salesHistoryAvailable, true);
      assert.equal(customerWithHistory.purchaseSummary.totalPurchases, 1);
      assert.equal(customerWithHistory.purchaseSummary.totalSpent, 37.5);
      assert.equal(customerWithHistory.sales[0].items[0].product.id, product.id);

      const restrictedHistoryResponse = await request(
        `/customers/${customer.id}`,
        { token: auditorToken }
      );
      assert.equal(restrictedHistoryResponse.status, 200);
      const restrictedHistory = await restrictedHistoryResponse.json();
      assert.equal(restrictedHistory.customer.salesHistoryAvailable, false);
      assert.equal(restrictedHistory.customer.sales, undefined);
      assert.equal(restrictedHistory.customer.purchaseSummary, undefined);

      const productListResponse = await request("/products", {
        token: standardToken,
      });
      assert.equal(productListResponse.status, 200);
      assert.equal(
        (
          await request("/categories", {
            method: "POST",
            token: standardToken,
            body: { name: `Forbidden ${randomUUID()}` },
          })
        ).status,
        403
      );

      const paymentResponse = await request("/payments", {
        method: "POST",
        token,
        body: { saleId: sale.id, amount: 10, method: "CASH" },
      });
      assert.equal(paymentResponse.status, 201);
      const paymentResult = await paymentResponse.json();
      assert.equal(paymentResult.summary.paymentStatus, "PARTIALLY_PAID");
      assert.equal(paymentResult.summary.remainingAmount, 27.5);

      const overpaymentResponse = await request("/payments", {
        method: "POST",
        token,
        body: { saleId: sale.id, amount: 30, method: "CASH" },
      });
      assert.equal(overpaymentResponse.status, 400);

      const departmentResponse = await request("/departments", {
        method: "POST",
        token,
        body: {
          name: `Integration ${randomUUID()}`,
          description: "Test-only department",
        },
      });
      assert.equal(departmentResponse.status, 201);
      const { department } = await departmentResponse.json();
      const employeeResponse = await request("/employees", {
        method: "POST",
        token,
        body: {
          name: "Isolated Test Employee",
          email: `employee-${randomUUID()}@example.test`,
          salary: 5000,
          hireDate: "2025-01-15T00:00:00.000Z",
          departmentId: department.id,
        },
      });
      assert.equal(employeeResponse.status, 201);
      const { employee } = await employeeResponse.json();
      assert.equal(employee.departmentId, department.id);

      const driverResponse = await request("/delivery-drivers", {
        method: "POST",
        token,
        body: {
          name: "Isolated Test Driver",
          phone: "555-0101",
          vehicleType: "Bicycle",
        },
      });
      assert.equal(driverResponse.status, 201);
      const { driver } = await driverResponse.json();
      const deliveryResponse = await request("/delivery-orders", {
        method: "POST",
        token,
        body: {
          saleId: sale.id,
          driverId: driver.id,
          address: "123 Fictional Test Street",
          status: "ASSIGNED",
          deliveryFee: 1.5,
        },
      });
      assert.equal(deliveryResponse.status, 201);
      const { deliveryOrder } = await deliveryResponse.json();
      const deliveryUpdateResponse = await request(
        `/delivery-orders/${deliveryOrder.id}`,
        {
          method: "PUT",
          token,
          body: { status: "PICKED_UP" },
        }
      );
      assert.equal(deliveryUpdateResponse.status, 200);
      assert.equal(
        (await deliveryUpdateResponse.json()).deliveryOrder.status,
        "PICKED_UP"
      );

      const supportTicketResponse = await request("/support-tickets", {
        method: "POST",
        token,
        body: {
          customerId: customer.id,
          subject: "Isolated integration request",
          description: "Fictional support ticket for database workflow tests",
          priority: "LOW",
        },
      });
      assert.equal(supportTicketResponse.status, 201);
      const { ticket } = await supportTicketResponse.json();
      const supportMessageResponse = await request(
        `/support-tickets/${ticket.id}/messages`,
        {
          method: "POST",
          token,
          body: {
            sender: "spoofed@example.test",
            message: "Fictional integration-test response",
          },
        }
      );
      assert.equal(supportMessageResponse.status, 201);
      assert.equal(
        (await supportMessageResponse.json()).supportMessage.sender,
        adminEmail
      );

      const posResponse = await request("/pos/checkout", {
        method: "POST",
        token,
        body: {
          customerId: customer.id,
          items: [{ productId: product.id, quantity: 1 }],
          payment: { amount: 12.5, method: "CARD" },
        },
      });
      assert.equal(posResponse.status, 201);
      const { checkout } = await posResponse.json();
      assert.equal(Number(checkout.sale.totalAmount), 12.5);
      assert.equal(Number(checkout.payment.amount), 12.5);
      assert.equal(checkout.sale.payments.length, 1);
      assert.equal(Number(checkout.sale.payments[0].amount), 12.5);

      const dashboardResponse = await request("/dashboard", { token });
      assert.equal(dashboardResponse.status, 200);
      const dashboard = await dashboardResponse.json();
      assert.equal(dashboard.totalSales, 2);
      assert.equal(dashboard.totalRevenue, 50);
      assert.equal(dashboard.totalPaidAmount, 22.5);
      assert.equal(dashboard.totalOutstandingAmount, 27.5);

      const salesReportResponse = await request("/reports/sales", { token });
      assert.equal(salesReportResponse.status, 200);
      const salesReport = await salesReportResponse.json();
      assert.equal(salesReport.salesCount, 2);
      assert.equal(salesReport.totalRevenue, 50);
      assert.equal(salesReport.totalPaidAmount, 22.5);

      const trendDate = new Date().toISOString().slice(0, 10);
      const trendResponse = await request(
        `/reports/sales/trend?from=${trendDate}&to=${trendDate}`,
        { token }
      );
      assert.equal(trendResponse.status, 200);
      const trend = await trendResponse.json();
      assert.equal(trend.trend.length, 1);
      assert.equal(trend.trend[0].salesCount, 2);

      const notificationsResponse = await request("/notifications", {
        token,
      });
      assert.equal(notificationsResponse.status, 200);
      const { notifications } = await notificationsResponse.json();
      assert.ok(notifications.length >= 1);
      const markReadResponse = await request(
        `/notifications/${notifications[0].id}/read`,
        { method: "PUT", token }
      );
      assert.equal(markReadResponse.status, 200);

      const usersResponse = await request("/users", { token });
      assert.equal(usersResponse.status, 200);
      assert.ok((await usersResponse.json()).users.length >= 3);

      const assistantResponse = await request("/assistant/chat", {
        method: "POST",
        token,
        body: { messages: [{ role: "user", content: "Summarize operations." }] },
      });
      assert.equal(assistantResponse.status, 503);

      const rejectedOversaleResponse = await request("/sales", {
        method: "POST",
        token,
        body: {
          customerId: customer.id,
          items: [{ productId: product.id, quantity: 6 }],
        },
      });
      assert.equal(rejectedOversaleResponse.status, 400);
      assert.equal(
        (await prisma.product.findUniqueOrThrow({ where: { id: product.id } }))
          .stock,
        4
      );
      assert.equal(
        await prisma.sale.count({ where: { customerId: customer.id } }),
        2
      );
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await prisma.$disconnect();
    }
  }
);
