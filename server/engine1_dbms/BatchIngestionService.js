/**
 * Engine 1: Database Management System (DBMS)
 * BatchIngestionService.js
 * 
 * Owns ACID batch CSV ingestion, validation against dynamic rule parameters,
 * and quarantining dirty records into excluded_records_log.
 * 
 * STRICT ENGINE 1 CONSTRAINT:
 * Never sorts data or calculates KPIs.
 */

import fs from 'fs';
import csvParser from 'csv-parser';
import { StatusClassifier } from '../engine2_logic/StatusClassifier.js';

export class BatchIngestionService {
  /**
   * @param {import('./DatabaseManager.js').DatabaseManager} dbManager
   */
  constructor(dbManager) {
    this.db = dbManager;
  }

  /**
   * Ingests a robotic arm telemetry CSV file inside an ACID transaction.
   * Dynamically loads physical thresholds from `rule_parameters`.
   * 
   * @param {string} filePath - Absolute path to CSV file
   * @param {number} userId - ID of user performing ingestion
   * @param {string} originalFilename - Name of the source file
   * @returns {Promise<{batch_id: number, total_rows: number, valid_rows: number, excluded_rows: number}>}
   */
  async ingestCsvBatch(filePath, userId, originalFilename = 'batch.csv') {
    const ruleParams = await this.db.getRuleParameters();

    const tempMin = ruleParams.joint_temp_min ? ruleParams.joint_temp_min.value : -10.0;
    const tempMax = ruleParams.joint_temp_max ? ruleParams.joint_temp_max.value : 150.0;
    const currentMax = ruleParams.joint_current_max ? ruleParams.joint_current_max.value : 25.0;
    const cycleMin = ruleParams.cycle_id_min ? ruleParams.cycle_id_min.value : 1;

    // Parse all CSV rows into memory first
    const rawRows = await new Promise((resolve, reject) => {
      const results = [];
      fs.createReadStream(filePath)
        .pipe(csvParser())
        .on('data', (data) => results.push(data))
        .on('end', () => resolve(results))
        .on('error', (err) => reject(err));
    });

    const totalRows = rawRows.length;
    let validCount = 0;
    let excludedCount = 0;

    // Begin ACID transaction
    const conn = await this.db.getConnection();
    try {
      await conn.beginTransaction();

      // 1. Create import_batches entry
      const [batchResult] = await conn.query(
        `INSERT INTO import_batches (uploaded_by, source_filename, total_rows, valid_rows, excluded_rows)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, originalFilename, totalRows, 0, 0]
      );
      const batchId = batchResult.insertId;

      // 2. Process rows sequentially
      for (let i = 0; i < totalRows; i++) {
        const row = rawRows[i];
        const rowNo = i + 2; // Accounting for 1-based index + header row
        const validation = this.validateTelemetryRow(row, { tempMin, tempMax, currentMax, cycleMin });

        if (!validation.valid) {
          // Rule Violation: Quarantine to excluded_records_log
          excludedCount++;
          await conn.query(
            `INSERT INTO excluded_records_log (batch_id, raw_row_no, raw_cycle_str, rule_id, exclusion_reason)
             VALUES (?, ?, ?, ?, ?)`,
            [batchId, rowNo, String(row.cycle ?? ''), validation.ruleId, validation.reason]
          );
        } else {
          // Valid Record: Insert into operation_records
          validCount++;
          const derivedStatus = StatusClassifier.classify(
            validation.data.protectiveStop,
            validation.data.gripLost
          );

          const [opResult] = await conn.query(
            `INSERT INTO operation_records (batch_id, cycle_no, recorded_at, tool_current, protective_stop, grip_lost, derived_status)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              batchId,
              validation.data.cycleNo,
              validation.data.recordedAt,
              validation.data.toolCurrent,
              validation.data.protectiveStop,
              validation.data.gripLost,
              derivedStatus
            ]
          );

          const recordId = opResult.insertId;

          // Insert 6 joint metrics (J0 to J5)
          for (let j = 0; j < 6; j++) {
            const jm = validation.data.joints[j];
            await conn.query(
              `INSERT INTO joint_metrics (record_id, joint_no, current_amp, temp_celsius, speed_rad_s)
               VALUES (?, ?, ?, ?, ?)`,
              [recordId, j, jm.current, jm.temp, jm.speed]
            );
          }
        }
      }

      // 3. Update final batch counters
      await conn.query(
        `UPDATE import_batches SET valid_rows = ?, excluded_rows = ? WHERE batch_id = ?`,
        [validCount, excludedCount, batchId]
      );

      await conn.commit();
      console.log(`[Engine 1 Ingestion] Batch ${batchId} complete: Total ${totalRows}, Valid ${validCount}, Excluded ${excludedCount}`);

      return {
        batch_id: batchId,
        total_rows: totalRows,
        valid_rows: validCount,
        excluded_rows: excludedCount
      };
    } catch (err) {
      await conn.rollback();
      console.error(`[Engine 1 Ingestion] Transaction failed, rolled back:`, err);
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Enforces Hard Rules R-01 to R-04 on a single telemetry row.
   * 
   * @param {Object} row 
   * @param {Object} limits 
   * @returns {{valid: boolean, ruleId?: string, reason?: string, data?: Object}}
   */
  validateTelemetryRow(row, limits) {
    // Hard Rule R-01: cycle_no >= 1 and not null
    const rawCycle = row.cycle ?? row.cycle_no;
    const cycleNo = Number(rawCycle);
    if (!rawCycle || isNaN(cycleNo) || !Number.isInteger(cycleNo) || cycleNo < limits.cycleMin) {
      return {
        valid: false,
        ruleId: 'R-01',
        reason: `Hard Rule R-01 Violation: cycle_no must be positive integer >= ${limits.cycleMin}, received: '${rawCycle}'`
      };
    }

    // Timestamp check
    const recordedAt = row.timestamp ? new Date(row.timestamp) : new Date();
    const formattedDate = isNaN(recordedAt.getTime())
      ? new Date().toISOString().slice(0, 19).replace('T', ' ')
      : recordedAt.toISOString().slice(0, 19).replace('T', ' ');

    // Hard Rule R-04: Robot_ProtectiveStop and grip_lost strictly in (0, 1)
    const rawPs = row.Robot_ProtectiveStop ?? row.protective_stop;
    const rawGl = row.grip_lost;

    if (rawPs === undefined || rawPs === null || rawPs === '' || isNaN(Number(rawPs)) || ![0, 1].includes(Number(rawPs))) {
      return {
        valid: false,
        ruleId: 'R-04',
        reason: `Hard Rule R-04 Violation: Robot_ProtectiveStop must be strictly 0 or 1, received: '${rawPs}'`
      };
    }

    if (rawGl === undefined || rawGl === null || rawGl === '' || isNaN(Number(rawGl)) || ![0, 1].includes(Number(rawGl))) {
      return {
        valid: false,
        ruleId: 'R-04',
        reason: `Hard Rule R-04 Violation: grip_lost must be strictly 0 or 1, received: '${rawGl}'`
      };
    }

    const protectiveStop = Number(rawPs);
    const gripLost = Number(rawGl);

    // Validate 6 Joints (J0 - J5)
    const joints = [];
    for (let j = 0; j < 6; j++) {
      const rawCurrent = row[`Current_J${j}`];
      const rawTemp = row[`Temperature_T${j}`];
      const rawSpeed = row[`Speed_J${j}`];

      const current = Number(rawCurrent);
      const temp = Number(rawTemp);
      const speed = Number(rawSpeed);

      // Hard Rule R-03: Current between 0.0A and joint_current_max (25.0A)
      if (rawCurrent === undefined || rawCurrent === null || isNaN(current) || current < 0.0 || current > limits.currentMax) {
        return {
          valid: false,
          ruleId: 'R-03',
          reason: `Hard Rule R-03 Violation: Joint J${j} current must be between 0.0A and ${limits.currentMax}A, received: '${rawCurrent}'`
        };
      }

      // Hard Rule R-02: Temp between joint_temp_min (-10.0C) and joint_temp_max (150.0C)
      if (rawTemp === undefined || rawTemp === null || isNaN(temp) || temp < limits.tempMin || temp > limits.tempMax) {
        return {
          valid: false,
          ruleId: 'R-02',
          reason: `Hard Rule R-02 Violation: Joint T${j} temperature must be between ${limits.tempMin}°C and ${limits.tempMax}°C, received: '${rawTemp}'`
        };
      }

      // Speed validation
      if (rawSpeed === undefined || rawSpeed === null || isNaN(speed)) {
        return {
          valid: false,
          ruleId: 'R-03',
          reason: `Invalid non-numeric speed for joint J${j}, received: '${rawSpeed}'`
        };
      }

      joints.push({
        joint_no: j,
        current: Number(current.toFixed(4)),
        temp: Number(temp.toFixed(2)),
        speed: Number(speed.toFixed(4))
      });
    }

    const toolCurrent = Number(Number(row.Tool_current || 0).toFixed(4));

    return {
      valid: true,
      data: {
        cycleNo,
        recordedAt: formattedDate,
        toolCurrent,
        protectiveStop,
        gripLost,
        joints
      }
    };
  }
}
