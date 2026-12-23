-- Robotic Arm Performance Analysis and Reporting System (Theme 4 MIS)
-- Relational Database Schema: MySQL 8.0 (InnoDB Engine)
-- Strict Foreign Keys, CHECK constraints, and ACID Compliance

CREATE DATABASE IF NOT EXISTS `robotic_arm_mis` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `robotic_arm_mis`;

-- 1. Users Table (RBAC: Operator, Supervisor, Auditor)
CREATE TABLE IF NOT EXISTS `users` (
  `user_id` INT AUTO_INCREMENT PRIMARY KEY,
  `full_name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(120) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('Operator', 'Supervisor', 'Auditor') NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Import Batches Table
CREATE TABLE IF NOT EXISTS `import_batches` (
  `batch_id` INT AUTO_INCREMENT PRIMARY KEY,
  `uploaded_by` INT NOT NULL,
  `source_filename` VARCHAR(150) NOT NULL,
  `total_rows` INT NOT NULL,
  `valid_rows` INT NOT NULL,
  `excluded_rows` INT NOT NULL,
  `imported_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_batches_users` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Operation Records Table (Cycles)
CREATE TABLE IF NOT EXISTS `operation_records` (
  `record_id` INT AUTO_INCREMENT PRIMARY KEY,
  `batch_id` INT NOT NULL,
  `cycle_no` INT NOT NULL,
  `recorded_at` DATETIME NOT NULL,
  `tool_current` DECIMAL(8,4) DEFAULT 0.0000,
  `protective_stop` TINYINT NOT NULL,
  `grip_lost` TINYINT NOT NULL,
  `derived_status` ENUM('Completed', 'Failed', 'Interrupted') NOT NULL,
  CONSTRAINT `chk_cycle_no_pos` CHECK (`cycle_no` > 0),
  CONSTRAINT `chk_protective_stop_bin` CHECK (`protective_stop` IN (0, 1)),
  CONSTRAINT `chk_grip_lost_bin` CHECK (`grip_lost` IN (0, 1)),
  CONSTRAINT `fk_records_batches` FOREIGN KEY (`batch_id`) REFERENCES `import_batches` (`batch_id`) ON DELETE CASCADE,
  INDEX `idx_records_cycle_no` (`cycle_no`),
  INDEX `idx_records_status` (`derived_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Joint Metrics Table (6 joints: J0 to J5 per operation record)
CREATE TABLE IF NOT EXISTS `joint_metrics` (
  `metric_id` INT AUTO_INCREMENT PRIMARY KEY,
  `record_id` INT NOT NULL,
  `joint_no` INT NOT NULL,
  `current_amp` DECIMAL(8,4) NOT NULL,
  `temp_celsius` DECIMAL(6,2) NOT NULL,
  `speed_rad_s` DECIMAL(8,4) NOT NULL,
  CONSTRAINT `chk_joint_no_range` CHECK (`joint_no` BETWEEN 0 AND 5),
  CONSTRAINT `chk_current_amp_range` CHECK (`current_amp` BETWEEN 0.0000 AND 25.0000),
  CONSTRAINT `chk_temp_celsius_range` CHECK (`temp_celsius` BETWEEN -10.00 AND 150.00),
  CONSTRAINT `fk_metrics_records` FOREIGN KEY (`record_id`) REFERENCES `operation_records` (`record_id`) ON DELETE CASCADE,
  INDEX `idx_metrics_joint_no` (`joint_no`),
  INDEX `idx_metrics_record_joint` (`record_id`, `joint_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Excluded Records Log Table (Quarantine for Dirty/Corrupt Data)
CREATE TABLE IF NOT EXISTS `excluded_records_log` (
  `exclusion_id` INT AUTO_INCREMENT PRIMARY KEY,
  `batch_id` INT NOT NULL,
  `raw_row_no` INT NOT NULL,
  `raw_cycle_str` VARCHAR(50) NULL,
  `rule_id` VARCHAR(20) NOT NULL,
  `exclusion_reason` VARCHAR(255) NOT NULL,
  `logged_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_excluded_batches` FOREIGN KEY (`batch_id`) REFERENCES `import_batches` (`batch_id`) ON DELETE CASCADE,
  INDEX `idx_excluded_rule` (`rule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Verification Audits Table (Dual-Calculation Reconciliation Log)
CREATE TABLE IF NOT EXISTS `verification_audits` (
  `audit_id` INT AUTO_INCREMENT PRIMARY KEY,
  `generated_by` INT NOT NULL,
  `cycle_start` INT NOT NULL,
  `cycle_end` INT NOT NULL,
  `eligible_count` INT NOT NULL,
  `method_a_pct` DECIMAL(8,4) NULL,
  `method_b_pct` DECIMAL(8,4) NULL,
  `delta` DECIMAL(8,6) NULL,
  `status` ENUM('MATCH', 'MISMATCH', 'N/A') NOT NULL,
  `audited_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_audits_users` FOREIGN KEY (`generated_by`) REFERENCES `users` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Rule Parameters Table (Theme 4 Requirement: Rule Parameters as Data with Validity Windows)
CREATE TABLE IF NOT EXISTS `rule_parameters` (
  `param_id` VARCHAR(10) PRIMARY KEY,
  `rule_id` VARCHAR(10) NOT NULL,
  `param_key` VARCHAR(50) NOT NULL UNIQUE,
  `param_value` DECIMAL(10,4) NOT NULL,
  `unit` VARCHAR(20) NOT NULL,
  `valid_from` DATE NOT NULL,
  `valid_to` DATE NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed Default Rule Parameters
INSERT INTO `rule_parameters` (`param_id`, `rule_id`, `param_key`, `param_value`, `unit`, `valid_from`, `valid_to`)
VALUES
  ('P-01', 'R-02', 'joint_temp_max', 150.0000, 'C', '2026-11-01', NULL),
  ('P-02', 'R-02', 'joint_temp_min', -10.0000, 'C', '2026-11-01', NULL),
  ('P-03', 'R-03', 'joint_current_max', 25.0000, 'A', '2026-11-01', NULL),
  ('P-04', 'R-09', 'dual_math_tolerance', 0.0001, 'decimal', '2026-11-01', NULL),
  ('P-05', 'R-10', 'high_temp_warning', 85.0000, 'C', '2026-11-01', NULL),
  ('P-06', 'R-01', 'cycle_id_min', 1.0000, 'int', '2026-11-01', NULL)
ON DUPLICATE KEY UPDATE
  `param_value` = VALUES(`param_value`),
  `valid_from` = VALUES(`valid_from`),
  `valid_to` = VALUES(`valid_to`);
