const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { beforeEach, test } = require("node:test");

const product = {
  id: 1,
  name: "Test Product",
  price: 5,
  stock: 10,
  isActive: true,
};
const sales = [];
const saleItems = [];
const inventoryTransactions = [];
let simulateStockRace = true;

const fakePrisma = {
  customer: {
    findUnique: async () => ({ id: 1 }),
  },
  $transaction: async (callback) => {
    const saleCount = sales.length;
    const saleItemCount = saleItems.length;
    const transactionCount = inventoryTransactions.length;
    const tx = {
      product: {
        findUnique: async () => ({ ...product }),
        updateMany: async ({ where, data }) => {
          assert.equal(where.stock.gte, data.stock.decrement);
          if (simulateStockRace) {
            product.stock = 2;
            return { count: 0 };
          }
          product.stock -= data.stock.decrement;
          return { count: 1 };
        },
      },
      sale: {
        create: async ({ data }) => {
          const sale = { id: 1, ...data };
          sales.push(sale);
          return sale;
        },
        findUnique: async ({ where }) => {
          const createdSale = sales.find((item) => item.id === where.id);
          return createdSale
            ? { ...createdSale, items: [...saleItems], payments: [] }
            : null;
        },
      },
      saleItem: {
        create: async ({ data }) => {
          saleItems.push(data);
          return data;
        },
      },
      inventoryTransaction: {
        create: async ({ data }) => {
          inventoryTransactions.push(data);
          return data;
        },
      },
    };

    try {
      return await callback(tx);
    } catch (error) {
      sales.length = saleCount;
      saleItems.length = saleItemCount;
      inventoryTransactions.length = transactionCount;
      throw error;
    }
  },
};

const prismaModulePath = path.resolve(
  __dirname,
  "../src/config/prisma.js"
);
const originalModuleLoad = Module._load;
Module._load = function loadWithSaleMock(request, parent, isMain) {
  if (
    parent &&
    Module._resolveFilename(request, parent, isMain) === prismaModulePath
  ) {
    return fakePrisma;
  }
  return originalModuleLoad.call(this, request, parent, isMain);
};

let createSale;
try {
  ({ createSale } = require("../src/controllers/sale.controller"));
} finally {
  Module._load = originalModuleLoad;
}

beforeEach(() => {
  product.stock = 10;
  sales.length = 0;
  saleItems.length = 0;
  inventoryTransactions.length = 0;
  simulateStockRace = true;
});

test("sale stock race aborts the sale and its ledger transaction", async () => {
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
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    await createSale(
      {
        body: {
          customerId: 1,
          items: [{ productId: 1, quantity: 5 }],
        },
        user: { id: 9 },
      },
      response
    );
  } finally {
    console.error = originalConsoleError;
  }

  assert.equal(status, 400);
  assert.equal(body.message, "Insufficient stock");
  assert.equal(body.currentStock, 2);
  assert.equal(sales.length, 0);
  assert.equal(saleItems.length, 0);
  assert.equal(inventoryTransactions.length, 0);
});

test("regular sale creation records an order but no payment", async () => {
  simulateStockRace = false;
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

  await createSale(
    {
      body: {
        customerId: 1,
        items: [{ productId: 1, quantity: 2 }],
      },
      user: { id: 9 },
    },
    response
  );

  assert.equal(status, 201);
  assert.equal(body.sale.status, "COMPLETED");
  assert.deepEqual(body.sale.payments, []);
  assert.equal(product.stock, 8);
  assert.equal(inventoryTransactions.length, 1);
});
