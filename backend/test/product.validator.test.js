const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  createProductSchema,
  updateProductSchema,
} = require("../src/validators/product.validator");

const validProduct = {
  name: "Test Product",
  sku: "TEST-001",
  barcode: "123456789",
  description: "Test description",
  categoryId: 1,
  price: 12.5,
  costPrice: 8,
  stock: 5,
};

test("product creation accepts all product fields and normalizes values", () => {
  const parsed = createProductSchema.parse({
    ...validProduct,
    name: "  Test Product  ",
    sku: " TEST-001 ",
    stock: "5",
  });

  assert.equal(parsed.name, "Test Product");
  assert.equal(parsed.sku, "TEST-001");
  assert.equal(parsed.stock, 5);
  assert.equal(parsed.isActive, true);
});

test("product creation rejects invalid prices, stock, and missing category", () => {
  for (const product of [
    { ...validProduct, price: 0 },
    { ...validProduct, costPrice: 13 },
    { ...validProduct, stock: -1 },
    { ...validProduct, stock: 1.5 },
    { ...validProduct, categoryId: undefined },
  ]) {
    assert.equal(createProductSchema.safeParse(product).success, false);
  }
});

test("barcode and description may be omitted", () => {
  const { barcode, description, ...product } = validProduct;
  const parsed = createProductSchema.parse(product);

  assert.equal(parsed.barcode, undefined);
  assert.equal(parsed.description, undefined);
});

test("product updates cannot change stock outside inventory transactions", () => {
  const parsed = updateProductSchema.parse({
    name: "Updated Product",
    stock: 99,
  });

  assert.equal(parsed.name, "Updated Product");
  assert.equal(parsed.stock, undefined);
});
