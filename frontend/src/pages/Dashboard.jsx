
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  DollarSign,
  Package,
  Plus,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Users,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import {
  getDashboardData,
  getSalesByPeriod,
} from "../services/dashboard.service";
import {
  buildSalesTrendSeries,
  getSalesStatusSummary,
} from "../services/dashboard.helpers";

{/*HELPERS*/}
function formatCurrency(value) {
  return new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatCompactCurrency(value) {
  const number = Number(value || 0);

  if (number >= 1000000) {
    return `EGP ${(number / 1000000).toFixed(1)}M`;
  }

  if (number >= 1000) {
    return `EGP ${(number / 1000).toFixed(1)}K`;
  }

  return `EGP ${Math.round(number)}`;
}

function formatDate(date) {
  if (!date) return "-";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

function formatChartDate(date) {
  if (!date) return "";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
  }).format(new Date(`${date}T00:00:00`));
}

function formatTime(date) {
  if (!date) return "-";

  return new Intl.DateTimeFormat("en-EG", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

function getSalesBucketLabel(period) {
  if (period === "3M" || period === "6M") return "week";
  if (period === "1Y") return "month";
  return "day";
}

{/*DASHBOARD*/}
export default function Dashboard() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [dashboardData, setDashboardData] =
    useState(null);
  const [salesData, setSalesData] =
    useState([]);
  const [trendData, setTrendData] =
    useState([]);
  const [trendRange, setTrendRange] =
    useState(null);
  const [salesError, setSalesError] =
    useState("");
  const [selectedPeriod, setSelectedPeriod] =
    useState("30D");
  const [loading, setLoading] =
    useState(true);
  const [salesLoading, setSalesLoading] =
    useState(false);
  const [error, setError] =
    useState("");
  const [chartError, setChartError] =
    useState("");
  const [refreshing, setRefreshing] =
    useState(false);

  {/*INITIAL DASHBOARD*/}
  useEffect(() => {
    let mounted = true;
    async function loadDashboard() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        setError("");

        const result =
          await getDashboardData(token);

        if (!mounted) return;

        setDashboardData(
          result?.dashboard || null
        );

        setSalesData(
          Array.isArray(result?.sales?.sales)
            ? result.sales.sales
            : []
        );
        setSalesError(
          result?.salesUnavailable
            ? "Recent sales are temporarily unavailable."
            : ""
        );
      } catch (err) {
        console.error(
          "Dashboard error:",
          err
        );

        if (mounted) {
          setError(
            "Unable to load dashboard data."
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      mounted = false;
    };
  }, [token]);

  {/* =======================================================
  SALES PERIOD*/}

  useEffect(() => {
    let mounted = true;

    async function loadSales() {
      if (!token) return;

      try {
        setSalesLoading(true);
        setChartError("");

        const result =
          await getSalesByPeriod(
            token,
            selectedPeriod
          );

        if (!mounted) return;

        setTrendData(
          Array.isArray(result?.trend)
            ? result.trend
            : []
        );
        setTrendRange({
          from: result.from,
          to: result.to,
        });
      } catch (err) {
        console.error(
          "Sales period error:",
          err
        );
        if (mounted) {
          setTrendData([]);
          setTrendRange(null);
          setChartError("Unable to load sales trend data.");
        }
      } finally {
        if (mounted) {
          setSalesLoading(false);
        }
      }
    }

    loadSales();

    return () => {
      mounted = false;
    };
  }, [token, selectedPeriod]);

  {/*REFRESH*/}
  async function handleRefresh() {
    if (!token) return;

    try {
      setRefreshing(true);
      setError("");

      const result =
        await getDashboardData(token);

      setDashboardData(
        result?.dashboard || null
      );

      setSalesData(
        Array.isArray(result?.sales?.sales)
          ? result.sales.sales
          : []
      );
      setSalesError(
        result?.salesUnavailable
          ? "Recent sales are temporarily unavailable."
          : ""
      );

      const periodResult =
        await getSalesByPeriod(
          token,
          selectedPeriod
        );

      setTrendData(
        Array.isArray(periodResult?.trend)
          ? periodResult.trend
          : []
      );
      setTrendRange({
        from: periodResult.from,
        to: periodResult.to,
      });
      setChartError("");
    } catch (err) {
      console.error(
        "Refresh error:",
        err
      );
      setError("Unable to refresh dashboard data.");
    } finally {
      setRefreshing(false);
    }
  }

  {/*VALUES*/}
  const stats = useMemo(() => {
    const data = dashboardData || {};

    return [
      {
        title: "Revenue this month",
        value: formatCurrency(
          data.monthToDateRevenue
        ),
        change: data.revenueChangePercent,
        changeLabel: "vs same period last month",
        positive: (data.revenueChangePercent ?? 0) >= 0,
        icon: DollarSign,
        iconBg: "bg-indigo-50",
        iconColor: "text-indigo-800",
      },
      {
        title: "Sales this month",
        value: data.monthToDateSales ?? 0,
        change: data.salesChangePercent,
        changeLabel: "vs same period last month",
        positive: (data.salesChangePercent ?? 0) >= 0,
        icon: ShoppingCart,
        iconBg: "bg-blue-50",
        iconColor: "text-blue-700",
      },
      {
        title: "Inventory items",
        value: data.totalProducts ?? 0,
        detail: `${data.lowStockProducts ?? 0} low-stock products`,
        icon: Boxes,
        iconBg: "bg-slate-100",
        iconColor: "text-slate-700",
      },
      {
        title: "Customers",
        value: data.totalCustomers ?? 0,
        detail: `${data.newCustomersThisMonth ?? 0} added this month`,
        icon: Users,
        iconBg: "bg-cyan-50",
        iconColor: "text-cyan-800",
      },
    ];
  }, [dashboardData]);

  const recentSales = useMemo(() => {
    return [...salesData]
      .sort(
        (a, b) =>
          new Date(b.createdAt) -
          new Date(a.createdAt)
      )
      .slice(0, 5);
  }, [salesData]);
  const recentOrderStatuses = useMemo(
    () => getSalesStatusSummary(recentSales),
    [recentSales]
  );
  const salesTrendSeries = useMemo(
    () => buildSalesTrendSeries(trendData, trendRange, selectedPeriod),
    [trendData, trendRange, selectedPeriod]
  );

  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm">
            <CalendarDays size={16} />

            <span>
              {formatDate(new Date())}
            </span>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Good morning,{" "}
            {user?.name ||
              user?.username ||
              "there"}
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Here’s what’s happening with
            your business today.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-indigo-200 hover:text-indigo-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            size={17}
            className={
              refreshing
                ? "animate-spin"
                : ""
            }
          />

          {refreshing
            ? "Refreshing..."
            : "Refresh"}
        </button>
      </div>

      {/*ERROR*/}

      {error && (
        <div
          className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-white px-4 py-4 text-sm text-red-700 shadow-sm sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="w-fit rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
          >
            Try again
          </button>
        </div>
      )}

      {/*KPI CARDS*/}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard
            key={stat.title}
            {...stat}
          />
        ))}
      </div>

      <section
        aria-label="Additional business metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Today’s revenue</p>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {formatCurrency(dashboardData?.todayRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {dashboardData?.todaySales ?? 0} completed orders
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Average order value
          </p>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {formatCurrency(dashboardData?.averageOrderValue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across completed sales</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Outstanding balance
          </p>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {formatCurrency(dashboardData?.totalOutstandingAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Remaining on completed sales</p>
        </div>
      </section>

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Boxes size={18} />
            </div>
            <div>
              <h2 className="font-bold text-slate-900">Low-stock watch</h2>
              <p className="text-xs text-slate-500">
                Active products with five or fewer units
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate("/inventory")}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            View inventory
          </button>
        </div>

        {dashboardData?.lowStockItems?.length ? (
          <ul className="mt-4 divide-y divide-slate-100">
            {dashboardData.lowStockItems.map((product) => (
              <li
                key={product.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {product.name}
                  </p>
                  <p className="text-xs text-slate-500">{product.sku}</p>
                </div>
                <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                  {product.stock} left
                </span>
              </li>
            ))}
          </ul>
        ) : (
          dashboardData?.lowStockProducts === 0 ? (
            <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              No active products are at the low-stock threshold.
            </p>
          ) : (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              Inventory alerts are not available right now.
            </p>
          )
        )}
        </section>
        <RecentActivityPanel sales={recentSales} unavailable={salesError} />
      </div>

      {/*SALES OVERVIEW*/}
      <div className="grid min-w-0 gap-5">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50">
                <TrendingUp
                  size={18}
                  className="text-blue-600"
                />
              </div>

              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Sales Overview
                </h2>

                <p className="text-xs text-slate-400">
                  Revenue performance over
                  time
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            {[
              ["7D", "7D"],
              ["30D", "30D"],
              ["3M", "3M"],
              ["6M", "6M"],
              ["1Y", "1Y"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() =>
                  setSelectedPeriod(
                    value
                  )
                }
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  selectedPeriod === value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {salesLoading ? (
            <div className="flex min-h-[360px] items-center justify-center">
              <div className="text-center">
                <RefreshCw
                  size={25}
                  className="mx-auto animate-spin text-blue-500"
                />

                <p className="mt-3 text-sm font-medium text-slate-500">
                  Loading sales...
                </p>
              </div>
            </div>
          ) : chartError ? (
            <p className="flex min-h-[360px] items-center justify-center text-sm text-red-600" role="alert">
              {chartError}
            </p>
          ) : (
            <SalesChart
              data={salesTrendSeries}
              period={selectedPeriod}
            />
          )}
        </div>
        </section>
        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
          <SalesVolumeChart
            data={salesTrendSeries}
            totalOrders={salesTrendSeries.reduce(
              (sum, item) => sum + item.salesCount,
              0
            )}
            period={selectedPeriod}
            loading={salesLoading}
            error={chartError}
          />
          <OrderStatusPanel
            statuses={recentOrderStatuses}
            total={recentSales.length}
            unavailable={salesError}
            onViewSales={() => navigate("/sales")}
          />
        </div>
      </div>

      {/*QUICK ACTIONS*/}
      <section>
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">
            Quick Actions
          </h2>

          <p className="mt-1 text-xs text-slate-400">
            Quickly manage your business
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <QuickAction
            icon={Package}
            title="Manage Products"
            description="Review the product catalog"
            onClick={() => navigate("/products")}
          />

          <QuickAction
            icon={Users}
            title="Manage Customers"
            description="Review customer records"
            onClick={() => navigate("/customers")}
          />

          <QuickAction
            icon={Plus}
            title="Open Sales"
            description="Review and create sales"
            onClick={() => navigate("/sales")}
          />
        </div>
      </section>

      {/*RECENT TRANSACTIONS*/}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Recent Transactions
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              Latest sales activity
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate("/sales")}
            className="flex w-fit items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            View all
            <ChevronDown
              size={14}
              className="-rotate-90"
            />
          </button>
        </div>

        {salesError ? (
          <p
            className="flex min-h-32 items-center justify-center px-6 text-sm text-amber-700"
            role="alert"
          >
            {salesError}
          </p>
        ) : recentSales.length === 0 ? (
          <div className="flex h-48 items-center justify-center">
            <div className="text-center">
              <ShoppingCart
                size={30}
                className="mx-auto text-slate-300"
              />

              <p className="mt-3 text-sm font-semibold text-slate-500">
                No recent transactions
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70">
                  <th className="px-6 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Order
                  </th>

                  <th className="px-6 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Customer
                  </th>

                  <th className="px-6 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Status
                  </th>

                  <th className="px-6 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Amount
                  </th>

                  <th className="px-6 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Date
                  </th>
                </tr>
              </thead>

              <tbody>
                {recentSales.map(
                  (sale) => (
                    <tr
                      key={sale.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60"
                    >
                      <td className="px-6 py-4">
                        <span className="text-sm font-bold text-slate-800">
                          #
                          {String(
                            sale.id
                          ).padStart(
                            4,
                            "0"
                          )}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {sale.customer
                              ?.name ||
                              "Walk-in Customer"}
                          </p>

                          <p className="mt-0.5 text-xs text-slate-400">
                            {sale.customer
                              ?.email ||
                              "No email"}
                          </p>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <StatusBadge
                          status={
                            sale.status
                          }
                        />
                      </td>

                      <td className="px-6 py-4 text-right">
                        <span className="text-sm font-bold text-slate-900">
                          {formatCurrency(
                            sale.totalAmount
                          )}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div>
                          <p className="text-xs font-medium text-slate-600">
                            {formatDate(
                              sale.createdAt
                            )}
                          </p>

                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {formatTime(
                              sale.createdAt
                            )}
                          </p>
                        </div>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

{/*SALES CHART*/}
function SalesChart({ data, period }) {
  const displayData = data;
  const bucketLabel = getSalesBucketLabel(period);

  const totalSales =
    displayData.reduce(
      (sum, item) =>
        sum + item.amount,
      0
    );
  const maxValue = Math.max(
    ...displayData.map(
      (item) => item.amount
    ),
    1
  );
  const activePeriods = displayData.filter(
    (item) => item.amount > 0
  ).length;

  const chartWidth = 760;

  const chartHeight = 360;

  const paddingLeft = 70;
  const paddingRight = 25;
  const paddingTop = 30;
  const paddingBottom = 65;

  const graphWidth =
    chartWidth -
    paddingLeft -
    paddingRight;

  const graphHeight =
    chartHeight -
    paddingTop -
    paddingBottom;

  const graphBottom =
    paddingTop +
    graphHeight;

  const slotWidth = displayData.length
    ? graphWidth / displayData.length
    : 0;

  const barWidth =
    period === "30D"
      ? Math.min(
          14,
          slotWidth * 0.55
        )
      : Math.min(
          24,
          slotWidth * 0.6
        );

  return (
    <div className="min-w-0 rounded-2xl bg-slate-50/80 p-4 sm:p-5">
      {/*CHART*/}
      <div className="mb-5 flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-400">
            Period revenue
          </p>

          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatCurrency(
              totalSales
            )}
          </p>
        </div>

        <div className="hidden items-center gap-2 sm:flex">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />

          <span className="text-xs font-medium text-slate-500">
            Sales revenue
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto rounded-xl bg-white lg:overflow-x-hidden">
        <svg
          width="100%"
          height={chartHeight}
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          preserveAspectRatio="none"
          className="block min-w-[560px] lg:min-w-0"
        >
          {/*HORIZONTAL GRID*/}
          {[0, 1, 2, 3, 4].map(
            (line) => {
              const y =
                paddingTop +
                (graphHeight / 4) *
                  line;

              const value =
                maxValue -
                (maxValue / 4) *
                  line;

              return (
                <g key={line}>
                  <line
                    x1={paddingLeft}
                    y1={y}
                    x2={
                      chartWidth -
                      paddingRight
                    }
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                    strokeDasharray="5 5"
                  />

                  <text
                    x={
                      paddingLeft - 12
                    }
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontWeight="500"
                    fill="#94a3b8"
                  >
                    {formatCompactCurrency(
                      value
                    )}
                  </text>
                </g>
              );
            }
          )}

          {/*VERTICAL GRID*/}
          {displayData.map(
            (item, index) => {
              const x =
                paddingLeft +
                slotWidth * index +
                slotWidth / 2;
              const showVertical =
                period === "30D"
                  ? index % 3 === 0
                  : true;

              if (!showVertical) {
                return null;
              }

              return (
                <line
                  key={`grid-${item.date}`}
                  x1={x}
                  y1={paddingTop}
                  x2={x}
                  y2={graphBottom}
                  stroke="#eef2f7"
                  strokeWidth="1"
                  strokeDasharray="3 5"
                />
              );
            }
          )}

          <line
            x1={paddingLeft}
            y1={graphBottom}
            x2={
              chartWidth -
              paddingRight
            }
            y2={graphBottom}
            stroke="#cbd5e1"
            strokeWidth="1.5"
          />

          {/*BARS*/}
          {displayData.map(
            (item, index) => {
              const barHeight =
                item.amount > 0
                  ? (item.amount /
                      maxValue) *
                    graphHeight
                  : 0;

              const x =
                paddingLeft +
                slotWidth * index +
                slotWidth / 2;

              const y =
                graphBottom -
                barHeight;

              return (
                <g
                  key={`${item.date}-${index}`}
                  className="group"
                >
                  {item.amount > 0 ? (
                    <rect
                      x={
                        x -
                        barWidth / 2
                      }
                      y={y}
                      width={barWidth}
                      height={
                        barHeight
                      }
                      rx="5"
                      fill="#3b82f6"
                      className="cursor-pointer opacity-90 transition-all duration-150 hover:opacity-100"
                    />
                  ) : (
                    /* Empty day */
                    <rect
                      x={
                        x -
                        barWidth / 2
                      }
                      y={
                        graphBottom -
                        2
                      }
                      width={barWidth}
                      height="2"
                      rx="1"
                      fill="#cbd5e1"
                    />
                  )}

                  {/*HOVER TOOLTIP*/}
                  <g className="pointer-events-none opacity-0 transition-opacity group-hover:opacity-100">
                    {/* Tooltip shadow/background */}

                    <rect
                      x={
                        x - 62
                      }
                      y={Math.max(
                        y - 72,
                        8
                      )}
                      width="124"
                      height="58"
                      rx="9"
                      fill="#0f172a"
                    />

                    {/* Amount */}

                    <text
                      x={x}
                      y={Math.max(
                        y - 47,
                        31
                      )}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="700"
                      fill="#ffffff"
                    >
                      {formatCurrency(
                        item.amount
                      )}
                    </text>

                    {/* Date */}

                    <text
                      x={x}
                      y={Math.max(
                        y - 28,
                        50
                      )}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="500"
                      fill="#cbd5e1"
                    >
                      {formatChartDate(
                        item.date
                      )}
                    </text>
                  </g>

                  {/*DATE LABELS*/}
                  {(
                    period === "7D" ||
                    index % 3 === 0 ||
                    index ===
                      displayData.length -
                        1
                  ) && (
                    <text
                      x={x}
                      y={
                        chartHeight -
                        25
                      }
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="500"
                      fill="#94a3b8"
                    >
                      {formatChartDate(
                        item.date
                      )}
                    </text>
                  )}
                </g>
              );
            }
          )}
        </svg>
      </div>

      {/*CHART FOOTER*/}
      <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />

          <span className="text-xs font-medium text-slate-500">
            Sales
          </span>

          <span className="text-xs text-slate-300">
            •
          </span>

          <span className="text-xs text-slate-400">
            Empty days = 0
          </span>
        </div>

        <p className="text-xs text-slate-400">
          {activePeriods} active{" "}
          {bucketLabel}
          {activePeriods === 1 ? "" : "s"}
        </p>
      </div>
    </div>
  );
}

function SalesVolumeChart({ data, totalOrders, period, loading, error }) {
  const bucketLabel = getSalesBucketLabel(period);
  const width = 560;
  const height = 260;
  const padding = { top: 20, right: 16, bottom: 42, left: 38 };
  const graphWidth = width - padding.left - padding.right;
  const graphHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(
    1,
    ...data.map((item) => item.salesCount)
  );
  const tickCount = Math.min(maxValue, 4);
  const points = data.map((item, index) => {
    const x =
      padding.left +
      (data.length <= 1
        ? graphWidth / 2
        : (index / (data.length - 1)) * graphWidth);
    const y =
      padding.top +
      graphHeight -
      (item.salesCount / maxValue) * graphHeight;

    return { ...item, x, y };
  });
  const labelStep = Math.max(1, Math.ceil(data.length / 5));

  return (
    <section className="h-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-900">Sales volume</p>
          <p className="mt-1 text-xs text-slate-500">
            Orders per {bucketLabel} · {period}
          </p>
        </div>
        <div className="rounded-xl bg-indigo-50 px-3 py-2 text-right">
          <p className="text-lg font-bold text-indigo-900">{totalOrders}</p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
            Orders
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center text-sm text-slate-500">
          Loading sales volume...
        </div>
      ) : error ? (
        <p
          className="flex min-h-[220px] items-center justify-center text-center text-sm text-red-600"
          role="alert"
        >
          {error}
        </p>
      ) : totalOrders === 0 || data.length === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center text-center">
          <ShoppingCart size={26} className="text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            No sales in this period
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Orders will appear here when recorded.
          </p>
        </div>
      ) : (
        <div className="mt-4 min-w-0">
          <svg
            role="img"
            aria-label={`Sales volume trend for ${period}`}
            viewBox={`0 0 ${width} ${height}`}
            className="block h-auto w-full"
          >
            <title>Sales volume by date</title>
            {Array.from({ length: tickCount + 1 }, (_, tick) => {
              const value = Math.round(
                maxValue - (maxValue / tickCount) * tick
              );
              const y =
                padding.top +
                graphHeight -
                (value / maxValue) * graphHeight;

              return (
                <g key={tick}>
                  <line
                    x1={padding.left}
                    y1={y}
                    x2={width - padding.right}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray="4 5"
                  />
                  <text
                    x={padding.left - 9}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#94a3b8"
                  >
                    {value}
                  </text>
                </g>
              );
            })}
            {points.length > 1 && (
              <polyline
                fill="none"
                stroke="#1e3a8a"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
              />
            )}
            {points.map((point, index) => (
              <g key={point.date}>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={point.salesCount === 0 ? "3.5" : "4"}
                  fill={point.salesCount === 0 ? "#fff" : "#1e3a8a"}
                  stroke={point.salesCount === 0 ? "#94a3b8" : "#1e3a8a"}
                  strokeWidth="2"
                >
                  <title>
                    {point.salesCount === 0
                      ? `${formatChartDate(point.date)}: no sales`
                      : `${formatChartDate(point.date)}: ${point.salesCount} orders`}
                  </title>
                </circle>
                {(index % labelStep === 0 || index === points.length - 1) && (
                  <text
                    x={point.x}
                    y={height - 12}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {formatChartDate(point.date)}
                  </text>
                )}
              </g>
            ))}
          </svg>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-indigo-900" />
              Daily orders
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full border border-slate-400 bg-white" />
              Zero-order periods
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

function OrderStatusPanel({ statuses, total, unavailable, onViewSales }) {
  return (
    <section className="flex h-full min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-800">
              <ShoppingCart size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Order status
              </h2>
              <p className="text-xs text-slate-500">
                Latest {total} {total === 1 ? "sale" : "sales"}
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onViewSales}
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 hover:text-indigo-950"
        >
          All sales <ArrowRight size={14} />
        </button>
      </div>

      {unavailable ? (
        <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">
          Order status data is temporarily unavailable.
        </p>
      ) : total === 0 ? (
        <div className="mt-5 flex min-h-36 flex-col items-center justify-center rounded-xl bg-slate-50 text-center">
          <ShoppingCart size={24} className="text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            No orders to summarize
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Status counts appear after the first sale.
          </p>
        </div>
      ) : (
        <SalesStatusDonut statuses={statuses} total={total} />
      )}
      <p className="mt-auto border-t border-slate-100 pt-4 text-xs text-slate-500">
        Snapshot based on the most recent sales returned by the API.
      </p>
    </section>
  );
}

function SalesStatusDonut({ statuses, total }) {
  const colors = {
    COMPLETED: "#059669",
    DELIVERED: "#0f766e",
    PROCESSING: "#2563eb",
    PENDING: "#d97706",
    CANCELLED: "#e11d48",
    REFUNDED: "#7c3aed",
    RETURNED: "#9333ea",
    UNKNOWN: "#64748b",
  };
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const segments = statuses.reduce((result, { status, count }) => {
    const percentage = (count / total) * 100;
    const length = (percentage / 100) * circumference;
    const previous = result[result.length - 1];

    return [
      ...result,
      {
        status,
        count,
        percentage,
        length,
        offset: previous ? previous.offset + previous.length : 0,
      },
    ];
  }, []);

  return (
    <div className="my-4 grid min-w-0 flex-1 content-center grid-cols-[96px_minmax(0,1fr)] items-center gap-4">
      <div className="w-24">
        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label={`Sales status distribution for ${total} recent sales`}
          className="block h-auto w-full"
        >
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="12"
          />
          <g transform="rotate(-90 50 50)">
            {segments.map(({ status, count, percentage, length, offset }) => {
              return (
                <circle
                  key={status}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={colors[status] || "#4f46e5"}
                  strokeWidth="12"
                  strokeDasharray={`${length} ${circumference - length}`}
                  strokeDashoffset={-offset}
                  className="transition-opacity hover:opacity-80"
                >
                  <title>
                    {status.toLowerCase().replaceAll("_", " ")}: {count}{" "}
                    ({percentage.toFixed(1)}%)
                  </title>
                </circle>
              );
            })}
          </g>
          <text
            x="50"
            y="48"
            textAnchor="middle"
            className="fill-slate-900 text-[18px] font-bold"
          >
            {total}
          </text>
          <text
            x="50"
            y="62"
            textAnchor="middle"
            className="fill-slate-500 text-[7px] font-semibold uppercase tracking-wide"
          >
            sales
          </text>
        </svg>
      </div>

      <ul className="min-w-0 space-y-2">
        {statuses.map(({ status, count }) => {
          const percentage = (count / total) * 100;
          const label = status.toLowerCase().replaceAll("_", " ");

          return (
            <li
              key={status}
              className="flex min-w-0 items-center justify-between gap-2"
              title={`${label}: ${count} (${percentage.toFixed(1)}%)`}
            >
              <span className="flex min-w-0 items-center gap-2 text-xs capitalize text-slate-700">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: colors[status] || "#4f46e5" }}
                />
                <span className="truncate">{label}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="text-xs font-bold tabular-nums text-slate-900">
                  {count}
                </span>
                <span className="text-[11px] tabular-nums text-slate-500">
                  {" "}&middot; {percentage.toFixed(1)}%
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RecentActivityPanel({ sales, unavailable }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-800">
          <Activity size={18} />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Recent business activity
          </h2>
          <p className="text-xs text-slate-500">Latest sales events</p>
        </div>
      </div>

      {unavailable ? (
        <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">
          Recent activity is temporarily unavailable.
        </p>
      ) : sales.length === 0 ? (
        <div className="mt-5 flex min-h-36 flex-col items-center justify-center rounded-xl bg-slate-50 text-center">
          <Activity size={24} className="text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            No recent activity
          </p>
          <p className="mt-1 text-xs text-slate-500">
            New sales will appear here.
          </p>
        </div>
      ) : (
        <ol className="mt-4 divide-y divide-slate-100">
          {sales.slice(0, 4).map((sale) => (
            <li key={sale.id} className="flex items-start gap-3 py-3">
              <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-800">
                <ShoppingCart size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">
                  Sale #{String(sale.id).padStart(4, "0")}{" "}
                  <span className="font-normal text-slate-500">
                    · {sale.status?.toLowerCase() || "recorded"}
                  </span>
                </p>
                <p className="mt-1 truncate text-xs text-slate-500">
                  {sale.customer?.name || "Walk-in customer"} ·{" "}
                  {formatDate(sale.createdAt)} at {formatTime(sale.createdAt)}
                </p>
              </div>
              <span className="shrink-0 text-xs font-bold text-slate-800">
                {formatCurrency(sale.totalAmount)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

{/*STAT CARD*/}
function StatCard({
  title,
  value,
  change,
  changeLabel,
  detail,
  positive,
  icon: Icon,
  iconBg,
  iconColor,
}) {
  const hasChange = Number.isFinite(change);

  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconBg}`}
        >
          <Icon
            size={21}
            className={iconColor}
          />
        </div>

        {hasChange && (
          <div
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
              positive
                ? "bg-emerald-50 text-emerald-600"
                : "bg-red-50 text-red-600"
            }`}
          >
            {positive ? (
              <ArrowUpRight size={13} />
            ) : (
              <ArrowDownRight size={13} />
            )}
            {change > 0 ? "+" : ""}
            {change}%
          </div>
        )}
      </div>

      <div className="mt-5">
        <p className="text-xs font-medium text-slate-400">
          {title}
        </p>

        <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          {value}
        </p>
      </div>

      <p className="mt-4 min-h-4 text-xs text-slate-500">
        {hasChange ? changeLabel : detail}
      </p>
    </div>
  );
}

{/*QUICK ACTION*/}
function QuickAction({
  icon: Icon,
  title,
  description,
  onClick,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition group-hover:bg-blue-600 group-hover:text-white">
        <Icon size={20} />
      </div>

      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-800">
          {title}
        </p>

        <p className="mt-0.5 text-xs text-slate-400">
          {description}
        </p>
      </div>

      <Plus
        size={17}
        className="ml-auto text-slate-300 transition group-hover:text-blue-500"
      />
    </button>
  );
}

{/*STATUS BADGE*/}
function StatusBadge({
  status,
}) {
  const normalized =
    String(
      status || ""
    ).toUpperCase();

  const config =
    normalized === "COMPLETED"
      ? {
          label: "Completed",
          className:
            "bg-emerald-50 text-emerald-600",
          icon: CheckCircle2,
        }
      : normalized ===
        "PENDING"
      ? {
          label: "Pending",
          className:
            "bg-amber-50 text-amber-600",
          icon: Clock3,
        }
      : {
          label:
            normalized || "Unknown",
          className:
            "bg-slate-100 text-slate-600",
          icon: Clock3,
        };

  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${config.className}`}
    >
      <Icon size={12} />

      {config.label}
    </span>
  );
}

{/*SKELETON*/}
function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-24 rounded-2xl bg-slate-200" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map(
          (item) => (
            <div
              key={item}
              className="h-40 rounded-2xl bg-slate-200"
            />
          )
        )}
      </div>

      <div className="h-[500px] rounded-2xl bg-slate-200" />

      <div className="h-32 rounded-2xl bg-slate-200" />

      <div className="h-72 rounded-2xl bg-slate-200" />
    </div>
  );
}
