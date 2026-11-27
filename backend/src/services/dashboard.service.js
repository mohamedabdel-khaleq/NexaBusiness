const prisma = require("../config/prisma");

const percentageChange = (current, previous) => {
  if (previous === 0) {
    return null;
  }

  return Number((((current - previous) / previous) * 100).toFixed(1));
};

const getDashboardStats = async () => {
  const now = new Date();
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  );
  const previousMonthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
  );
  const previousMonthDays = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)
  ).getUTCDate();
  const previousMonthEnd = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - 1,
      Math.min(now.getUTCDate(), previousMonthDays),
      now.getUTCHours(),
      now.getUTCMinutes(),
      now.getUTCSeconds(),
      now.getUTCMilliseconds()
    )
  );

  const completedSales = { status: "COMPLETED" };
  const [
    totalProducts,
    totalCustomers,
    totalEmployees,
    totalSales,
    totalPayments,
    revenueResult,
    paidAmountResult,
    lowStockProducts,
    lowStockItems,
    todaySales,
    todayRevenueResult,
    monthToDateSales,
    previousMonthToDateSales,
    monthToDateRevenueResult,
    previousMonthToDateRevenueResult,
    newCustomersThisMonth,
  ] = await Promise.all([
    prisma.product.count(),
    prisma.customer.count(),
    prisma.employee.count(),
    prisma.sale.count({ where: completedSales }),
    prisma.payment.count(),
    prisma.sale.aggregate({
      where: completedSales,
      _sum: { totalAmount: true },
    }),
    prisma.payment.aggregate({
      where: {
        status: "PAID",
        sale: completedSales,
      },
      _sum: { amount: true },
    }),
    prisma.product.count({
      where: { stock: { lte: 5 }, isActive: true },
    }),
    prisma.product.findMany({
      where: { stock: { lte: 5 }, isActive: true },
      orderBy: [{ stock: "asc" }, { name: "asc" }],
      take: 5,
      select: { id: true, name: true, sku: true, stock: true },
    }),
    prisma.sale.count({
      where: {
        ...completedSales,
        createdAt: { gte: todayStart },
      },
    }),
    prisma.sale.aggregate({
      where: {
        ...completedSales,
        createdAt: { gte: todayStart },
      },
      _sum: { totalAmount: true },
    }),
    prisma.sale.count({
      where: {
        ...completedSales,
        createdAt: { gte: monthStart, lte: now },
      },
    }),
    prisma.sale.count({
      where: {
        ...completedSales,
        createdAt: { gte: previousMonthStart, lte: previousMonthEnd },
      },
    }),
    prisma.sale.aggregate({
      where: {
        ...completedSales,
        createdAt: { gte: monthStart, lte: now },
      },
      _sum: { totalAmount: true },
    }),
    prisma.sale.aggregate({
      where: {
        ...completedSales,
        createdAt: { gte: previousMonthStart, lte: previousMonthEnd },
      },
      _sum: { totalAmount: true },
    }),
    prisma.customer.count({
      where: { createdAt: { gte: monthStart, lte: now } },
    }),
  ]);

  const totalRevenue = Number(revenueResult._sum.totalAmount || 0);
  const totalPaidAmount = Number(paidAmountResult._sum.amount || 0);
  const monthToDateRevenue = Number(
    monthToDateRevenueResult._sum.totalAmount || 0
  );
  const previousMonthToDateRevenue = Number(
    previousMonthToDateRevenueResult._sum.totalAmount || 0
  );

  return {
    totalProducts,
    totalCustomers,
    totalEmployees,
    totalSales,
    totalRevenue,
    totalPayments,
    totalPaidAmount,
    totalOutstandingAmount: Math.max(0, totalRevenue - totalPaidAmount),
    averageOrderValue: totalSales ? totalRevenue / totalSales : 0,
    lowStockProducts,
    lowStockItems,
    todaySales,
    todayRevenue: Number(todayRevenueResult._sum.totalAmount || 0),
    monthToDateSales,
    previousMonthToDateSales,
    monthToDateRevenue,
    previousMonthToDateRevenue,
    revenueChangePercent: percentageChange(
      monthToDateRevenue,
      previousMonthToDateRevenue
    ),
    salesChangePercent: percentageChange(
      monthToDateSales,
      previousMonthToDateSales
    ),
    newCustomersThisMonth,
  };
};

module.exports = {
  getDashboardStats,
};
