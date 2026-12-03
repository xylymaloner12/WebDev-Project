import { useState } from "react";
import api from "../services/api";

export default function LoginView({ onLoginSuccess }) {
  const [mode, setMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("staff");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      setLoading(true);
      setError("");
      setSuccessMsg("");

      if (mode === "register") {
        const res = await api.post("/auth/register", {
          full_name: fullName,
          email,
          password,
          role
        });
        setSuccessMsg(res.data.message);
        setFullName("");
        setPassword("");
        setRole("staff");
        setMode("login");
        return;
      }

      const res = await api.post("/auth/login", { email, password });
      localStorage.setItem("autovault_token", res.data.token);
      localStorage.setItem("autovault_user", JSON.stringify(res.data.user));
      onLoginSuccess(res.data.user);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to connect. Please check that the AutoVault server is running."
      );
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(role) {
    setMode("login");
    if (role === "admin") {
      setEmail("admin@autovault.ph");
      setPassword("Admin@123");
    } else {
      setEmail("staff@autovault.ph");
      setPassword("Staff@123");
    }
    setError("");
    setSuccessMsg("");
  }

  return (
    <div
      className="relative flex min-h-screen items-center justify-center bg-slate-950 bg-cover bg-center p-3 sm:p-6"
      style={{ backgroundImage: "url('/AV%20BG.jpg')" }}
    >
      <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]" />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/20 bg-white/95 p-5 shadow-2xl backdrop-blur-md sm:rounded-3xl sm:p-8">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 h-16 w-16 overflow-hidden rounded-2xl bg-white shadow-lg">
            <img
              src="/AV.jpg"
              alt="AutoVault AV Logo"
              className="h-full w-full scale-[1.8] object-cover"
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">AutoVault</h1>
          <p className="mt-1 text-sm text-slate-600">
            Pre-Owned Vehicle Dealership &amp; Financing System
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "login"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
              setSuccessMsg("");
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "register"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Account Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="staff">Sales Staff</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@autovault.ph"
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Password {mode === "register" && <span className="text-xs text-slate-400">(min. 8 characters)</span>}
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={mode === "register" ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-4 pr-16 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-blue-600 hover:text-blue-800"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
              {successMsg}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
          >
            {loading
              ? mode === "register"
                ? "Submitting Request..."
                : "Signing in..."
              : mode === "register"
              ? "Request Account"
              : "Sign In"}
          </button>
        </form>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Quick Demo Login
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo("admin")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Admin Account
            </button>
            <button
              type="button"
              onClick={() => fillDemo("staff")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Sales Staff
            </button>
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
            New staff accounts require Admin approval in Security before signing in.
          </p>
        </div>
      </div>
    </div>
  );
}
