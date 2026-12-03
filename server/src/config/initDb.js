const db = require("./db");
const { hashPassword } = require("../utils/security");

async function initDatabase() {

  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      full_name VARCHAR(120) NOT NULL,
      email VARCHAR(120) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('admin', 'staff') NOT NULL DEFAULT 'staff',
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS vehicles (
      id INT AUTO_INCREMENT PRIMARY KEY,
      make VARCHAR(80) NOT NULL,
      model VARCHAR(100) NOT NULL,
      year INT NOT NULL,
      color VARCHAR(60) NOT NULL,
      plate_number VARCHAR(30) NOT NULL,
      chassis_number VARCHAR(80) NOT NULL UNIQUE,
      engine_number VARCHAR(80) NOT NULL,
      mileage INT NOT NULL DEFAULT 0,
      transmission ENUM('Automatic', 'Manual', 'CVT') NOT NULL DEFAULT 'Automatic',
      fuel_type ENUM('Gasoline', 'Diesel', 'Hybrid', 'Electric') NOT NULL DEFAULT 'Gasoline',
      lto_status ENUM('Registered - Complete OR/CR', 'Pending Renewal', 'Encumbered', 'For Transfer') NOT NULL DEFAULT 'Registered - Complete OR/CR',
      acquisition_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      asking_price DECIMAL(12, 2) NOT NULL,
      status ENUM('Available', 'Reserved', 'Sold') NOT NULL DEFAULT 'Available',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS test_drives (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vehicle_id INT NOT NULL,
      customer_name VARCHAR(120) NOT NULL,
      customer_phone VARCHAR(40) NOT NULL,
      customer_email VARCHAR(120),
      drivers_license_no VARCHAR(60),
      scheduled_date DATE NOT NULL,
      scheduled_time VARCHAR(20) NOT NULL,
      lead_status ENUM('Inquiry', 'Test-Driven', 'Reserved', 'Sold') NOT NULL DEFAULT 'Inquiry',
      assigned_staff VARCHAR(120),
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_testdrive_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
    )
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS quotations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      quotation_code VARCHAR(40) NOT NULL UNIQUE,
      vehicle_id INT NOT NULL,
      customer_name VARCHAR(120) NOT NULL,
      customer_phone VARCHAR(40),
      payment_type ENUM('Cash', 'Installment') NOT NULL DEFAULT 'Cash',
      payment_method VARCHAR(50) NOT NULL DEFAULT 'Cash',
      vehicle_price DECIMAL(12, 2) NOT NULL,
      discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      downpayment_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
      downpayment_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      lto_transfer_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      insurance_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      chattel_fee DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      financed_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      term_months INT NOT NULL DEFAULT 0,
      interest_rate_annual DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
      monthly_amortization DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
      total_payable DECIMAL(12, 2) NOT NULL,
      or_cr_status ENUM('Pending Documents', 'Deed of Sale Notarized', 'LTO Clearance / HPG', 'Submitted to LTO', 'Released to Buyer') NOT NULL DEFAULT 'Pending Documents',
      or_number VARCHAR(60),
      cr_number VARCHAR(60),
      transfer_notes TEXT,
      created_by VARCHAR(120),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_quotation_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
    )
  `);

  const [pmCol] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'payment_method'`
  );
  if (pmCol.length === 0) {
    await db.query(
      "ALTER TABLE quotations ADD COLUMN payment_method VARCHAR(50) NOT NULL DEFAULT 'Cash' AFTER payment_type"
    );
  }

  await db.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      user_email VARCHAR(120) NOT NULL,
      user_role VARCHAR(30) NOT NULL,
      action VARCHAR(80) NOT NULL,
      target_resource VARCHAR(120) NOT NULL,
      details TEXT,
      ip_address VARCHAR(64),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const [userRows] = await db.query("SELECT COUNT(*) AS count FROM users");
  if (userRows[0].count === 0) {
    await db.query(
      "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
      [
        "Dealership Admin",
        "admin@autovault.ph",
        hashPassword("Admin@123"),
        "admin",
        "Sales Representative",
        "staff@autovault.ph",
        hashPassword("Staff@123"),
        "staff"
      ]
    );
    console.log("Seeded default AutoVault users (admin@autovault.ph / staff@autovault.ph)");
  }

  const [vehicleRows] = await db.query("SELECT COUNT(*) AS count FROM vehicles");
  if (vehicleRows[0].count === 0) {
    await db.query(
      `INSERT INTO vehicles
        (make, model, year, color, plate_number, chassis_number, engine_number, mileage, transmission, fuel_type, lto_status, acquisition_cost, asking_price, status, notes)
       VALUES
        ('Toyota', 'Vios 1.3 XLE', 2022, 'Silver Metallic', 'NGA-4821', 'MR053HY9001234561', '1NR-FE-882104', 24500, 'CVT', 'Gasoline', 'Registered - Complete OR/CR', 540000, 625000, 'Available', 'First-owner, casa-maintained with complete service booklet.'),
        ('Honda', 'Civic 1.5 RS Turbo', 2021, 'Platinum White', 'DAL-9012', 'MRHFC1680MT501122', 'L15B7-441092', 31200, 'CVT', 'Gasoline', 'Registered - Complete OR/CR', 920000, 1050000, 'Reserved', 'With Modulo body kit, new tires.'),
        ('Mitsubishi', 'Montero Sport GLS', 2020, 'Jet Black', 'CAV-3318', 'MMBGYKR10LH022891', '4N15-UCX9120', 48900, 'Automatic', 'Diesel', 'For Transfer', 1020000, 1180000, 'Available', '7-seater SUV, clean interior, LTO Deed of Sale ready.'),
        ('Ford', 'Ranger Wildtrak 4x2', 2023, 'Meteor Gray', 'NCR-7745', 'MNCLMFF60PW194420', 'YN2Q-559103', 15800, 'Automatic', 'Diesel', 'Registered - Complete OR/CR', 1180000, 1340000, 'Available', 'Low mileage, under warranty, with roller lid.')`
    );
    console.log("Seeded sample pre-owned vehicles.");
  }
}

module.exports = initDatabase;
