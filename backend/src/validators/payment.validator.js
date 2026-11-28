const { z } = require("zod");

const createPaymentSchema = z.object({
  saleId: z.coerce
    .number()
    .int("Sale ID must be an integer")
    .positive("Sale ID must be greater than 0"),

  amount: z.coerce
    .number()
    .positive("Payment amount must be greater than 0")
    .refine(
      (amount) =>
        Math.abs(amount * 100 - Math.round(amount * 100)) <= 1e-6,
      "Payment amount must have at most 2 decimal places"
    ),

  method: z.enum(
    ["CASH", "CARD", "BANK_TRANSFER", "WALLET"],
    {
      message: "Invalid payment method",
    }
  ),
});

module.exports = {
  createPaymentSchema,
};