const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createPaymentSchema } = require("../src/validators/payment.validator");

test("payment amounts accept positive currency values to two decimal places", () => {
  assert.equal(
    createPaymentSchema.safeParse({
      saleId: "1",
      amount: "12.34",
      method: "CASH",
    }).success,
    true
  );

  assert.equal(
    createPaymentSchema.safeParse({
      saleId: 1,
      amount: 12.345,
      method: "CASH",
    }).success,
    false
  );
});
