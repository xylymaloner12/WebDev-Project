const express = require("express");
const router = express.Router();
const db = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

const ALLOWED_LTO = [
  "Registered - Complete OR/CR",
  "Pending Renewal",
  "Encumbered",
  "For Transfer"
];
const ALLOWED_STATUS = ["Available", "Reserved", "Sold"];
const ALLOWED_TRANS = ["Automatic", "Manual", "CVT"];
const ALLOWED_FUEL = ["Gasoline", "Diesel", "Hybrid", "Electric"];

function validateVehiclePayload(body) {
  const make = String(body.make || "").trim();
  const model = String(body.model || "").trim();
  const year = Number(body.year);
  const color = String(body.color || "").trim();
  const plate_number = String(body.plate_number || "").trim().toUpperCase();
  const chassis_number = String(body.chassis_number || "").trim().toUpperCase();
  const engine_number = String(body.engine_number || "").trim().toUpperCase();
  const mileage = Number(body.mileage);
  const transmission = ALLOWED_TRANS.includes(body.transmission)
    ? body.transmission
    : "Automatic";
  const fuel_type = ALLOWED_FUEL.includes(body.fuel_type) ? body.fuel_type : "Gasoline";
  const lto_status = ALLOWED_LTO.includes(body.lto_status)
    ? body.lto_status
    : "Registered - Complete OR/CR";
  const acquisition_cost = Number(body.acquisition_cost || 0);
  const asking_price = Number(body.asking_price);
  const status = ALLOWED_STATUS.includes(body.status) ? body.status : "Available";
  const notes = String(body.notes || "").trim();

  if (
    !make ||
    !model ||
    !color ||
    !plate_number ||
    !chassis_number ||
    !engine_number ||
    !Number.isInteger(year) ||
    year < 1980 ||
    year > 2030 ||
    !Number.isInteger(mileage) ||
    mileage < 0 ||
    !Number.isFinite(asking_price) ||
    asking_price <= 0 ||
    !Number.isFinite(acquisition_cost) ||
    acquisition_cost < 0
  ) {
    return { error: "Please enter valid vehicle details, chassis/engine numbers, mileage, and asking price." };
  }

  return {
    data: {
      make,
      model,
      year,
      color,
      plate_number,
      chassis_number,
      engine_number,
      mileage,
      transmission,
      fuel_type,
      lto_status,
      acquisition_cost,
      asking_price,
      status,
      notes
    }
  };
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM vehicles ORDER BY id DESC");
    res.json(rows);
  } catch (err) {
    console.error("Error loading vehicles:", err);
    res.status(500).json({ message: "Failed to load vehicle inventory." });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const { error, data } = validateVehiclePayload(req.body);
    if (error) return res.status(400).json({ message: error });

    const [result] = await db.query(
      `INSERT INTO vehicles
        (make, model, year, color, plate_number, chassis_number, engine_number, mileage, transmission, fuel_type, lto_status, acquisition_cost, asking_price, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.make,
        data.model,
        data.year,
        data.color,
        data.plate_number,
        data.chassis_number,
        data.engine_number,
        data.mileage,
        data.transmission,
        data.fuel_type,
        data.lto_status,
        data.acquisition_cost,
        data.asking_price,
        data.status,
        data.notes
      ]
    );

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "VEHICLE_CREATED",
      targetResource: `vehicles/${result.insertId}`,
      details: `${data.year} ${data.make} ${data.model} (Chassis: ${data.chassis_number})`,
      ipAddress: req.ip
    });

    res.status(201).json({ message: "Vehicle listing added.", id: result.insertId });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "A vehicle with that chassis number already exists." });
    }
    console.error("Error creating vehicle:", err);
    res.status(500).json({ message: "Failed to add vehicle listing." });
  }
});

router.put("/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid vehicle ID." });
    }

    const { error, data } = validateVehiclePayload(req.body);
    if (error) return res.status(400).json({ message: error });

    const [result] = await db.query(
      `UPDATE vehicles SET
        make = ?, model = ?, year = ?, color = ?, plate_number = ?,
        chassis_number = ?, engine_number = ?, mileage = ?, transmission = ?,
        fuel_type = ?, lto_status = ?, acquisition_cost = ?, asking_price = ?,
        status = ?, notes = ?
       WHERE id = ?`,
      [
        data.make,
        data.model,
        data.year,
        data.color,
        data.plate_number,
        data.chassis_number,
        data.engine_number,
        data.mileage,
        data.transmission,
        data.fuel_type,
        data.lto_status,
        data.acquisition_cost,
        data.asking_price,
        data.status,
        data.notes,
        id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Vehicle not found." });
    }

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "VEHICLE_UPDATED",
      targetResource: `vehicles/${id}`,
      details: `Updated ${data.year} ${data.make} ${data.model} (${data.status})`,
      ipAddress: req.ip
    });

    res.json({ message: "Vehicle listing updated." });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Another vehicle already uses that chassis number." });
    }
    console.error("Error updating vehicle:", err);
    res.status(500).json({ message: "Failed to update vehicle listing." });
  }
});

router.delete("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid vehicle ID." });
    }

    const [rows] = await db.query("SELECT year, make, model, plate_number FROM vehicles WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "Vehicle not found." });
    }

    await db.query("DELETE FROM vehicles WHERE id = ?", [id]);

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "VEHICLE_DELETED",
      targetResource: `vehicles/${id}`,
      details: `Deleted ${rows[0].year} ${rows[0].make} ${rows[0].model} (${rows[0].plate_number})`,
      ipAddress: req.ip
    });

    res.json({ message: "Vehicle listing deleted." });
  } catch (err) {
    console.error("Error deleting vehicle:", err);
    res.status(500).json({ message: "Failed to delete vehicle listing." });
  }
});

module.exports = router;
