const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { beforeEach, test } = require("node:test");

let product;
let transactions;
let failTransactionCreate;
let transactionTail = Promise.resolve();

const fakePrisma = {
  $transaction: async (callback) => {
    const previousTransaction = transactionTail;
    let releaseTransaction;
    transactionTail = new Promise((resolve) => {
      releaseTransaction = resolve;
    });
    await previousTransaction;

    const originalProduct = product ? { ...product } : null;
    const originalTransactionCount = transactions.length;
    const tx = {
      product: {
        updateMany: async ({ where, data }) => {
          if (
            !product ||
            product.id !== where.id ||
            (where.stock?.gte !== undefined &&
              product.stock < where.stock.gte)
          ) {
            return { count: 0 };
          }

          if (data.stock.increment !== undefined) {
            product.stock += data.stock.increment;
          } else {
            product.stock -= data.stock.decrement;
          }
          return { count: 1 };
        },
        findUnique: async ({ where, select }) => {
          if (!product || product.id !== where.id) return null;
          return select ? { stock: product.stock } : { ...product };
        },
      },
      inventoryTransaction: {
        create: async ({ data }) => {
          if (failTransactionCreate) {
            throw new Error("Simulated ledger write failure");
          }
          const transaction = {
            id: transactions.length + 1,
            ...data,
          };
          transactions.push(transaction);
          return transaction;
        },
      },
    };

    try {
      return await callback(tx);
    } catch (error) {
      product = originalProduct;
      transactions.length = originalTransactionCount;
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
const notificationModulePath = path.resolve(
  __dirname,
  "../src/services/notification.service.js"
);
const originalModuleLoad = Module._load;
Module._load = function loadWithInventoryMocks(request, parent, isMain) {
  if (parent) {
    const resolved = Module._resolveFilename(request, parent, isMain);
    if (resolved === prismaModulePath) return fakePrisma;
    if (resolved === notificationModulePath) {
      return { notifyLowStock: async () => {} };
    }
  }
  return originalModuleLoad.call(this, request, parent, isMain);
};

let createInventoryTransaction;
try {
  ({ createInventoryTransaction } = require("../src/controllers/inventory.controller"));
} finally {
  Module._load = originalModuleLoad;
}

beforeEach(() => {
  product = { id: 1, name: "Test Product", stock: 20 };
  transactions = [];
  failTransactionCreate = false;
  transactionTail = Promise.resolve();
});

const submitTransaction = async (type, quantity, productId = 1) => {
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

  await createInventoryTransaction(
    { body: { productId, type, quantity } },
    response
  );
  return { status, body };
};

test("all transaction types apply their signed stock changes once", async () => {
  const cases = [
    ["PURCHASE", 5, 25],
    ["RETURN", 3, 28],
    ["SALE", 4, 24],
    ["DAMAGE", 2, 22],
    ["ADJUSTMENT", 6, 28],
    ["ADJUSTMENT", -8, 20],
  ];

  for (const [type, quantity, expectedStock] of cases) {
    const result = await submitTransaction(type, quantity);
    assert.equal(result.status, 201);
    assert.equal(result.body.product.stock, expectedStock);
  }

  assert.deepEqual(
    transactions.map(({ type, quantity }) => [type, quantity]),
    cases.map(([type, quantity]) => [type, quantity])
  );
});

test("concurrent stock reductions cannot overdraw the product", async () => {
  const results = await Promise.all([
    submitTransaction("SALE", 15),
    submitTransaction("DAMAGE", 10),
  ]);

  assert.deepEqual(
    results.map(({ status }) => status).sort(),
    [201, 400]
  );
  assert.equal(product.stock >= 0, true);
  assert.equal(transactions.length, 1);
});

test("failed ledger writes roll back the stock update", async () => {
  failTransactionCreate = true;
  const originalConsoleError = console.error;
  console.error = () => {};
  let result;

  try {
    result = await submitTransaction("PURCHASE", 5);
  } finally {
    console.error = originalConsoleError;
  }

  assert.equal(result.status, 500);
  assert.equal(product.stock, 20);
  assert.equal(transactions.length, 0);
});

test("decreases that exceed stock are rejected without a ledger entry", async () => {
  const result = await submitTransaction("ADJUSTMENT", -21);

  assert.equal(result.status, 400);
  assert.equal(result.body.currentStock, 20);
  assert.equal(product.stock, 20);
  assert.equal(transactions.length, 0);
});
