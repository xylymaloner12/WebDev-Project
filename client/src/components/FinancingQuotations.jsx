import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import api from "../services/api";

const OR_CR_STAGES = [
  "Pending Documents",
  "Deed of Sale Notarized",
  "LTO Clearance / HPG",
  "Submitted to LTO",
  "Released to Buyer"
];

const PAYMENT_METHODS = [
  "Cash",
  "GCash",
  "Credit / Debit Card",
  "Bank Transfer",
  "Check / Manager's Check",
  "Bank Financing"
];

function peso(n) {
  return `₱${Number(n || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export default function FinancingQuotations({ quotations, vehicles, user, onRefresh }) {
  const [form, setForm] = useState({
    vehicle_id: "",
    customer_name: "",
    customer_phone: "",
    payment_type: "Installment",
    payment_method: "Cash",
    discount_amount: "0",
    downpayment_amount: "100000",
    lto_transfer_fee: "12000",
    insurance_fee: "18000",
    chattel_fee: "15000",
    term_months: "36",
    interest_rate_annual: "10.5",
    or_cr_status: "Pending Documents",
    or_number: "",
    cr_number: "",
    transfer_notes: "",
    mark_as_sold: false
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [selectedQuote, setSelectedQuote] = useState(null);

  useEffect(() => {
    if (selectedQuote) {
      document.body.classList.add("printing-quote");
    } else {
      document.body.classList.remove("printing-quote");
    }
    return () => document.body.classList.remove("printing-quote");
  }, [selectedQuote]);

  const isAdmin = user.role === "admin";
  const selectedVehicle = vehicles.find((v) => String(v.id) === String(form.vehicle_id));

  const preview = useMemo(() => {
    const vehiclePrice = Number(selectedVehicle?.asking_price || 0);
    const discount = Math.max(0, Number(form.discount_amount || 0));
    const netPrice = Math.max(0, vehiclePrice - discount);
    const ltoFee = Math.max(0, Number(form.lto_transfer_fee || 0));
    const insuranceFee = Math.max(0, Number(form.insurance_fee || 0));
    const chattelFee =
      form.payment_type === "Installment" ? Math.max(0, Number(form.chattel_fee || 0)) : 0;

    if (form.payment_type === "Cash") {
      const totalPayable = netPrice + ltoFee + insuranceFee;
      return {
        vehiclePrice,
        discount,
        netPrice,
        downpaymentAmount: totalPayable,
        financedAmount: 0,
        monthlyAmortization: 0,
        totalInterest: 0,
        totalPayable,
        cashOutlay: totalPayable
      };
    }

    const downpaymentAmount = Math.min(
      netPrice,
      Math.max(0, Number(form.downpayment_amount || 0))
    );
    const financedAmount = Math.max(0, netPrice - downpaymentAmount);
    const term = Number(form.term_months || 36);
    const rate = Math.max(0, Number(form.interest_rate_annual || 10.5));
    const totalInterest = financedAmount * (rate / 100) * (term / 12);
    const totalLoan = financedAmount + totalInterest;
    const monthlyAmortization = term > 0 ? totalLoan / term : 0;
    const cashOutlay = downpaymentAmount + ltoFee + insuranceFee + chattelFee;
    const totalPayable = cashOutlay + totalLoan;

    return {
      vehiclePrice,
      discount,
      netPrice,
      downpaymentAmount,
      financedAmount,
      monthlyAmortization,
      totalInterest,
      totalPayable,
      cashOutlay
    };
  }, [form, selectedVehicle]);

  function handleChange(e) {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedVehicle) return;
    try {
      setSaving(true);
      setFeedback("");
      await api.post("/quotations", {
        ...form,
        vehicle_id: Number(form.vehicle_id),
        vehicle_price: Number(selectedVehicle.asking_price)
      });
      setFeedback(
        form.mark_as_sold
          ? "Purchase completed! Vehicle is now marked as Sold."
          : "Financing quotation saved with OR/CR tracking record."
      );
      setForm((prev) => ({
        ...prev,
        customer_name: "",
        customer_phone: "",
        or_number: "",
        cr_number: "",
        transfer_notes: "",
        mark_as_sold: false
      }));
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to generate quotation.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateOrCr(q, newStatus) {
    try {
      setFeedback("");
      await api.patch(`/quotations/${q.id}/or-cr`, {
        or_cr_status: newStatus,
        or_number: q.or_number || "",
        cr_number: q.cr_number || "",
        transfer_notes: q.transfer_notes || ""
      });
      setFeedback(`Updated OR/CR status for ${q.quotation_code} to "${newStatus}".`);
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to update OR/CR status.");
    }
  }

  async function handleEditOrCrNumber(q) {
    const current = q.or_number || q.cr_number || "";
    const nextNum = window.prompt(
      `Enter OR / CR Number for ${q.quotation_code}:`,
      current
    );
    if (nextNum === null) return;
    try {
      setFeedback("");
      await api.patch(`/quotations/${q.id}/or-cr`, {
        or_cr_status: q.or_cr_status,
        or_number: nextNum.trim(),
        cr_number: "",
        transfer_notes: q.transfer_notes || ""
      });
      setFeedback(`Updated OR/CR number for ${q.quotation_code}.`);
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to update OR/CR number.");
    }
  }

  async function handleMarkSold(q) {
    if (!window.confirm(`Mark ${q.year} ${q.make} ${q.model} as SOLD to ${q.customer_name}?`)) {
      return;
    }
    try {
      setFeedback("");
      await api.patch(`/quotations/${q.id}/mark-sold`);
      setFeedback(`${q.year} ${q.make} ${q.model} is now marked as SOLD!`);
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to mark vehicle as sold.");
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("Delete this quotation record?")) return;
    try {
      await api.delete(`/quotations/${id}`);
      setFeedback("Quotation deleted.");
      await onRefresh();
    } catch (err) {
      setFeedback(err.response?.data?.message || "Failed to delete quotation.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
          Financing Quotations &amp; OR/CR Transfer Tracking
        </h2>
      </div>

      {feedback && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">

        <form
          onSubmit={handleSubmit}
          className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 sm:gap-4 sm:p-6 lg:col-span-2"
        >
          <h3 className="text-lg font-semibold text-slate-900 sm:col-span-2">
            Create Itemized Quotation
          </h3>

          <select
            name="vehicle_id"
            value={form.vehicle_id}
            onChange={handleChange}
            required
            className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm sm:col-span-2"
          >
            <option value="">Select Vehicle...</option>
            {vehicles
              .filter((v) => v.status !== "Sold")
              .map((v) => (
                <option key={v.id} value={v.id}>
                  {v.year} {v.make} {v.model} ({v.plate_number}) — {peso(v.asking_price)}
                </option>
              ))}
          </select>

          <input
            name="customer_name"
            value={form.customer_name}
            onChange={handleChange}
            placeholder="Buyer Full Name"
            required
            className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm"
          />
          <input
            name="customer_phone"
            value={form.customer_phone}
            onChange={handleChange}
            placeholder="Buyer Phone"
            className="w-full min-w-0 rounded-lg border border-slate-300 p-2.5 text-sm"
          />

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Payment Mode</label>
            <select
              name="payment_type"
              value={form.payment_type}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            >
              <option value="Installment">Installment / Bank Financing</option>
              <option value="Cash">Full Cash</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Payment Method</label>
            <select
              name="payment_method"
              value={form.payment_method}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Discount (₱)</label>
            <input
              name="discount_amount"
              type="number"
              min="0"
              value={form.discount_amount}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">LTO Transfer Fee (₱)</label>
            <input
              name="lto_transfer_fee"
              type="number"
              min="0"
              value={form.lto_transfer_fee}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Insurance Fee (₱)</label>
            <input
              name="insurance_fee"
              type="number"
              min="0"
              value={form.insurance_fee}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
          </div>

          {form.payment_type === "Installment" && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Downpayment (₱)</label>
                <input
                  name="downpayment_amount"
                  type="number"
                  min="0"
                  value={form.downpayment_amount}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Term (Months)</label>
                <select
                  name="term_months"
                  value={form.term_months}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                >
                  <option value="12">12 Months (1 yr)</option>
                  <option value="24">24 Months (2 yrs)</option>
                  <option value="36">36 Months (3 yrs)</option>
                  <option value="48">48 Months (4 yrs)</option>
                  <option value="60">60 Months (5 yrs)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Interest Rate (% / yr)
                </label>
                <input
                  name="interest_rate_annual"
                  type="number"
                  min="0"
                  step="0.1"
                  value={form.interest_rate_annual}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Chattel Mortgage Fee (₱)
                </label>
                <input
                  name="chattel_fee"
                  type="number"
                  min="0"
                  value={form.chattel_fee}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">OR/CR Transfer Status</label>
            <select
              name="or_cr_status"
              value={form.or_cr_status}
              onChange={handleChange}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            >
              {OR_CR_STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">OR / CR Number</label>
            <input
              name="or_number"
              value={form.or_number}
              onChange={handleChange}
              placeholder="Optional (e.g. OR-12345 / CR-67890)"
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
          </div>

          <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                name="mark_as_sold"
                checked={form.mark_as_sold}
                onChange={handleChange}
                className="h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600"
              />
              <span>Buyer is purchasing now (automatically mark car as Sold)</span>
            </label>
            <button
              type="submit"
              disabled={saving || !selectedVehicle}
              className="w-full rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
            >
              {saving ? "Generating..." : form.mark_as_sold ? "Complete Sale & Save" : "Save Quotation"}
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-white shadow-sm sm:p-6">
          <h3 className="text-lg font-semibold">Itemized Computation</h3>
          <p className="mt-1 text-xs text-slate-400">
            {selectedVehicle
              ? `${selectedVehicle.year} ${selectedVehicle.make} ${selectedVehicle.model}`
              : "Select a vehicle to preview breakdown"}
          </p>

          <dl className="mt-5 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-400">Asking Price</dt>
              <dd>{peso(preview.vehiclePrice)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Discount</dt>
              <dd className="text-emerald-400">- {peso(preview.discount)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-700 pt-2">
              <dt className="text-slate-300">Net Selling Price</dt>
              <dd className="font-semibold">{peso(preview.netPrice)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">LTO Transfer Fee</dt>
              <dd>{peso(form.lto_transfer_fee)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">Insurance</dt>
              <dd>{peso(form.insurance_fee)}</dd>
            </div>

            {form.payment_type === "Installment" && (
              <>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Chattel Mortgage Fee</dt>
                  <dd>{peso(form.chattel_fee)}</dd>
                </div>
                <div className="flex justify-between border-t border-slate-700 pt-2">
                  <dt className="text-slate-300">Downpayment</dt>
                  <dd className="font-semibold">{peso(preview.downpaymentAmount)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-300">Total Cash-Out</dt>
                  <dd className="font-semibold text-amber-300">{peso(preview.cashOutlay)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Financed Principal</dt>
                  <dd>{peso(preview.financedAmount)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Total Interest ({form.term_months} mos)</dt>
                  <dd>{peso(preview.totalInterest)}</dd>
                </div>
                <div className="mt-3 rounded-lg bg-blue-600/20 p-3 ring-1 ring-blue-500/40">
                  <div className="text-xs text-blue-200">Estimated Monthly Amortization</div>
                  <div className="text-2xl font-bold text-white">
                    {peso(preview.monthlyAmortization)}
                    <span className="text-xs font-normal text-blue-200"> / mo</span>
                  </div>
                </div>
              </>
            )}

            <div className="flex justify-between border-t border-slate-700 pt-3 text-base font-bold">
              <dt>Total Payable</dt>
              <dd className="text-emerald-400">{peso(preview.totalPayable)}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Mobile card list */}
      <div className="space-y-3 md:hidden">
        {quotations.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No quotations generated yet.
          </div>
        ) : (
          quotations.map((q) => (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-blue-700">
                    {q.quotation_code}
                  </div>
                  <div className="mt-0.5 font-semibold text-slate-900">{q.customer_name}</div>
                  <div className="text-xs text-slate-500">
                    {q.year} {q.make} {q.model} ({q.plate_number})
                  </div>
                </div>
                {q.vehicle_status === "Sold" && (
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                    Sold
                  </span>
                )}
              </div>

              <div className="mt-2.5 rounded-lg bg-slate-50 p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">
                    {q.payment_type} • {q.payment_method || "Cash"}
                  </span>
                  <span className="font-bold text-slate-900">{peso(q.total_payable)}</span>
                </div>
                <div className="mt-1 text-slate-600">
                  {q.payment_type === "Installment"
                    ? `${peso(q.monthly_amortization)}/mo × ${q.term_months} mos`
                    : "Cash Settlement"}
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <select
                  value={q.or_cr_status}
                  onChange={(e) => handleUpdateOrCr(q, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
                >
                  {OR_CR_STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>OR/CR: {q.or_number || q.cr_number || "Not set"}</span>
                  <button
                    type="button"
                    onClick={() => handleEditOrCrNumber(q)}
                    className="font-medium text-blue-600 hover:underline"
                  >
                    Edit #
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {q.vehicle_status !== "Sold" && (
                  <button
                    type="button"
                    onClick={() => handleMarkSold(q)}
                    className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Mark Sold
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedQuote(q)}
                  className="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900"
                >
                  Print View
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(q.id)}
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
              <th className="p-3.5">Quote Code</th>
              <th className="p-3.5">Buyer &amp; Vehicle</th>
              <th className="p-3.5">Payment Breakdown</th>
              <th className="p-3.5">OR/CR Transfer Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {quotations.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-500">
                  No quotations generated yet.
                </td>
              </tr>
            ) : (
              quotations.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50">
                  <td className="p-3.5 font-mono text-xs font-semibold text-blue-700">
                    {q.quotation_code}
                    <div className="mt-0.5 font-sans font-normal text-slate-500">
                      {q.payment_type} • {q.payment_method || "Cash"}
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold text-slate-900">{q.customer_name}</div>
                    <div className="text-xs text-slate-500">
                      {q.year} {q.make} {q.model} ({q.plate_number})
                    </div>
                  </td>
                  <td className="p-3.5 text-xs">
                    <div className="font-semibold text-slate-900">
                      Total: {peso(q.total_payable)}
                    </div>
                    {q.payment_type === "Installment" ? (
                      <div className="text-slate-600">
                        {peso(q.monthly_amortization)}/mo × {q.term_months} mos
                      </div>
                    ) : (
                      <div className="text-slate-600">Cash Settlement</div>
                    )}
                  </td>
                  <td className="p-3.5">
                    <select
                      value={q.or_cr_status}
                      onChange={(e) => handleUpdateOrCr(q, e.target.value)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
                    >
                      {OR_CR_STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                      <span>OR/CR: {q.or_number || q.cr_number || "Not set"}</span>
                      <button
                        type="button"
                        onClick={() => handleEditOrCrNumber(q)}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        Edit #
                      </button>
                    </div>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex justify-end gap-2">
                      {q.vehicle_status === "Sold" ? (
                        <span className="rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                          Sold
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleMarkSold(q)}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Mark Sold
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedQuote(q)}
                        className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-900"
                      >
                        Print View
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDelete(q.id)}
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

      {selectedQuote &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-end justify-center overflow-y-auto bg-black/60 p-2 sm:items-center sm:p-4 print:static print:block print:bg-white print:p-0">
            <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6 print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:shadow-none">
              <div className="flex items-start justify-between border-b pb-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">AutoVault Quotation</h3>
                  <p className="text-xs text-slate-500">
                    Reference: {selectedQuote.quotation_code} • Prepared by {selectedQuote.created_by}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedQuote(null)}
                  className="text-sm text-slate-500 hover:text-slate-800 print:hidden"
                >
                  Close
                </button>
              </div>

              <div className="mt-4 space-y-2 text-sm">
                <p>
                  <strong>Buyer:</strong> {selectedQuote.customer_name}{" "}
                  {selectedQuote.customer_phone ? `(${selectedQuote.customer_phone})` : ""}
                </p>
                <p>
                  <strong>Payment:</strong> {selectedQuote.payment_type} via{" "}
                  {selectedQuote.payment_method || "Cash"}
                </p>
                <p>
                  <strong>Vehicle:</strong> {selectedQuote.year} {selectedQuote.make}{" "}
                  {selectedQuote.model} • Plate {selectedQuote.plate_number}
                </p>
                <p>
                  <strong>Chassis / Engine:</strong> {selectedQuote.chassis_number} /{" "}
                  {selectedQuote.engine_number}
                </p>
                <hr className="my-3" />
                <div className="flex justify-between">
                  <span>Vehicle Price</span>
                  <span>{peso(selectedQuote.vehicle_price)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>- {peso(selectedQuote.discount_amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>LTO Transfer Fee</span>
                  <span>{peso(selectedQuote.lto_transfer_fee)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Comprehensive Insurance</span>
                  <span>{peso(selectedQuote.insurance_fee)}</span>
                </div>
                {selectedQuote.payment_type === "Installment" && (
                  <>
                    <div className="flex justify-between">
                      <span>Chattel Mortgage Fee</span>
                      <span>{peso(selectedQuote.chattel_fee)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Downpayment</span>
                      <span>{peso(selectedQuote.downpayment_amount)}</span>
                    </div>
                    <div className="flex justify-between font-semibold">
                      <span>Monthly Amortization ({selectedQuote.term_months} mos)</span>
                      <span>{peso(selectedQuote.monthly_amortization)} / mo</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between border-t pt-2 text-base font-bold">
                  <span>Total Payable</span>
                  <span>{peso(selectedQuote.total_payable)}</span>
                </div>
                <p className="pt-2 text-xs text-slate-500">
                  OR/CR Transfer Status: <strong>{selectedQuote.or_cr_status}</strong>
                </p>
              </div>

              <div className="mt-6 flex justify-end gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Print / Save PDF
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
