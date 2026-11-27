import assert from "node:assert/strict";
import test from "node:test";
import {
  getPeriodDates,
  resolveDashboardRequests,
} from "../src/services/dashboard.helpers.js";

test("calendar periods clamp month-end and leap-day boundaries", () => {
  assert.deepEqual(
    getPeriodDates("3M", new Date("2026-05-31T12:00:00.000Z")),
    { from: "2026-02-28", to: "2026-05-31" }
  );
  assert.deepEqual(
    getPeriodDates("1Y", new Date("2024-02-29T12:00:00.000Z")),
    { from: "2023-02-28", to: "2024-02-29" }
  );
});

test("dashboard data remains available when recent sales fail", async () => {
  const dashboard = { totalRevenue: 120 };
  const result = await resolveDashboardRequests(
    Promise.resolve({ data: dashboard }),
    Promise.reject(new Error("Recent sales request failed"))
  );

  assert.equal(result.dashboard, dashboard);
  assert.equal(result.sales, null);
  assert.equal(result.salesUnavailable, true);
});
