const toCents = (value) => {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
};

export const getPaidAmount = (sale) =>
  (sale?.payments || []).reduce((total, payment) => {
    if (String(payment.status || "").toUpperCase() !== "PAID") {
      return total;
    }

    return total + toCents(payment.amount);
  }, 0) / 100;

export const getRemainingAmount = (sale) =>
  Math.max(
    0,
    toCents(sale?.totalAmount) - Math.round(getPaidAmount(sale) * 100)
  ) / 100;

export const getSalePaymentSummary = (sale) => {
  const saleTotalCents = toCents(sale?.totalAmount);
  const totalPaidCents = Math.round(getPaidAmount(sale) * 100);
  const remainingCents = Math.max(0, saleTotalCents - totalPaidCents);

  return {
    saleTotal: saleTotalCents / 100,
    totalPaid: totalPaidCents / 100,
    remainingAmount: remainingCents / 100,
    paymentStatus:
      totalPaidCents <= 0
        ? "UNPAID"
        : remainingCents === 0
          ? "PAID"
          : "PARTIALLY_PAID",
  };
};
