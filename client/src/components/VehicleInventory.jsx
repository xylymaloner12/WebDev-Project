import { useState } from "react";
import { createPortal } from "react-dom";
import api from "../services/api";

const LTO_OPTIONS = [
  "Registered - Complete OR/CR",
  "Pending Renewal",
  "Encumbered",
  "For Transfer"
];

const STATUS_OPTIONS = ["Available", "Reserved", "Sold"];
const TRANS_OPTIONS = ["Automatic", "Manual", "CVT"];
const FUEL_OPTIONS = ["Gasoline", "Diesel", "Hybrid", "Electric"];

const EMPTY_FORM = {
  make: "",
  model: "",
  year: new Date().getFullYear(),
  color: "",
  plate_number: "",
  chassis_number: "",
  engine_number: "",
  mileage: "",
  transmission: "Automatic",
  fuel_type: "Gasoline",
  lto_status: "Registered - Complete OR/CR",
  acquisition_cost: "",
  asking_price: "",
  status: "Available",
  notes: ""
};

export default function VehicleInventory({ vehicles, user, onRefresh }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [viewingVehicle, setViewingVehicle] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const isAdmin = user.role === "admin";

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setFeedback("");
  }

  function startEdit(v) {
    setEditingId(v.id);
    setForm({
      make: v.make,
      model: v.model,
      year: String(v.year),
      color: v.color,
      plate_number: v.plate_number,
      chassis_number: v.chassis_number,
      engine_number: v.engine_number,
      mileage: String(v.mileage),
      transmission: v.transmission,
      fuel_type: v.fuel_type,
      lto_status: v.lto_status,
      acquisition_cost: String(v.acquisition_cost || 0),
      asking_price: String(v.asking_price),
      status: v.status,
      notes: v.notes || ""
    });
    setShowForm(true);
    setFeedback("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      setSaving(true);
      setFeedback("");
      const payload = {
        ...form,
        year: Number(form.year),
        mileage: Number(form.mileage),
        acquisition_cost: Number(form.acquisition_cost || 0),
        asking_price: Number(form.asking_price)
      };

      if (editingId !== null) {
        await api.put(`/vehicles/${editingId}`, payload);
        setFeedback("Vehicle listing updated.");
      } else {
        await api.post("/vehicles", payload);
        setFeedback("New vehicle listing added.");
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to save vehicle.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(v) {
    if (!window.confirm(`Delete ${v.year} ${v.make} ${v.model} (${v.plate_number})?`)) return;
    try {
      await api.delete(`/vehicles/${v.id}`);
      setFeedback("Vehicle listing deleted.");
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to delete vehicle.");
    }
  }

  const filtered = vehicles.filter((v) => {
    const matchesStatus = statusFilter === "ALL" || v.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      `${v.year} ${v.make} ${v.model} ${v.plate_number} ${v.chassis_number} ${v.engine_number}`
        .toLowerCase()
        .includes(q);
    return matchesStatus && matchesSearch;
  });

  function badgeColor(status) {
    if (status === "Available") return "bg-emerald-100 text-emerald-800";
    if (status === "Reserved") return "bg-amber-100 text-amber-800";
    return "bg-slate-200 text-slate-700";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Vehicle Inventory</h2>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 sm:w-auto"
        >
          + Add Vehicle
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
          {feedback}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:gap-4 sm:p-6 md:grid-cols-3"
        >
          <div className="flex items-center justify-between md:col-span-3">
            <h3 className="text-lg font-semibold text-slate-900">
              {editingId !== null ? "Edit Vehicle Listing" : "Register New Vehicle"}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-sm text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>

          <input
            name="make"
            value={form.make}
            onChange={handleChange}
            placeholder="Make (e.g. Toyota)"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          />
          <input
            name="model"
            value={form.model}
            onChange={handleChange}
            placeholder="Model (e.g. Vios 1.3 XLE)"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          />
          <input
            name="year"
            type="number"
            min="1980"
            max="2030"
            value={form.year}
            onChange={handleChange}
            placeholder="Year"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          />

          <input
            name="color"
            value={form.color}
            onChange={handleChange}
            placeholder="Color"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          />
          <input
            name="plate_number"
            value={form.plate_number}
            onChange={handleChange}
            placeholder="Plate Number (e.g. NGA-4821)"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm uppercase"
          />
          <input
            name="mileage"
            type="number"
            min="0"
            value={form.mileage}
            onChange={handleChange}
            placeholder="Mileage (km)"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          />

          <input
            name="chassis_number"
            value={form.chassis_number}
            onChange={handleChange}
            placeholder="Chassis / VIN Number"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm uppercase"
          />
          <input
            name="engine_number"
            value={form.engine_number}
            onChange={handleChange}
            placeholder="Engine Number"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm uppercase"
          />
          <select
            name="transmission"
            value={form.transmission}
            onChange={handleChange}
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          >
            {TRANS_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            name="fuel_type"
            value={form.fuel_type}
            onChange={handleChange}
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          >
            {FUEL_OPTIONS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <select
            name="lto_status"
            value={form.lto_status}
            onChange={handleChange}
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          >
            {LTO_OPTIONS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select
            name="status"
            value={form.status}
            onChange={handleChange}
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <input
            name="acquisition_cost"
            type="number"
            min="0"
            step="0.01"
            value={form.acquisition_cost}
            onChange={handleChange}
            placeholder="Acquisition Cost (₱)"
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          />
          <input
            name="asking_price"
            type="number"
            min="1"
            step="0.01"
            value={form.asking_price}
            onChange={handleChange}
            placeholder="Asking Price (₱)"
            required
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          />
          <input
            name="notes"
            value={form.notes}
            onChange={handleChange}
            placeholder="Condition / Inspection notes"
            className="rounded-lg border border-slate-300 p-2.5 text-sm"
          />

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end md:col-span-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:w-auto"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
            >
              {saving ? "Saving..." : editingId !== null ? "Update Vehicle" : "Save Vehicle"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search make, model, plate, chassis, or engine no..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm sm:max-w-md"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:w-auto"
        >
          <option value="ALL">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Mobile card list */}
      <div className="space-y-3 md:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No vehicles match your filter.
          </div>
        ) : (
          filtered.map((v) => (
            <div
              key={v.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">
                    {v.year} {v.make} {v.model}
                  </div>
                  <div className="text-xs text-slate-500">
                    {v.color} • <span className="font-mono font-semibold text-slate-700">{v.plate_number}</span>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${badgeColor(v.status)}`}>
                  {v.status}
                </span>
              </div>

              <div className="mt-3 text-lg font-bold text-blue-700">
                ₱{Number(v.asking_price).toLocaleString("en-PH", { minimumFractionDigits: 2 })}
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                <div>
                  <span className="text-slate-400">Mileage:</span>{" "}
                  <span className="font-medium text-slate-800">{Number(v.mileage).toLocaleString()} km</span>
                </div>
                <div>
                  <span className="text-slate-400">Spec:</span>{" "}
                  <span className="font-medium text-slate-800">{v.transmission} • {v.fuel_type}</span>
                </div>
                <div className="col-span-2 truncate font-mono">
                  <span className="font-sans text-slate-400">VIN:</span> {v.chassis_number}
                </div>
                <div className="col-span-2">
                  <span className="inline-block rounded bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {v.lto_status}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setViewingVehicle(v)}
                  className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  View
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(v)}
                  className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-600"
                >
                  Edit
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(v)}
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
              <th className="p-3.5">Vehicle</th>
              <th className="p-3.5">Plate / Chassis / Engine</th>
              <th className="p-3.5">Specs &amp; Mileage</th>
              <th className="p-3.5">LTO Status</th>
              <th className="p-3.5">Asking Price</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">
                  No vehicles match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="p-3.5">
                    <div className="font-semibold text-slate-900">
                      {v.year} {v.make} {v.model}
                    </div>
                    <div className="text-xs text-slate-500">{v.color}</div>
                  </td>
                  <td className="p-3.5 font-mono text-xs text-slate-700">
                    <div className="font-semibold text-slate-900">{v.plate_number}</div>
                    <div>VIN: {v.chassis_number}</div>
                    <div>ENG: {v.engine_number}</div>
                  </td>
                  <td className="p-3.5 text-xs text-slate-700">
                    <div>{Number(v.mileage).toLocaleString()} km</div>
                    <div>
                      {v.transmission} • {v.fuel_type}
                    </div>
                  </td>
                  <td className="p-3.5">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                      {v.lto_status}
                    </span>
                  </td>
                  <td className="p-3.5 font-semibold text-slate-900">
                    ₱{Number(v.asking_price).toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="p-3.5">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badgeColor(v.status)}`}>
                      {v.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setViewingVehicle(v)}
                        className="rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(v)}
                        className="rounded-md bg-amber-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-600"
                      >
                        Edit
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDelete(v)}
                          className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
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

      {viewingVehicle &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-end justify-center overflow-y-auto bg-black/60 p-2 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-4">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900 sm:text-xl">
                  {viewingVehicle.year} {viewingVehicle.make} {viewingVehicle.model}
                </h3>
                <p className="mt-0.5 text-sm text-slate-500">
                  {viewingVehicle.color} • Plate {viewingVehicle.plate_number}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${badgeColor(
                  viewingVehicle.status
                )}`}
              >
                {viewingVehicle.status}
              </span>
            </div>

            <div className="mt-4 grid gap-3 text-sm sm:mt-5 sm:grid-cols-2 sm:gap-4">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="text-xs font-semibold uppercase text-slate-400">
                  Chassis / VIN Number
                </div>
                <div className="mt-1 break-all font-mono font-semibold text-slate-900">
                  {viewingVehicle.chassis_number}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="text-xs font-semibold uppercase text-slate-400">
                  Engine Number
                </div>
                <div className="mt-1 break-all font-mono font-semibold text-slate-900">
                  {viewingVehicle.engine_number}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="text-xs font-semibold uppercase text-slate-400">
                  Mileage &amp; Drivetrain
                </div>
                <div className="mt-1 font-medium text-slate-900">
                  {Number(viewingVehicle.mileage).toLocaleString()} km •{" "}
                  {viewingVehicle.transmission} • {viewingVehicle.fuel_type}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="text-xs font-semibold uppercase text-slate-400">
                  LTO Registration Status
                </div>
                <div className="mt-1 font-medium text-slate-900">
                  {viewingVehicle.lto_status}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="text-xs font-semibold uppercase text-slate-400">
                  Asking Price
                </div>
                <div className="mt-1 text-lg font-bold text-blue-700">
                  ₱
                  {Number(viewingVehicle.asking_price).toLocaleString("en-PH", {
                    minimumFractionDigits: 2
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5">
                <div className="text-xs font-semibold uppercase text-slate-400">
                  Acquisition Cost
                </div>
                <div className="mt-1 text-lg font-semibold text-slate-700">
                  ₱
                  {Number(viewingVehicle.acquisition_cost || 0).toLocaleString("en-PH", {
                    minimumFractionDigits: 2
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
                <div className="text-xs font-semibold uppercase text-slate-400">
                  Condition / Inspection Notes
                </div>
                <div className="mt-1 text-slate-700">
                  {viewingVehicle.notes || "No additional notes recorded."}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => {
                  const v = viewingVehicle;
                  setViewingVehicle(null);
                  startEdit(v);
                }}
                className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"
              >
                Edit Car
              </button>
              <button
                type="button"
                onClick={() => setViewingVehicle(null)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
