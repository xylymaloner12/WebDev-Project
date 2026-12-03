import { useState } from "react";
import api from "../services/api";

const LEAD_STAGES = ["Inquiry", "Test-Driven", "Reserved", "Sold"];

export default function TestDrivePipeline({ testDrives, vehicles, user, onRefresh }) {
  const [form, setForm] = useState({
    vehicle_id: "",
    customer_name: "",
    customer_phone: "",
    scheduled_date: new Date().toISOString().slice(0, 10),
    scheduled_time: "10:00 AM",
    notes: ""
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [stageFilter, setStageFilter] = useState("ALL");

  const isAdmin = user.role === "admin";

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      setSaving(true);
      setFeedback("");
      await api.post("/test-drives", {
        ...form,
        vehicle_id: Number(form.vehicle_id),
        lead_status: "Test-Driven"
      });
      setForm({
        vehicle_id: "",
        customer_name: "",
        customer_phone: "",
        scheduled_date: new Date().toISOString().slice(0, 10),
        scheduled_time: "10:00 AM",
        notes: ""
      });
      setFeedback("Test-drive appointment added and marked as Test-Driven.");
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to schedule appointment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStageChange(id, newStatus) {
    try {
      setFeedback("");
      await api.patch(`/test-drives/${id}/status`, { lead_status: newStatus });
      setFeedback(`Lead moved to "${newStatus}".`);
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to update lead stage.");
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("Delete this test-drive appointment?")) return;
    try {
      await api.delete(`/test-drives/${id}`);
      setFeedback("Appointment deleted.");
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to delete appointment.");
    }
  }

  const stageCounts = LEAD_STAGES.reduce((acc, stage) => {
    acc[stage] = testDrives.filter((t) => t.lead_status === stage).length;
    return acc;
  }, {});

  const filtered =
    stageFilter === "ALL"
      ? testDrives
      : testDrives.filter((t) => t.lead_status === stageFilter);

  function stageBadge(stage) {
    if (stage === "Inquiry") return "bg-sky-100 text-sky-800";
    if (stage === "Test-Driven") return "bg-indigo-100 text-indigo-800";
    if (stage === "Reserved") return "bg-amber-100 text-amber-800";
    return "bg-emerald-100 text-emerald-800";
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Test Drives &amp; Lead Progression</h2>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {LEAD_STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            onClick={() => setStageFilter(stageFilter === stage ? "ALL" : stage)}
            className={`rounded-xl border p-3.5 text-left transition sm:p-4 ${
              stageFilter === stage
                ? "border-blue-500 bg-blue-50"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">
              {stage}
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">{stageCounts[stage] || 0}</div>
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
          {feedback}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:gap-4 sm:p-6 md:grid-cols-3"
      >
        <h3 className="text-lg font-semibold text-slate-900 md:col-span-3">
          Schedule Test Drive
        </h3>

        <select
          name="vehicle_id"
          value={form.vehicle_id}
          onChange={handleChange}
          required
          className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm"
        >
          <option value="">Select Car...</option>
          {vehicles
            .filter((v) => v.status !== "Sold")
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.year} {v.make} {v.model} ({v.plate_number}) — {v.status}
              </option>
            ))}
        </select>

        <input
          name="customer_name"
          value={form.customer_name}
          onChange={handleChange}
          placeholder="Customer Full Name"
          required
          className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm"
        />

        <input
          name="customer_phone"
          value={form.customer_phone}
          onChange={handleChange}
          placeholder="Mobile Number (e.g. 0917-xxx-xxxx)"
          required
          className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm"
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            name="scheduled_date"
            type="date"
            value={form.scheduled_date}
            onChange={handleChange}
            required
            className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm"
          />
          <input
            name="scheduled_time"
            value={form.scheduled_time}
            onChange={handleChange}
            placeholder="10:00 AM"
            required
            className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm"
          />
        </div>

        <input
          name="notes"
          value={form.notes}
          onChange={handleChange}
          placeholder="Notes (optional)"
          className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm md:col-span-2"
        />

        <div className="flex justify-end md:col-span-3">
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
          >
            {saving ? "Saving..." : "Add Test Drive"}
          </button>
        </div>
      </form>

      {/* Mobile card list */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No test-drive appointments recorded yet.
          </div>
        ) : (
          filtered.map((td) => (
            <div
              key={td.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{td.customer_name}</div>
                  <div className="text-xs text-slate-500">{td.customer_phone}</div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${stageBadge(td.lead_status)}`}>
                  {td.lead_status}
                </span>
              </div>

              <div className="mt-2.5 rounded-lg bg-slate-50 p-2.5 text-xs">
                <div className="font-medium text-slate-900">
                  {td.year} {td.make} {td.model}{" "}
                  <span className="font-mono text-slate-500">• {td.plate_number}</span>
                </div>
                <div className="mt-1 text-slate-600">
                  {String(td.scheduled_date).slice(0, 10)} at{" "}
                  <span className="font-medium text-slate-800">{td.scheduled_time}</span>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <select
                  value={td.lead_status}
                  onChange={(e) => handleStageChange(td.id, e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
                >
                  {LEAD_STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(td.id)}
                    className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">Customer</th>
              <th className="p-3.5">Vehicle</th>
              <th className="p-3.5">Schedule</th>
              <th className="p-3.5">Lead Stage</th>
              <th className="p-3.5 text-right">Update Progression</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">
                  No test-drive appointments recorded yet.
                </td>
              </tr>
            ) : (
              filtered.map((td) => (
                <tr key={td.id} className="hover:bg-slate-50">
                  <td className="p-3.5">
                    <div className="font-semibold text-slate-900">{td.customer_name}</div>
                    <div className="text-xs text-slate-500">{td.customer_phone}</div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-medium text-slate-900">
                      {td.year} {td.make} {td.model}
                    </div>
                    <div className="text-xs text-slate-500">{td.plate_number}</div>
                  </td>
                  <td className="p-3.5 text-xs text-slate-700">
                    <div>{String(td.scheduled_date).slice(0, 10)}</div>
                    <div className="font-medium">{td.scheduled_time}</div>
                  </td>
                  <td className="p-3.5">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${stageBadge(td.lead_status)}`}>
                      {td.lead_status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <select
                        value={td.lead_status}
                        onChange={(e) => handleStageChange(td.id, e.target.value)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
                      >
                        {LEAD_STAGES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDelete(td.id)}
                          className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
