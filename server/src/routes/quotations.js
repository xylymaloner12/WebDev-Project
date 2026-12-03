const express = require("express");
const router = express.Router();
const db = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

const ALLOWED_OR_CR = [
  "Pending Documents",
  "Deed of Sale Notarized",
  "LTO Clearance / HPG",
  "Submitted to LTO",
  "Released to Buyer"
];

function computeQuotation(body) {
  const payment_type = body.payment_type === "Installment" ? "Installment" : "Cash";
  const vehicle_price = Number(body.vehicle_price);
  const discount_amount = Math.max(0, Number(body.discount_amount || 0));
  const lto_transfer_fee = Math.max(0, Number(body.lto_transfer_fee || 0));
  const insurance_fee = Math.max(0, Number(body.insurance_fee || 0));
  const chattel_fee =
    payment_type === "Installment" ? Math.max(0, Number(body.chattel_fee || 0)) : 0;

  const netSellingPrice = Math.max(0, vehicle_price - discount_amount);

  if (payment_type === "Cash") {
    const total_payable = netSellingPrice + lto_transfer_fee + insurance_fee;
    return {
      payment_type,
      vehicle_price,
      discount_amount,
      downpayment_percent: 100,
      downpayment_amount: total_payable,
      lto_transfer_fee,
      insurance_fee,
      chattel_fee: 0,
      financed_amount: 0,
      term_months: 0,
      interest_rate_annual: 0,
      monthly_amortization: 0,
      total_payable
    };
  }

  const rawDownpayment = Math.max(0, Number(body.downpayment_amount || 0));
  const downpayment_amount = Math.min(netSellingPrice, rawDownpayment);
  const downpayment_percent =
    netSellingPrice > 0 ? Number(((downpayment_amount / netSellingPrice) * 100).toFixed(2)) : 0;
  const financed_amount = Math.max(0, netSellingPrice - downpayment_amount);
  const term_months = [12, 24, 36, 48, 60].includes(Number(body.term_months))
    ? Number(body.term_months)
    : 36;
  const interest_rate_annual = Math.max(0, Number(body.interest_rate_annual || 10.5));

  const years = term_months / 12;
  const totalInterest = financed_amount * (interest_rate_annual / 100) * years;
  const totalLoanPayable = financed_amount + totalInterest;
  const monthly_amortization = term_months > 0 ? totalLoanPayable / term_months : 0;
  const total_payable =
    downpayment_amount + lto_transfer_fee + insurance_fee + chattel_fee + totalLoanPayable;

  return {
    payment_type,
    vehicle_price,
    discount_amount,
    downpayment_percent,
    downpayment_amount,
    lto_transfer_fee,
    insurance_fee,
    chattel_fee,
    financed_amount,
    term_months,
    interest_rate_annual,
    monthly_amortization,
    total_payable
  };
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        q.*,
        v.make,
        v.model,
        v.year,
        v.plate_number,
        v.chassis_number,
        v.engine_number,
        v.status AS vehicle_status
      FROM quotations q
      JOIN vehicles v ON v.id = q.vehicle_id
      ORDER BY q.id DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error("Error loading quotations:", err);
    res.status(500).json({ message: "Failed to load financing quotations." });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const vehicle_id = Number(req.body.vehicle_id);
    const customer_name = String(req.body.customer_name || "").trim();
    const customer_phone = String(req.body.customer_phone || "").trim();
    const or_cr_status = ALLOWED_OR_CR.includes(req.body.or_cr_status)
      ? req.body.or_cr_status
      : "Pending Documents";
    const or_number = String(req.body.or_number || "").trim();
    const cr_number = String(req.body.cr_number || "").trim();
    const transfer_notes = String(req.body.transfer_notes || "").trim();
    const ALLOWED_METHODS = [
      "Cash",
      "GCash",
      "Credit / Debit Card",
      "Bank Transfer",
      "Check / Manager's Check",
      "Bank Financing"
    ];
    const payment_method = ALLOWED_METHODS.includes(req.body.payment_method)
      ? req.body.payment_method
      : "Cash";
    const mark_as_sold = Boolean(req.body.mark_as_sold);

    if (!Number.isInteger(vehicle_id) || vehicle_id < 1 || !customer_name) {
      return res.status(400).json({ message: "Vehicle and buyer name are required." });
    }

    const [vehRows] = await db.query("SELECT asking_price FROM vehicles WHERE id = ?", [vehicle_id]);
    if (vehRows.length === 0) {
      return res.status(404).json({ message: "Selected vehicle not found." });
    }

    const calc = computeQuotation({
      ...req.body,
      vehicle_price: req.body.vehicle_price || vehRows[0].asking_price
    });

    const quotation_code = `AVQ-${Date.now().toString().slice(-6)}`;

    const [result] = await db.query(
      `INSERT INTO quotations
        (quotation_code, vehicle_id, customer_name, customer_phone, payment_type, payment_method, vehicle_price, discount_amount,
         downpayment_percent, downpayment_amount, lto_transfer_fee, insurance_fee, chattel_fee,
         financed_amount, term_months, interest_rate_annual, monthly_amortization, total_payable,
         or_cr_status, or_number, cr_number, transfer_notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        quotation_code,
        vehicle_id,
        customer_name,
        customer_phone,
        calc.payment_type,
        payment_method,
        calc.vehicle_price,
        calc.discount_amount,
        calc.downpayment_percent,
        calc.downpayment_amount,
        calc.lto_transfer_fee,
        calc.insurance_fee,
        calc.chattel_fee,
        calc.financed_amount,
        calc.term_months,
        calc.interest_rate_annual,
        calc.monthly_amortization,
        calc.total_payable,
        or_cr_status,
        or_number,
        cr_number,
        transfer_notes,
        req.user.full_name
      ]
    );

    if (mark_as_sold) {
      await db.query("UPDATE vehicles SET status = 'Sold' WHERE id = ?", [vehicle_id]);
    }

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: mark_as_sold ? "VEHICLE_SOLD" : "QUOTATION_CREATED",
      targetResource: `quotations/${result.insertId}`,
      details: `${quotation_code} (${calc.payment_type} via ${payment_method}) for ${customer_name} - Total ₱${calc.total_payable.toFixed(2)}${mark_as_sold ? " [MARKED SOLD]" : ""}`,
      ipAddress: req.ip
    });

    res.status(201).json({
      message: "Financing quotation generated.",
      id: result.insertId,
      quotation_code
    });
  } catch (err) {
    console.error("Error creating quotation:", err);
    res.status(500).json({ message: "Failed to generate quotation." });
  }
});

router.patch("/:id/or-cr", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const or_cr_status = req.body.or_cr_status;
    const or_number = String(req.body.or_number || "").trim();
    const cr_number = String(req.body.cr_number || "").trim();
    const transfer_notes = String(req.body.transfer_notes || "").trim();
    const ALLOWED_METHODS = [
      "Cash",
      "GCash",
      "Credit / Debit Card",
      "Bank Transfer",
      "Check / Manager's Check",
      "Bank Financing"
    ];
    const payment_method = ALLOWED_METHODS.includes(req.body.payment_method)
      ? req.body.payment_method
      : "Cash";
    const mark_as_sold = Boolean(req.body.mark_as_sold);

    if (!Number.isInteger(id) || id < 1 || !ALLOWED_OR_CR.includes(or_cr_status)) {
      return res.status(400).json({ message: "Valid quotation ID and OR/CR status are required." });
    }

    const [result] = await db.query(
      "UPDATE quotations SET or_cr_status = ?, or_number = ?, cr_number = ?, transfer_notes = ? WHERE id = ?",
      [or_cr_status, or_number, cr_number, transfer_notes, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Quotation not found." });
    }

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "OR_CR_STATUS_UPDATED",
      targetResource: `quotations/${id}`,
      details: `OR/CR status -> ${or_cr_status} (OR: ${or_number || "N/A"}, CR: ${cr_number || "N/A"})`,
      ipAddress: req.ip
    });

    res.json({ message: "OR/CR transfer tracking updated." });
  } catch (err) {
    console.error("Error updating OR/CR status:", err);
    res.status(500).json({ message: "Failed to update OR/CR transfer status." });
  }
});

router.patch("/:id/mark-sold", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid quotation ID." });
    }

    const [rows] = await db.query(
      "SELECT vehicle_id, quotation_code, customer_name, payment_method FROM quotations WHERE id = ?",
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: "Quotation not found." });
    }

    await db.query("UPDATE vehicles SET status = 'Sold' WHERE id = ?", [rows[0].vehicle_id]);

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "VEHICLE_SOLD",
      targetResource: `vehicles/${rows[0].vehicle_id}`,
      details: `Marked Sold via ${rows[0].quotation_code} (${rows[0].customer_name}, ${rows[0].payment_method})`,
      ipAddress: req.ip
    });

    res.json({ message: "Vehicle marked as Sold!" });
  } catch (err) {
    console.error("Error marking sold:", err);
    res.status(500).json({ message: "Failed to mark vehicle as Sold." });
  }
});

router.delete("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid quotation ID." });
    }

    const [result] = await db.query("DELETE FROM quotations WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Quotation not found." });
    }

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "QUOTATION_DELETED",
      targetResource: `quotations/${id}`,
      details: `Deleted quotation #${id}`,
      ipAddress: req.ip
    });

    res.json({ message: "Quotation deleted." });
  } catch (err) {
    console.error("Error deleting quotation:", err);
    res.status(500).json({ message: "Failed to delete quotation." });
  }
});

module.exports = router;
