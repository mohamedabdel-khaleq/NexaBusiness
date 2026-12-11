import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSalesTrendSeries,
  getPeriodDates,
  getSalesStatusSummary,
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

test("sales trend fills empty dates and retains revenue and order counts", () => {
  assert.deepEqual(
    buildSalesTrendSeries(
      [
        { date: "2026-12-10", amount: 24.5, salesCount: 2 },
        { date: "2026-12-12", amount: 10, salesCount: 1 },
        { createdAt: "not-a-date", amount: 500, salesCount: 4 },
      ],
      { from: "2026-12-10", to: "2026-12-12" },
      "7D"
    ),
    [
      { date: "2026-12-10", amount: 24.5, salesCount: 2 },
      { date: "2026-12-11", amount: 0, salesCount: 0 },
      { date: "2026-12-12", amount: 10, salesCount: 1 },
    ]
  );
});

test("sales trend aggregates calendar ranges into weeks and months", () => {
  assert.deepEqual(
    buildSalesTrendSeries(
      [
        { date: "2026-12-27", amount: 40, salesCount: 2 },
        { date: "2027-01-01", amount: 30, salesCount: 1 },
      ],
      { from: "2026-12-25", to: "2027-01-01" },
      "3M"
    ),
    [
      { date: "2026-12-25", amount: 40, salesCount: 2 },
      { date: "2027-01-01", amount: 30, salesCount: 1 },
    ]
  );
  assert.deepEqual(
    buildSalesTrendSeries(
      [
        { date: "2026-12-31", amount: 40, salesCount: 2 },
        { date: "2027-01-01", amount: 30, salesCount: 1 },
      ],
      { from: "2026-12-31", to: "2027-01-01" },
      "1Y"
    ),
    [
      { date: "2026-12-01", amount: 40, salesCount: 2 },
      { date: "2027-01-01", amount: 30, salesCount: 1 },
    ]
  );
});

test("sales status summary normalizes status labels and counts unknown values", () => {
  assert.deepEqual(
    getSalesStatusSummary([
      { status: "completed" },
      { status: "COMPLETED" },
      { status: "pending" },
      {},
    ]),
    [
      { status: "COMPLETED", count: 2 },
      { status: "PENDING", count: 1 },
      { status: "UNKNOWN", count: 1 },
    ]
  );
});
