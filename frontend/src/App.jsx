import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { useAuth } from "./context/AuthContext";

import DashboardLayout from "./layouts/DashboardLayout";

const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ApiTest = lazy(() => import("./pages/ApiTest"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Sales = lazy(() => import("./pages/Sales"));
const Products = lazy(() => import("./pages/Products"));
const Categories = lazy(() => import("./pages/Categories"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Customers = lazy(() => import("./pages/Customers"));
const Employees = lazy(() => import("./pages/Employees"));
const Departments = lazy(() => import("./pages/Departments"));
const DeliveryOrders = lazy(() => import("./pages/DeliveryOrders"));
const DeliveryDrivers = lazy(() => import("./pages/DeliveryDrivers"));
const Payments = lazy(() => import("./pages/Payments"));
const Reports = lazy(() => import("./pages/Reports"));
const UsersPage = lazy(() => import("./pages/Users"));
const Settings = lazy(() => import("./pages/Settings"));
const HelpSupport = lazy(() => import("./pages/HelpSupport"));
const Assistant = lazy(() => import("./pages/Assistant"));

function App() {
  return (
    <BrowserRouter>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center text-sm text-gray-500">
            Loading page...
          </div>
        }
      >
        <Routes>

          <Route
            path="/"
            element={<Navigate to="/login" replace />}
          />

          <Route
            path="/login"
            element={<Login />}
          />

          <Route
            path="/register"
            element={<Register />}
          />

          <Route
            path="/api-test"
            element={<ApiTest />}
          />

          <Route element={<DashboardLayout />}>

            <Route
              path="/dashboard"
              element={
                <RequirePermission permission="sales.read">
                  <Dashboard />
                </RequirePermission>
              }
            />

            <Route
              path="/sales"
              element={
                <RequirePermission permission="sales.read">
                  <Sales />
                </RequirePermission>
              }
            />

            <Route
              path="/products"
              element={
                <RequirePermission permission="products.read">
                  <Products />
                </RequirePermission>
              }
            />

            <Route
              path="/categories"
              element={
                <RequirePermission permission="categories.read">
                  <Categories />
                </RequirePermission>
              }
            />

            <Route
              path="/inventory"
              element={
                <RequirePermission permission="inventory.read">
                  <Inventory />
                </RequirePermission>
              }
            />

            <Route
              path="/customers"
              element={
                <RequirePermission permission="customers.read">
                  <Customers />
                </RequirePermission>
              }
            />

            <Route
              path="/employees"
              element={
                <RequirePermission permission="employees.read">
                  <Employees />
                </RequirePermission>
              }
            />

            <Route
              path="/departments"
              element={
                <RequirePermission permission="employees.read">
                  <Departments />
                </RequirePermission>
              }
            />

            <Route
              path="/payments"
              element={
                <RequirePermission permission="payments.read">
                  <Payments />
                </RequirePermission>
              }
            />

            <Route
              path="/delivery-orders"
              element={
                <RequirePermission permission="sales.read">
                  <DeliveryOrders />
                </RequirePermission>
              }
            />
            <Route
              path="/delivery-drivers"
              element={
                <RequirePermission permission="employees.read">
                  <DeliveryDrivers />
                </RequirePermission>
              }
            />
            <Route
              path="/reports"
              element={
                <RequirePermission permission="sales.read">
                  <Reports />
                </RequirePermission>
              }
            />
            <Route
              path="/users"
              element={
                <RequirePermission permission="users.manage">
                  <UsersPage />
                </RequirePermission>
              }
            />
            <Route path="/settings" element={<Settings />} />
            <Route path="/help" element={<HelpSupport />} />
            <Route
              path="/assistant"
              element={
                <RequirePermission permission="assistant.use">
                  <Assistant />
                </RequirePermission>
              }
            />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

function RequirePermission({ permission, children }) {
  const { user } = useAuth();

  if (!user?.permissions?.includes(permission)) {
    return (
      <div
        className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        role="alert"
      >
        You do not have permission to access this module.
      </div>
    );
  }

  return children;
}

export default App;