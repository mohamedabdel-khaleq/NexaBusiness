const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { beforeEach, test } = require("node:test");

let sale;
let transactionTail = Promise.resolve();

const fakePrisma = {
  $transaction: async (callback) => {
    const previousTransaction = transactionTail;
    let releaseTransaction;
    transactionTail = new Promise((resolve) => {
      releaseTransaction = resolve;
    });
    await previousTransaction;

    const originalPayments = sale.payments.map((payment) => ({ ...payment }));
    const tx = {
      $queryRaw: async (strings, saleId) => {
        assert.match(strings.join("?"), /FOR UPDATE/);
        assert.equal(saleId, sale.id);
        return [{ id: sale.id }];
      },
      sale: {
        findUnique: async ({ where }) =>
          where.id === sale.id
            ? { ...sale, payments: sale.payments.map((payment) => ({ ...payment })) }
            : null,
      },
      payment: {
        create: async ({ data }) => {
          const payment = {
            id: sale.payments.length + 1,
            ...data,
          };
          sale.payments.push(payment);
          return payment;
        },
      },
    };

    try {
      return await callback(tx);
    } catch (error) {
      sale.payments = originalPayments;
      throw error;
    } finally {
      releaseTransaction();
    }
  },
};

const prismaModulePath = path.resolve(
  __dirname,
  "../src/config/prisma.js"
);
const originalModuleLoad = Module._load;
Module._load = function loadWithPaymentMock(request, parent, isMain) {
  if (
    parent &&
    Module._resolveFilename(request, parent, isMain) === prismaModulePath
  ) {
    return fakePrisma;
  }
  return originalModuleLoad.call(this, request, parent, isMain);
};

let createPayment;
try {
  ({ createPayment } = require("../src/controllers/payment.controller"));
} finally {
  Module._load = originalModuleLoad;
}

beforeEach(() => {
  sale = {
    id: 1,
    totalAmount: 100,
    status: "COMPLETED",
    payments: [],
  };
  transactionTail = Promise.resolve();
});

const submitPayment = async (amount) => {
  let status;
  let body;
  const response = {
    status(value) {
      status = value;
      return this;
    },
    json(value) {
      body = value;
      return this;
    },
  };

  await createPayment(
    { body: { saleId: 1, amount, method: "CASH" } },
    response
  );
  return { status, body };
};

test("separate sale payments report partial and fully paid balances", async () => {
  const partial = await submitPayment(40);
  assert.equal(partial.status, 201);
  assert.deepEqual(partial.body.summary, {
    saleTotal: 100,
    totalPaid: 40,
    remainingAmount: 60,
    paymentStatus: "PARTIALLY_PAID",
  });

  const finalPayment = await submitPayment(60);
  assert.equal(finalPayment.status, 201);
  assert.deepEqual(finalPayment.body.summary, {
    saleTotal: 100,
    totalPaid: 100,
    remainingAmount: 0,
    paymentStatus: "PAID",
  });
  assert.equal(sale.status, "COMPLETED");
  assert.equal(sale.payments.length, 2);
});

test("payment creation rejects overpayment without changing the sale", async () => {
  sale.payments.push({
    id: 1,
    saleId: 1,
    amount: 80,
    status: "PAID",
  });

  const result = await submitPayment(20.01);

  assert.equal(result.status, 400);
  assert.equal(result.body.remainingAmount, 20);
  assert.equal(sale.payments.length, 1);
  assert.equal(sale.status, "COMPLETED");
});

test("concurrent payments cannot exceed the sale balance", async () => {
  const results = await Promise.all([
    submitPayment(60),
    submitPayment(60),
  ]);

  assert.deepEqual(
    results.map(({ status }) => status).sort(),
    [201, 400]
  );
  assert.equal(
    sale.payments.reduce((sum, payment) => sum + payment.amount, 0),
    60
  );
});

test("non-paid payment records do not reduce the outstanding balance", async () => {
  sale.payments.push({
    id: 1,
    saleId: 1,
    amount: 90,
    status: "PENDING",
  });

  const result = await submitPayment(100);

  assert.equal(result.status, 201);
  assert.equal(result.body.summary.paymentStatus, "PAID");
  assert.equal(result.body.summary.totalPaid, 100);
});
