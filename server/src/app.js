require("dotenv").config();
const express = require("express");
const cors = require("cors");
const initDatabase = require("./config/initDb");
const { securityHeaders } = require("./middleware/auth");

const authRoutes = require("./routes/auth");
const vehicleRoutes = require("./routes/vehicles");
const testDriveRoutes = require("./routes/testDrives");
const quotationRoutes = require("./routes/quotations");

const app = express();

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  ...(process.env.CLIENT_URL ? [process.env.CLIENT_URL] : [])
];

app.use(securityHeaders);
app.use(
  cors({
    origin: allowedOrigins
  })
);
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => {
  res.json({ message: "AutoVault API is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/test-drives", testDriveRoutes);
app.use("/api/quotations", quotationRoutes);

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await initDatabase();
    console.log("Database schema initialized.");
  } catch (err) {
    console.error("Warning: Database initialization failed:", err.message);
  }

  app.listen(PORT, () => {
    console.log(`AutoVault server running on http://localhost:${PORT}`);
  });
}

startServer();
