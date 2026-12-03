const db = require("../config/db");

async function logAudit({
  userId = null,
  userEmail = "anonymous",
  userRole = "unknown",
  action,
  targetResource,
  details = "",
  ipAddress = ""
}) {
  try {
    await db.query(
      `INSERT INTO audit_logs (user_id, user_email, user_role, action, target_resource, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, userEmail, userRole, action, targetResource, details, ipAddress]
    );
  } catch (err) {
    console.error("Audit log error:", err.message);
  }
}

module.exports = { logAudit };
