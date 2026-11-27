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
