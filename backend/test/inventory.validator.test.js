const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createInventorySchema } = require("../src/validators/inventory.validator");

test("all transaction types accept positive whole-number quantities", () => {
  for (const type of [
    "PURCHASE",
    "RETURN",
    "SALE",
    "DAMAGE",
    "ADJUSTMENT",
  ]) {
    assert.equal(
      createInventorySchema.safeParse({
        productId: "1",
        type,
        quantity: "3",
      }).success,
      true
    );
  }
});

test("only adjustments accept negative quantities, and adjustments cannot be zero", () => {
  assert.equal(
    createInventorySchema.safeParse({
      productId: 1,
      type: "ADJUSTMENT",
      quantity: -3,
    }).success,
    true
  );

  for (const [type, quantity] of [
    ["PURCHASE", -3],
    ["RETURN", -3],
    ["SALE", -3],
    ["DAMAGE", -3],
    ["ADJUSTMENT", 0],
    ["ADJUSTMENT", 1.5],
  ]) {
    assert.equal(
      createInventorySchema.safeParse({
        productId: 1,
        type,
        quantity,
      }).success,
      false
    );
  }
});
