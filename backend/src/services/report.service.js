const prisma = require("../config/prisma");

const getSalesReport = async (from, to) => {
  const where = {};

  if (from || to) {
    where.createdAt = {};

    if (from) {
      where.createdAt.gte = new Date(`${from}T00:00:00.000Z`);
    }

    if (to) {
      where.createdAt.lte = new Date(`${to}T23:59:59.999Z`);
    }
  }

  const [salesCount, revenueResult, paidResult] = await Promise.all([
    prisma.sale.count({
      where,
    }),

    prisma.sale.aggregate({
      where,
      _sum: {
        totalAmount: true,
      },
    }),

    prisma.payment.aggregate({
      where: {
        status: "PAID",
        sale: where,
      },
      _sum: {
        amount: true,
      },
    }),
  ]);

  const totalRevenue = Number(
    revenueResult._sum.totalAmount || 0
  );

  const totalPaidAmount = Number(
    paidResult._sum.amount || 0
  );

  const totalOutstandingAmount = Math.max(
    0,
    totalRevenue - totalPaidAmount
  );

  return {
    salesCount,
    totalRevenue,
    totalPaidAmount,
    totalOutstandingAmount,
  };
};

const getSalesTrend = async (from, to) => {
  const rows = await prisma.$queryRaw`
    SELECT
      to_char(DATE_TRUNC('day', "createdAt"), 'YYYY-MM-DD') AS "date",
      COUNT(*)::int AS "salesCount",
      COALESCE(SUM("totalAmount"), 0)::float8 AS "amount"
    FROM "Sale"
    WHERE "createdAt" >= ${from}
      AND "createdAt" <= ${to}
      AND "status" = 'COMPLETED'
    GROUP BY DATE_TRUNC('day', "createdAt")
    ORDER BY DATE_TRUNC('day', "createdAt") ASC
  `;

  return rows.map((row) => ({
    ...row,
    amount: Number(row.amount),
  }));
};

module.exports = {
  getSalesReport,
  getSalesTrend,
};