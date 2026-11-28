import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getPaidAmount,
  getRemainingAmount,
  getSalePaymentSummary,
} from "../src/pages/payment.helpers.js";

test("payment summary reports the full balance for an unpaid sale", () => {
  const summary = getSalePaymentSummary({
    totalAmount: "1000.00",
    payments: [],
  });

  assert.deepEqual(summary, {
    saleTotal: 1000,
    totalPaid: 0,
    remainingAmount: 1000,
    paymentStatus: "UNPAID",
  });
});

test("payment summary handles partial payments in cents and ignores unpaid records", () => {
  const sale = {
    totalAmount: "1000.00",
    payments: [
      { amount: "0.10", status: "PAID" },
      { amount: "0.20", status: "PAID" },
      { amount: "500.00", status: "PENDING" },
    ],
  };

  assert.equal(getPaidAmount(sale), 0.3);
  assert.equal(getRemainingAmount(sale), 999.7);
  assert.equal(getSalePaymentSummary(sale).paymentStatus, "PARTIALLY_PAID");
});

test("payment summary marks a fully paid sale without a negative balance", () => {
  const summary = getSalePaymentSummary({
    totalAmount: "1000.00",
    payments: [{ amount: "1000.00", status: "PAID" }],
  });

  assert.equal(summary.paymentStatus, "PAID");
  assert.equal(summary.remainingAmount, 0);
});
