import { useCallback, useEffect, useState } from "react";
import api from "./services/api";
import LoginView from "./components/LoginView";
import VehicleInventory from "./components/VehicleInventory";
import TestDrivePipeline from "./components/TestDrivePipeline";
import FinancingQuotations from "./components/FinancingQuotations";
import SecurityAudit from "./components/SecurityAudit";

function loadStoredUser() {
  try {
    const raw = localStorage.getItem("autovault_user");
    const token = localStorage.getItem("autovault_token");
    if (!raw || !token) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(loadStoredUser);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [vehicles, setVehicles] = useState([]);
  const [testDrives, setTestDrives] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadAllData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      setError("");
      const [vRes, tdRes, qRes] = await Promise.all([
        api.get("/vehicles"),
        api.get("/test-drives"),
        api.get("/quotations")
      ]);
      setVehicles(vRes.data);
      setTestDrives(tdRes.data);
      setQuotations(qRes.data);
    } catch (err) {
      if (err.response?.status !== 401) {
        setError(
          err.response?.data?.message ||
            "Unable to load dealership data. Please check the server."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  useEffect(() => {
    function handleUnauthorized() {
      setUser(null);
      setActiveTab("dashboard");
    }
    window.addEventListener("autovault:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("autovault:unauthorized", handleUnauthorized);
  }, []);

  function handleLogout() {
    localStorage.removeItem("autovault_token");
    localStorage.removeItem("autovault_user");
    setUser(null);
    setActiveTab("dashboard");
  }

  if (!user) {
    return <LoginView onLoginSuccess={(loggedInUser) => setUser(loggedInUser)} />;
  }

  const availableCount = vehicles.filter((v) => v.status === "Available").length;
  const reservedCount = vehicles.filter((v) => v.status === "Reserved").length;
  const soldCount = vehicles.filter((v) => v.status === "Sold").length;
  const pendingOrCr = quotations.filter((q) => q.or_cr_status !== "Released to Buyer").length;

  const navItems = [
    { id: "dashboard", label: "Home" },
    { id: "inventory", label: "Cars" },
    { id: "test-drives", label: "Test Drives" },
    { id: "quotations", label: "Financing & OR/CR" },
    ...(user.role === "admin" ? [{ id: "security", label: "Security" }] : [])
  ];

  return (
    <div
      className="relative min-h-screen bg-slate-950 bg-cover bg-fixed bg-center"
      style={{ backgroundImage: "url('/AV%20BG.jpg')" }}
    >

      <div className="min-h-screen bg-slate-950/45 backdrop-blur-[2px]">

        <header className="sticky top-0 z-30 border-b border-white/15 bg-slate-900/85 text-white backdrop-blur-md print:hidden">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">

            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className="flex items-center gap-3 text-left"
            >
              <img
                src="/AV.jpg"
                alt="AV Logo"
                className="h-10 w-10 rounded-xl object-cover shadow"
              />
              <div>
                <div className="text-lg font-bold leading-tight text-white">AutoVault</div>
                <div className="text-xs text-slate-300">Showroom &amp; Financing</div>
              </div>
            </button>

            <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-white/10 p-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                    activeTab === item.id
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <div className="text-sm font-semibold text-white">{user.full_name}</div>
                <div className="text-[11px] uppercase tracking-wider text-blue-300">
                  {user.role}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-500/80"
              >
                Sign Out
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <div className="rounded-3xl border border-white/30 bg-slate-50/95 p-6 shadow-2xl backdrop-blur-md sm:p-8">
            {error && (
              <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            {loading && vehicles.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Loading AutoVault workspace...
              </div>
            ) : activeTab === "dashboard" ? (
              <div className="space-y-8">

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-slate-900 to-blue-950 p-6 text-white shadow-md">
                  <div className="flex items-center gap-4">
                    <img
                      src="/AV.jpg"
                      alt="AV Logo"
                      className="h-14 w-14 rounded-2xl border border-white/20 shadow"
                    />
                    <div>
                      <h1 className="text-2xl font-bold">
                        Welcome, {user.full_name}
                      </h1>
                      <p className="mt-0.5 text-sm text-blue-200">
                        Manage vehicles, test-drive leads, financing quotes, and OR/CR transfers in one place.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("inventory")}
                    className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500"
                  >
                    View All Cars →
                  </button>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Available Cars
                    </div>
                    <div className="mt-2 text-3xl font-bold text-emerald-600">
                      {availableCount}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {reservedCount} Reserved • {soldCount} Sold
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Test Drives
                    </div>
                    <div className="mt-2 text-3xl font-bold text-blue-600">
                      {testDrives.length}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Scheduled &amp; active buyer leads
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Quotations
                    </div>
                    <div className="mt-2 text-3xl font-bold text-slate-900">
                      {quotations.length}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Cash &amp; installment computations
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Pending OR/CR
                    </div>
                    <div className="mt-2 text-3xl font-bold text-amber-600">
                      {pendingOrCr}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      LTO transfers in progress
                    </div>
                  </div>
                </div>

                <div>
                  <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Quick Navigation
                  </h2>
                  <div className="grid gap-4 md:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab("inventory")}
                      className="rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-blue-500 hover:shadow-md"
                    >
                      <div className="text-base font-bold text-slate-900">
                        1. Manage Car Inventory
                      </div>
                      <p className="mt-1.5 text-sm text-slate-600">
                        Add, edit, or search cars with chassis/engine numbers, mileage, and LTO status.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("test-drives")}
                      className="rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-blue-500 hover:shadow-md"
                    >
                      <div className="text-base font-bold text-slate-900">
                        2. Book Test Drives &amp; Leads
                      </div>
                      <p className="mt-1.5 text-sm text-slate-600">
                        Schedule appointments and track buyers from Inquiry to Test-Driven, Reserved, and Sold.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("quotations")}
                      className="rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-blue-500 hover:shadow-md"
                    >
                      <div className="text-base font-bold text-slate-900">
                        3. Financing &amp; OR/CR Tracker
                      </div>
                      <p className="mt-1.5 text-sm text-slate-600">
                        Compute Cash or Installment payments, print quotes, and track LTO OR/CR release.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Recent Test Drives &amp; Leads
                      </h2>
                      <p className="text-xs text-slate-500">
                        Automatically updates whenever a new test drive is scheduled.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("test-drives")}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Manage All →
                    </button>
                  </div>

                  {testDrives.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No test drives scheduled yet. Click &ldquo;2. Book Test Drives &amp; Leads&rdquo; to add one.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {testDrives.slice(0, 5).map((td) => (
                        <div
                          key={td.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">
                              {td.customer_name}
                            </span>{" "}
                            <span className="text-xs text-slate-500">
                              ({td.customer_phone})
                            </span>
                            <div className="text-xs text-slate-600">
                              {td.year} {td.make} {td.model} • {td.plate_number}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right text-xs text-slate-500">
                              <div>{String(td.scheduled_date).slice(0, 10)}</div>
                              <div>{td.scheduled_time}</div>
                            </div>
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                td.lead_status === "Sold"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : td.lead_status === "Reserved"
                                  ? "bg-amber-100 text-amber-800"
                                  : td.lead_status === "Test-Driven"
                                  ? "bg-indigo-100 text-indigo-800"
                                  : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              {td.lead_status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Sold Vehicles
                      </h2>
                      <p className="text-xs text-slate-500">
                        Automatically updates whenever a buyer completes a purchase.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("quotations")}
                      className="text-xs font-semibold text-blue-600 hover:underline"
                    >
                      View Financing &amp; Sales →
                    </button>
                  </div>

                  {vehicles.filter((v) => v.status === "Sold").length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No vehicles sold yet. Mark a purchase in &ldquo;Financing &amp; OR/CR&rdquo; to display it here.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {vehicles
                        .filter((v) => v.status === "Sold")
                        .map((v) => {
                          const saleQuote = quotations.find((q) => q.vehicle_id === v.id);
                          return (
                            <div
                              key={v.id}
                              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                            >
                              <div>
                                <div className="font-semibold text-slate-900">
                                  {v.year} {v.make} {v.model}{" "}
                                  <span className="text-xs font-normal text-slate-500">
                                    • {v.plate_number}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-600">
                                  {saleQuote
                                    ? `Buyer: ${saleQuote.customer_name} • Paid via ${
                                        saleQuote.payment_method || "Cash"
                                      }`
                                    : `Asking Price: ₱${Number(v.asking_price).toLocaleString("en-PH", {
                                        minimumFractionDigits: 2
                                      })}`}
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                {saleQuote && (
                                  <span className="text-xs font-semibold text-slate-700">
                                    ₱
                                    {Number(saleQuote.total_payable).toLocaleString("en-PH", {
                                      minimumFractionDigits: 2
                                    })}
                                  </span>
                                )}
                                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                                  SOLD
                                </span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            ) : activeTab === "inventory" ? (
              <VehicleInventory vehicles={vehicles} user={user} onRefresh={loadAllData} />
            ) : activeTab === "test-drives" ? (
              <TestDrivePipeline
                testDrives={testDrives}
                vehicles={vehicles}
                user={user}
                onRefresh={loadAllData}
              />
            ) : activeTab === "quotations" ? (
              <FinancingQuotations
                quotations={quotations}
                vehicles={vehicles}
                user={user}
                onRefresh={loadAllData}
              />
            ) : activeTab === "security" && user.role === "admin" ? (
              <SecurityAudit />
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}
