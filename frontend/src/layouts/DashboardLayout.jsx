import { useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { useAuth } from "../context/AuthContext";

function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    user,
    isLoading,
    verificationError,
    retryAuthentication,
  } = useAuth();

  if (isLoading) {
    return (
      <main
        className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400"
        role="status"
        aria-live="polite"
      >
        Verifying your session...
      </main>
    );
  }

  if (!user) {
    if (verificationError) {
      return (
        <main
          className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center dark:bg-slate-950"
          role="alert"
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            We could not verify your session. Check your connection and try
            again.
          </p>
          <button
            type="button"
            onClick={retryAuthentication}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Retry
          </button>
        </main>
      );
    }

    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar
        user={user}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      <div className="min-h-screen transition-all duration-300 lg:pl-[260px]">
        {verificationError && (
          <div
            className="flex items-center justify-center gap-3 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"
            role="alert"
          >
            <span>Could not refresh your session details.</span>
            <button
              type="button"
              onClick={retryAuthentication}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}
        <Navbar setMobileOpen={setMobileOpen} />

        <main className="p-4 sm:p-6 lg:p-8 dark:bg-slate-950">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;
