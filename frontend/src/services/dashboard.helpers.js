function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

export function getPeriodDates(period, referenceDate = new Date()) {
  const to = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate()
    )
  );
  const from = new Date(
    Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate())
  );

  const months = {
    "3M": 3,
    "6M": 6,
    "1Y": 12,
  }[period];

  if (months) {
    const dayOfMonth = from.getUTCDate();
    from.setUTCDate(1);
    from.setUTCMonth(from.getUTCMonth() - months);
    const lastDayOfMonth = new Date(
      Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)
    ).getUTCDate();
    from.setUTCDate(Math.min(dayOfMonth, lastDayOfMonth));
  } else {
    const days = { "7D": 7, "30D": 30 }[period] || 30;
    from.setUTCDate(from.getUTCDate() - days + 1);
  }

  return {
    from: formatDate(from),
    to: formatDate(to),
  };
}

export async function resolveDashboardRequests(
  dashboardRequest,
  salesRequest
) {
  const [dashboardResult, salesResult] = await Promise.allSettled([
    dashboardRequest,
    salesRequest,
  ]);

  if (dashboardResult.status === "rejected") {
    throw dashboardResult.reason;
  }

  return {
    dashboard: dashboardResult.value.data,
    sales: salesResult.status === "fulfilled" ? salesResult.value.data : null,
    salesUnavailable: salesResult.status === "rejected",
  };
}

export function getSalesStatusSummary(sales) {
  const counts = new Map();

  for (const sale of Array.isArray(sales) ? sales : []) {
    const status = String(sale?.status || "UNKNOWN").toUpperCase();
    counts.set(status, (counts.get(status) || 0) + 1);
  }

  return [...counts.entries()]
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => a.status.localeCompare(b.status));
}

export function buildSalesTrendSeries(sales, range, period) {
  if (!range?.from || !range?.to) {
    return [];
  }

  const firstDate = new Date(`${range.from}T00:00:00.000Z`);
  const lastDate = new Date(`${range.to}T00:00:00.000Z`);
  if (
    Number.isNaN(firstDate.getTime()) ||
    Number.isNaN(lastDate.getTime()) ||
    firstDate > lastDate
  ) {
    return [];
  }

  const dailyData = [];
  for (
    const date = new Date(firstDate);
    date <= lastDate;
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    dailyData.push({
      date: date.toISOString().slice(0, 10),
      amount: 0,
      salesCount: 0,
    });
  }

  const dataByDate = new Map(dailyData.map((item) => [item.date, item]));
  for (const sale of Array.isArray(sales) ? sales : []) {
    let date = sale?.date ? String(sale.date).slice(0, 10) : null;
    if (!date && sale?.createdAt) {
      const createdAt = new Date(sale.createdAt);
      if (!Number.isNaN(createdAt.getTime())) {
        date = createdAt.toISOString().slice(0, 10);
      }
    }
    const day = date ? dataByDate.get(date) : null;

    if (!day) {
      continue;
    }

    const amount = Number(sale.amount ?? sale.totalAmount ?? 0);
    const salesCount = Number(sale.salesCount ?? 0);
    day.amount += Number.isFinite(amount) ? amount : 0;
    day.salesCount += Number.isFinite(salesCount) ? salesCount : 0;
  }

  if (period === "3M" || period === "6M") {
    const weeklyData = [];
    for (let index = 0; index < dailyData.length; index += 7) {
      const week = dailyData.slice(index, index + 7);
      weeklyData.push({
        date: week[0].date,
        amount: week.reduce((total, item) => total + item.amount, 0),
        salesCount: week.reduce((total, item) => total + item.salesCount, 0),
      });
    }
    return weeklyData;
  }

  if (period === "1Y") {
    const monthlyData = new Map();
    for (const item of dailyData) {
      const month = item.date.slice(0, 7);
      const totals = monthlyData.get(month) || {
        date: `${month}-01`,
        amount: 0,
        salesCount: 0,
      };
      totals.amount += item.amount;
      totals.salesCount += item.salesCount;
      monthlyData.set(month, totals);
    }
    return [...monthlyData.values()];
  }

  return dailyData;
}
