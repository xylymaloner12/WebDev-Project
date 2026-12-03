const express = require("express");
const router = express.Router();
const db = require("../config/db");
const {
  hashPassword,
  verifyPassword,
  signToken,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts
} = require("../utils/security");
const { requireAuth, requireRole } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

router.post("/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const clientIp = req.ip || req.socket?.remoteAddress || "unknown";
    const rateKey = `${clientIp}:${email}`;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const rateCheck = checkLoginRateLimit(rateKey);
    if (!rateCheck.allowed) {
      await logAudit({
        userEmail: email,
        userRole: "unknown",
        action: "LOGIN_BLOCKED_RATE_LIMIT",
        targetResource: "auth/login",
        details: `Too many failed attempts. Locked for ${rateCheck.retryAfterSec}s.`,
        ipAddress: clientIp
      });
      return res.status(429).json({
        message: `Too many failed login attempts. Try again in ${Math.ceil(
          rateCheck.retryAfterSec / 60
        )} minute(s).`
      });
    }

    const [rows] = await db.query(
      "SELECT id, full_name, email, password_hash, role, is_active FROM users WHERE email = ? LIMIT 1",
      [email]
    );

    if (rows.length === 0 || !verifyPassword(password, rows[0].password_hash)) {
      recordFailedLogin(rateKey);
      await logAudit({
        userEmail: email,
        userRole: "unknown",
        action: "LOGIN_FAILED",
        targetResource: "auth/login",
        details: "Invalid email or password",
        ipAddress: clientIp
      });
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({
        message: "Account is pending Admin approval or has been deactivated."
      });
    }

    clearLoginAttempts(rateKey);

    const token = signToken({
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role
    });

    await logAudit({
      userId: user.id,
      userEmail: user.email,
      userRole: user.role,
      action: "LOGIN_SUCCESS",
      targetResource: "auth/login",
      details: "Staff signed in successfully",
      ipAddress: clientIp
    });

    res.json({
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Login failed due to a server error." });
  }
});

router.post("/register", async (req, res) => {
  try {
    const fullName = String(req.body.full_name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const role = req.body.role === "admin" ? "admin" : "staff";

    if (!fullName || !email || password.length < 8) {
      return res.status(400).json({
        message: "Full name, valid email, and a password of at least 8 characters are required."
      });
    }

    const [existing] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
    if (existing.length > 0) {
      return res.status(409).json({ message: "An account with that email already exists." });
    }

    const passwordHash = hashPassword(password);
    const [result] = await db.query(
      "INSERT INTO users (full_name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 0)",
      [fullName, email, passwordHash, role]
    );

    await logAudit({
      userId: result.insertId,
      userEmail: email,
      userRole: role,
      action: "ACCOUNT_REGISTERED_PENDING",
      targetResource: `users/${result.insertId}`,
      details: `${fullName} (${email}) requested a ${role} account (pending admin approval)`,
      ipAddress: req.ip
    });

    res.status(201).json({
      message: `${role === "admin" ? "Admin" : "Staff"} account created! Please wait for an Admin to approve your account before signing in.`
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ message: "Failed to create staff account." });
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.get("/users", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, full_name, email, role, is_active, created_at FROM users ORDER BY id ASC"
    );
    res.json(rows);
  } catch (err) {
    console.error("Error fetching users:", err);
    res.status(500).json({ message: "Failed to load staff accounts." });
  }
});

router.post("/users", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const fullName = String(req.body.full_name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const role = req.body.role === "admin" ? "admin" : "staff";

    if (!fullName || !email || password.length < 8) {
      return res.status(400).json({
        message: "Full name, valid email, and a password of at least 8 characters are required."
      });
    }

    const [existing] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
    if (existing.length > 0) {
      return res.status(409).json({ message: "An account with that email already exists." });
    }

    const passwordHash = hashPassword(password);
    const [result] = await db.query(
      "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
      [fullName, email, passwordHash, role]
    );

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "USER_CREATED",
      targetResource: `users/${result.insertId}`,
      details: `Created ${role} account for ${email}`,
      ipAddress: req.ip
    });

    res.status(201).json({
      message: "Staff account created.",
      id: result.insertId
    });
  } catch (err) {
    console.error("Create user error:", err);
    res.status(500).json({ message: "Failed to create staff account." });
  }
});

router.patch("/users/:id/toggle", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid user ID." });
    }
    if (id === req.user.id) {
      return res.status(400).json({ message: "You cannot deactivate your own active session." });
    }

    const [rows] = await db.query("SELECT id, email, is_active FROM users WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "User not found." });
    }

    const nextActive = rows[0].is_active ? 0 : 1;
    await db.query("UPDATE users SET is_active = ? WHERE id = ?", [nextActive, id]);

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: nextActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
      targetResource: `users/${id}`,
      details: `${nextActive ? "Activated" : "Deactivated"} ${rows[0].email}`,
      ipAddress: req.ip
    });

    res.json({ message: "Account status updated.", is_active: nextActive });
  } catch (err) {
    console.error("Toggle user error:", err);
    res.status(500).json({ message: "Failed to update account status." });
  }
});

router.delete("/users/:id", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid user ID." });
    }
    if (id === req.user.id) {
      return res.status(400).json({ message: "You cannot delete your own active account." });
    }

    const [rows] = await db.query("SELECT email FROM users WHERE id = ?", [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: "User not found." });
    }

    await db.query("DELETE FROM users WHERE id = ?", [id]);

    await logAudit({
      userId: req.user.id,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: "USER_REMOVED",
      targetResource: `users/${id}`,
      details: `Removed account ${rows[0].email}`,
      ipAddress: req.ip
    });

    res.json({ message: "Account removed." });
  } catch (err) {
    console.error("Delete user error:", err);
    res.status(500).json({ message: "Failed to remove account." });
  }
});

router.get("/audit-logs", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100"
    );
    res.json(rows);
  } catch (err) {
    console.error("Error fetching audit logs:", err);
    res.status(500).json({ message: "Failed to load security audit logs." });
  }
});

module.exports = router;
