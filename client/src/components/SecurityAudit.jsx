import { useEffect, useState } from "react";
import api from "../services/api";

export default function SecurityAudit() {
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [feedback, setFeedback] = useState("");

  async function loadSecurityData() {
    try {
      const [usersRes, logsRes] = await Promise.all([
        api.get("/auth/users"),
        api.get("/auth/audit-logs")
      ]);
      setUsers(usersRes.data);
      setLogs(logsRes.data);
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to load security data.");
    }
  }

  useEffect(() => {
    loadSecurityData();
  }, []);

  async function handleToggleUser(u) {
    try {
      setFeedback("");
      await api.patch(`/auth/users/${u.id}/toggle`);
      setFeedback(
        u.is_active
          ? `Deactivated ${u.email}.`
          : `Approved and activated ${u.email}!`
      );
      await loadSecurityData();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to update account.");
    }
  }

  async function handleRemoveUser(u) {
    if (!window.confirm(`Reject and remove ${u.full_name} (${u.email})?`)) return;
    try {
      setFeedback("");
      await api.delete(`/auth/users/${u.id}`);
      setFeedback(`Removed ${u.email}.`);
      await loadSecurityData();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to remove account.");
    }
  }

  const pendingUsers = users.filter((u) => !u.is_active);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Security &amp; Audit Center</h2>
      </div>

      {feedback && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
          {feedback}
        </div>
      )}

      {pendingUsers.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 shadow-sm">
          <h3 className="text-base font-bold text-amber-900">
            Pending Staff Account Approvals ({pendingUsers.length})
          </h3>
          <p className="mt-0.5 text-xs text-amber-800">
            These staff members registered on the login page and are waiting for Admin approval.
          </p>
          <div className="mt-3 divide-y divide-amber-200">
            {pendingUsers.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div>
                  <span className="font-semibold text-slate-900">{u.full_name}</span>{" "}
                  <span className="text-xs text-slate-600">({u.email})</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleUser(u)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveUser(u)}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3 font-semibold text-slate-800">
          Dealership Staff Accounts
        </div>

        {/* Mobile card list */}
        <div className="divide-y divide-slate-100 md:hidden">
          {users.map((u) => (
            <div key={u.id} className="space-y-2.5 p-4 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{u.full_name}</div>
                  <div className="break-all text-xs text-slate-600">{u.email}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                      u.role === "admin"
                        ? "bg-purple-100 text-purple-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {u.role}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      u.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {u.is_active ? "Active" : "Pending / Inactive"}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleUser(u)}
                  className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold ${
                    u.is_active
                      ? "border border-slate-300 text-slate-700 hover:bg-slate-100"
                      : "bg-emerald-600 text-white hover:bg-emerald-700"
                  }`}
                >
                  {u.is_active ? "Deactivate" : "Approve"}
                </button>
                {!u.is_active && (
                  <button
                    type="button"
                    onClick={() => handleRemoveUser(u)}
                    className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">Name</th>
              <th className="p-3.5">Email</th>
              <th className="p-3.5">Role</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="p-3.5 font-medium text-slate-900">{u.full_name}</td>
                <td className="p-3.5 text-slate-600">{u.email}</td>
                <td className="p-3.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                      u.role === "admin"
                        ? "bg-purple-100 text-purple-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {u.role}
                  </span>
                </td>
                <td className="p-3.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      u.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {u.is_active ? "Active" : "Pending / Inactive"}
                  </span>
                </td>
                <td className="p-3.5 text-right">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleUser(u)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        u.is_active
                          ? "border border-slate-300 text-slate-700 hover:bg-slate-100"
                          : "bg-emerald-600 text-white hover:bg-emerald-700"
                      }`}
                    >
                      {u.is_active ? "Deactivate" : "Approve"}
                    </button>
                    {!u.is_active && (
                      <button
                        type="button"
                        onClick={() => handleRemoveUser(u)}
                        className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <span className="text-sm font-semibold text-slate-800 sm:text-base">
            Security Audit Trail (Latest 100)
          </span>
          <button
            type="button"
            onClick={loadSecurityData}
            className="shrink-0 text-xs font-medium text-blue-600 hover:underline"
          >
            Refresh Logs
          </button>
        </div>

        {/* Mobile card list */}
        <div className="divide-y divide-slate-100 md:hidden">
          {logs.map((log) => (
            <div key={log.id} className="space-y-1.5 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded px-2 py-0.5 font-mono font-semibold ${
                    log.action.includes("FAILED") || log.action.includes("BLOCKED")
                      ? "bg-red-100 text-red-700"
                      : log.action.includes("DELETED") || log.action.includes("REMOVED")
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {log.action}
                </span>
                <span className="text-[11px] text-slate-400">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
              <div className="break-all text-slate-700">
                <span className="font-medium text-slate-900">{log.user_email}</span>{" "}
                <span className="text-slate-400">({log.user_role})</span>
              </div>
              <div className="font-mono text-[11px] text-slate-500">{log.target_resource}</div>
              {log.details && <div className="text-slate-700">{log.details}</div>}
            </div>
          ))}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
            <tr>
              <th className="p-3">Timestamp</th>
              <th className="p-3">User</th>
              <th className="p-3">Action</th>
              <th className="p-3">Resource</th>
              <th className="p-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap p-3 text-slate-500">
                  {new Date(log.created_at).toLocaleString()}
                </td>
                <td className="p-3">
                  <span className="font-medium text-slate-800">{log.user_email}</span>{" "}
                  <span className="text-slate-400">({log.user_role})</span>
                </td>
                <td className="p-3">
                  <span
                    className={`rounded px-2 py-0.5 font-mono font-semibold ${
                      log.action.includes("FAILED") || log.action.includes("BLOCKED")
                        ? "bg-red-100 text-red-700"
                        : log.action.includes("DELETED") || log.action.includes("REMOVED")
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {log.action}
                  </span>
                </td>
                <td className="p-3 font-mono text-slate-600">{log.target_resource}</td>
                <td className="p-3 text-slate-700">{log.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}
