import API from "./api";
import {
  getPeriodDates,
  resolveDashboardRequests,
} from "./dashboard.helpers";

export { getPeriodDates } from "./dashboard.helpers";

export async function getDashboardData(token) {
  const headers = {
    Authorization: `Bearer ${token}`,
  };

  return resolveDashboardRequests(
    API.get("/dashboard", { headers }),
    API.get("/sales", {
      headers,
      params: {
        page: 1,
        limit: 5,
      },
    }),
  );
}

/*
|--------------------------------------------------------------------------
| Sales By Period
|--------------------------------------------------------------------------
*/

export async function getSalesByPeriod(token, period = "30D") {
  const headers = {
    Authorization: `Bearer ${token}`,
  };

  const { from, to } = getPeriodDates(period);
  const { data } = await API.get("/reports/sales/trend", {
    headers,
    params: { from, to },
  });

  return {
    trend: Array.isArray(data.trend) ? data.trend : [],
    period,
    from,
    to,
  };
}