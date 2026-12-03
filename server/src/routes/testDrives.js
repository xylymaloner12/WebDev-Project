const express = require("express");
const router = express.Router();
const db = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

const ALLOWED_LEAD_STATUS = ["Inquiry", "Test-Driven", "Reserved", "Sold"];

router.get("/", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        td.*,
        v.make,
        v.model,
        v.year,
        v.plate_number,
        v.asking_price
      FROM test_drives td
      JOIN vehicles v ON v.id = td.vehicle_id
      ORDER BY td.scheduled_date DESC, td.id DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error("Error loading test drives:", err);
    res.status(500).json({ message: "Failed to load test-drive appointments." });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const vehicle_id = Number(req.body.vehicle_id);
    const customer_name = String(req.body.customer_name || "").trim();
    const customer_phone = String(req.body.customer_phone || "").trim();
    const customer_email = String(req.body.customer_email || "").trim();
    const drivers_license_no = String(req.body.drivers_license_no || "").trim().toUpperCase();
    const scheduled_date = String(req.body.scheduled_date || "").trim();
    const scheduled_time = String(req.body.scheduled_time || "").trim();
    const lead_status = ALLOWED_LEAD_STATUS.includes(req.body.lead_status)
      ? req.body.lead_status
      : "Inquiry";
    const assigned_staff = String(req.body.assigned_staff || req.user.full_name).trim();
    const notes = String(req.body.notes || "").trim();

    if (
      !Number.isInteger(vehicle_id) ||
      vehicle_id < 1 ||
      !customer_name ||
      !customer_phone ||
      !scheduled_date ||
      !scheduled_time
    ) {
      return res.status(400).json({
        message: "Vehicle, customer name, phone, scheduled date, and time are required."
      });
    }

    const [result] = await db.query(
      `INSERT INTO test_drives
        (vehicle_id, customer_name, customer_phone, customer_email, drivers_license_no, scheduled_date, scheduled_time, lead_status, assigned_staff, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        vehicle_id,
        customer_name,
        customer_phone,
        customer_email,
        drivers_license_no,
        scheduled_date,
        scheduled_time,
        lead_status,
        assigned_staff,
        notes
      ]
    );

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "TEST_DRIVE_CREATED",
      targetResource: `test-drives/${result.insertId}`,
      details: `Scheduled ${customer_name} (${lead_status}) on ${scheduled_date} ${scheduled_time}`,
      ipAddress: req.ip
    });

    res.status(201).json({ message: "Test-drive appointment scheduled.", id: result.insertId });
  } catch (err) {
    console.error("Error creating test drive:", err);
    res.status(500).json({ message: "Failed to schedule test-drive appointment." });
  }
});

router.patch("/:id/status", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const lead_status = req.body.lead_status;

    if (!Number.isInteger(id) || id < 1 || !ALLOWED_LEAD_STATUS.includes(lead_status)) {
      return res.status(400).json({ message: "Valid appointment ID and lead status are required." });
    }

    const [rows] = await db.query("SELECT vehicle_id, customer_name FROM test_drives WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Appointment not found." });
    }

    await db.query("UPDATE test_drives SET lead_status = ? WHERE id = ?", [lead_status, id]);

    if (lead_status === "Reserved" || lead_status === "Sold") {
      await db.query("UPDATE vehicles SET status = ? WHERE id = ?", [lead_status, rows[0].vehicle_id]);
    }

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "LEAD_STATUS_UPDATED",
      targetResource: `test-drives/${id}`,
      details: `Updated ${rows[0].customer_name} lead stage to ${lead_status}`,
      ipAddress: req.ip
    });

    res.json({ message: `Lead status updated to ${lead_status}.` });
  } catch (err) {
    console.error("Error updating lead status:", err);
    res.status(500).json({ message: "Failed to update lead status." });
  }
});

router.delete("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid appointment ID." });
    }

    const [result] = await db.query("DELETE FROM test_drives WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Appointment not found." });
    }

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "TEST_DRIVE_DELETED",
      targetResource: `test-drives/${id}`,
      details: `Deleted test-drive record #${id}`,
      ipAddress: req.ip
    });

    res.json({ message: "Test-drive appointment deleted." });
  } catch (err) {
    console.error("Error deleting test drive:", err);
    res.status(500).json({ message: "Failed to delete appointment." });
  }
});

module.exports = router;
