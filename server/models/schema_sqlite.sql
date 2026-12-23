-- Robotic Arm Performance Analysis and Reporting System (Theme 4 MIS)
-- Relational Database Schema: SQLite Fallback/Testing Mirror (100% Identical Table Schema)

CREATE TABLE IF NOT EXISTS users (
  user_id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT CHECK(role IN ('Operator', 'Supervisor', 'Auditor')) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS import_batches (
  batch_id INTEGER PRIMARY KEY AUTOINCREMENT,
  uploaded_by INTEGER NOT NULL,
  source_filename TEXT NOT NULL,
  total_rows INTEGER NOT NULL,
  valid_rows INTEGER NOT NULL,
  excluded_rows INTEGER NOT NULL,
  imported_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (uploaded_by) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS operation_records (
  record_id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL,
  cycle_no INTEGER NOT NULL CHECK (cycle_no > 0),
  recorded_at DATETIME NOT NULL,
  tool_current REAL DEFAULT 0.0000,
  protective_stop INTEGER NOT NULL CHECK (protective_stop IN (0, 1)),
  grip_lost INTEGER NOT NULL CHECK (grip_lost IN (0, 1)),
  derived_status TEXT CHECK(derived_status IN ('Completed', 'Failed', 'Interrupted')) NOT NULL,
  FOREIGN KEY (batch_id) REFERENCES import_batches (batch_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS joint_metrics (
  metric_id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id INTEGER NOT NULL,
  joint_no INTEGER NOT NULL CHECK (joint_no BETWEEN 0 AND 5),
  current_amp REAL NOT NULL CHECK (current_amp BETWEEN 0.0000 AND 25.0000),
  temp_celsius REAL NOT NULL CHECK (temp_celsius BETWEEN -10.00 AND 150.00),
  speed_rad_s REAL NOT NULL,
  FOREIGN KEY (record_id) REFERENCES operation_records (record_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS excluded_records_log (
  exclusion_id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id INTEGER NOT NULL,
  raw_row_no INTEGER NOT NULL,
  raw_cycle_str TEXT,
  rule_id TEXT NOT NULL,
  exclusion_reason TEXT NOT NULL,
  logged_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (batch_id) REFERENCES import_batches (batch_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS verification_audits (
  audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
  generated_by INTEGER NOT NULL,
  cycle_start INTEGER NOT NULL,
  cycle_end INTEGER NOT NULL,
  eligible_count INTEGER NOT NULL,
  method_a_pct REAL,
  method_b_pct REAL,
  delta REAL,
  status TEXT CHECK(status IN ('MATCH', 'MISMATCH', 'N/A')) NOT NULL,
  audited_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (generated_by) REFERENCES users (user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS rule_parameters (
  param_id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL,
  param_key TEXT NOT NULL UNIQUE,
  param_value REAL NOT NULL,
  unit TEXT NOT NULL,
  valid_from DATE NOT NULL,
  valid_to DATE
);

INSERT OR IGNORE INTO rule_parameters (param_id, rule_id, param_key, param_value, unit, valid_from, valid_to)
VALUES
  ('P-01', 'R-02', 'joint_temp_max', 150.0000, 'C', '2026-11-01', NULL),
  ('P-02', 'R-02', 'joint_temp_min', -10.0000, 'C', '2026-11-01', NULL),
  ('P-03', 'R-03', 'joint_current_max', 25.0000, 'A', '2026-11-01', NULL),
  ('P-04', 'R-09', 'dual_math_tolerance', 0.0001, 'decimal', '2026-11-01', NULL),
  ('P-05', 'R-10', 'high_temp_warning', 85.0000, 'C', '2026-11-01', NULL),
  ('P-06', 'R-01', 'cycle_id_min', 1.0000, 'int', '2026-11-01', NULL);
