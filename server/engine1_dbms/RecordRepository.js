/**
 * Engine 1: Database Management System (DBMS)
 * RecordRepository.js
 * 
 * Data Access Layer for raw records, batches, manual telemetry entry,
 * SQL Method B aggregate queries, and audit logs.
 * 
 * STRICT ENGINE 1 CONSTRAINT:
 * Never sorts data or calculates KPIs.
 */

import { StatusClassifier } from '../engine2_logic/StatusClassifier.js';

export class RecordRepository {
  /**
   * @param {import('./DatabaseManager.js').DatabaseManager} dbManager
   */
  constructor(dbManager) {
    this.db = dbManager;
  }

  /**
   * Fetches raw operation records and their associated joint metrics.
   * Does NOT sort records or calculate KPIs.
   */
  async getOperationRecords({ cycleStart, cycleEnd, statusFilter } = {}) {
    let sql = `
      SELECT 
        r.record_id,
        r.batch_id,
        r.cycle_no,
        r.recorded_at,
        r.tool_current,
        r.protective_stop,
        r.grip_lost,
        r.derived_status
      FROM operation_records r
      WHERE 1=1
    `;
    const params = [];

    if (cycleStart !== undefined && cycleStart !== null && cycleStart !== '') {
      sql += ` AND r.cycle_no >= ?`;
      params.push(Number(cycleStart));
    }
    if (cycleEnd !== undefined && cycleEnd !== null && cycleEnd !== '') {
      sql += ` AND r.cycle_no <= ?`;
      params.push(Number(cycleEnd));
    }
    if (statusFilter && statusFilter !== 'ALL') {
      sql += ` AND r.derived_status = ?`;
      params.push(statusFilter);
    }

    const records = await this.db.query(sql, params);

    if (records.length === 0) {
      return [];
    }

    // Attach joint metrics for each record
    const recordIds = records.map(r => r.record_id);
    // In batches if large
    const metricsMap = {};
    for (let i = 0; i < recordIds.length; i += 500) {
      const slice = recordIds.slice(i, i + 500);
      const placeholders = slice.map(() => '?').join(',');
      const metricsSql = `
        SELECT record_id, joint_no, current_amp, temp_celsius, speed_rad_s
        FROM joint_metrics
        WHERE record_id IN (${placeholders})
      `;
      const metricsRows = await this.db.query(metricsSql, slice);
      for (const m of metricsRows) {
        if (!metricsMap[m.record_id]) metricsMap[m.record_id] = [];
        metricsMap[m.record_id].push(m);
      }
    }

    for (const r of records) {
      r.joints = metricsMap[r.record_id] || [];
      // Calculate max joint values on record object for downstream sorter convenience
      let maxTemp = -Infinity;
      let maxCurr = -Infinity;
      for (const jm of r.joints) {
        if (Number(jm.temp_celsius) > maxTemp) maxTemp = Number(jm.temp_celsius);
        if (Number(jm.current_amp) > maxCurr) maxCurr = Number(jm.current_amp);
      }
      r.peak_temp = maxTemp === -Infinity ? 0 : maxTemp;
      r.peak_current = maxCurr === -Infinity ? 0 : maxCurr;
    }

    return records;
  }

  /**
   * Method B: Independent SQL Aggregate calculation executed directly by the DBMS engine.
   * Uses independent SQL GROUP BY, COUNT, and AVG/MIN/MAX to determine operational metrics.
   */
  async executeSqlAggregateMethodB({ cycleStart, cycleEnd, statusFilter } = {}) {
    let whereClause = 'WHERE 1=1';
    const params = [];

    if (cycleStart !== undefined && cycleStart !== null && cycleStart !== '') {
      whereClause += ` AND r.cycle_no >= ?`;
      params.push(Number(cycleStart));
    }
    if (cycleEnd !== undefined && cycleEnd !== null && cycleEnd !== '') {
      whereClause += ` AND r.cycle_no <= ?`;
      params.push(Number(cycleEnd));
    }
    if (statusFilter && statusFilter !== 'ALL') {
      whereClause += ` AND r.derived_status = ?`;
      params.push(statusFilter);
    }

    // 1. Independent Status Aggregations
    const statusSql = `
      SELECT 
        r.derived_status,
        COUNT(*) AS count_val
      FROM operation_records r
      ${whereClause}
      GROUP BY r.derived_status
    `;

    const statusRows = await this.db.query(statusSql, params);

    let totalEligible = 0;
    let completedCount = 0;
    let failedCount = 0;
    let interruptedCount = 0;

    for (const row of statusRows) {
      const c = Number(row.count_val);
      totalEligible += c;
      if (row.derived_status === 'Completed') completedCount = c;
      else if (row.derived_status === 'Failed') failedCount = c;
      else if (row.derived_status === 'Interrupted') interruptedCount = c;
    }

    // Rule R-08: Zero-Denominator check on SQL side
    if (totalEligible === 0) {
      return {
        total_eligible: 0,
        completed_count: 0,
        failed_count: 0,
        interrupted_count: 0,
        completed_pct: 'Not Applicable (N/A)',
        failed_pct: 'Not Applicable (N/A)',
        interrupted_pct: 'Not Applicable (N/A)',
        is_na: true,
        joint_aggregates: {}
      };
    }

    const completedPct = Number(((completedCount / totalEligible) * 100).toFixed(4));
    const failedPct = Number(((failedCount / totalEligible) * 100).toFixed(4));
    const interruptedPct = Number(((interruptedCount / totalEligible) * 100).toFixed(4));

    // 2. Independent Joint Aggregates via SQL
    const jointSql = `
      SELECT 
        jm.joint_no,
        MIN(jm.temp_celsius) AS min_temp,
        MAX(jm.temp_celsius) AS max_temp,
        AVG(jm.temp_celsius) AS mean_temp,
        MIN(jm.current_amp) AS min_current,
        MAX(jm.current_amp) AS max_current,
        AVG(jm.current_amp) AS mean_current,
        MIN(jm.speed_rad_s) AS min_speed,
        MAX(jm.speed_rad_s) AS max_speed,
        AVG(jm.speed_rad_s) AS mean_speed,
        COUNT(CASE WHEN jm.temp_celsius > 85.0 THEN 1 END) AS thermal_warnings
      FROM joint_metrics jm
      JOIN operation_records r ON jm.record_id = r.record_id
      ${whereClause}
      GROUP BY jm.joint_no
      ORDER BY jm.joint_no ASC
    `;

    const jointRows = await this.db.query(jointSql, params);
    const jointMap = {};
    for (const j of jointRows) {
      jointMap[j.joint_no] = {
        joint_no: j.joint_no,
        min_temp: Number(Number(j.min_temp).toFixed(2)),
        max_temp: Number(Number(j.max_temp).toFixed(2)),
        mean_temp: Number(Number(j.mean_temp).toFixed(2)),
        min_current: Number(Number(j.min_current).toFixed(4)),
        max_current: Number(Number(j.max_current).toFixed(4)),
        mean_current: Number(Number(j.mean_current).toFixed(4)),
        min_speed: Number(Number(j.min_speed).toFixed(4)),
        max_speed: Number(Number(j.max_speed).toFixed(4)),
        mean_speed: Number(Number(j.mean_speed).toFixed(4)),
        thermal_warnings: Number(j.thermal_warnings || 0)
      };
    }

    return {
      total_eligible: totalEligible,
      completed_count: completedCount,
      failed_count: failedCount,
      interrupted_count: interruptedCount,
      completed_pct: completedPct,
      failed_pct: failedPct,
      interrupted_pct: interruptedPct,
      is_na: false,
      joint_aggregates: jointMap
    };
  }

  /**
   * Inserts a manual cycle telemetry record within an ACID transaction.
   */
  async insertManualRecord(data, userId) {
    const conn = await this.db.getConnection();
    try {
      await conn.beginTransaction();

      // Ensure a default manual batch exists or create one
      const [batches] = await conn.query(
        `SELECT batch_id FROM import_batches WHERE source_filename = 'manual_operator_entry' LIMIT 1`
      );

      let batchId;
      if (batches && batches.length > 0) {
        batchId = batches[0].batch_id;
      } else {
        const [res] = await conn.query(
          `INSERT INTO import_batches (uploaded_by, source_filename, total_rows, valid_rows, excluded_rows)
           VALUES (?, 'manual_operator_entry', 0, 0, 0)`,
          [userId]
        );
        batchId = res.insertId;
      }

      const derivedStatus = StatusClassifier.classify(data.protectiveStop, data.gripLost);

      const [recRes] = await conn.query(
        `INSERT INTO operation_records (batch_id, cycle_no, recorded_at, tool_current, protective_stop, grip_lost, derived_status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          batchId,
          data.cycleNo,
          data.recordedAt || new Date().toISOString().slice(0, 19).replace('T', ' '),
          data.toolCurrent || 0,
          data.protectiveStop,
          data.gripLost,
          derivedStatus
        ]
      );

      const recordId = recRes.insertId;

      for (let j = 0; j < 6; j++) {
        const jm = data.joints[j];
        await conn.query(
          `INSERT INTO joint_metrics (record_id, joint_no, current_amp, temp_celsius, speed_rad_s)
           VALUES (?, ?, ?, ?, ?)`,
          [recordId, j, jm.current, jm.temp, jm.speed]
        );
      }

      await conn.query(
        `UPDATE import_batches SET total_rows = total_rows + 1, valid_rows = valid_rows + 1 WHERE batch_id = ?`,
        [batchId]
      );

      await conn.commit();
      return { record_id: recordId, cycle_no: data.cycleNo, derived_status: derivedStatus };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Saves a dual verification audit entry.
   */
  async saveVerificationAudit({ generatedBy, cycleStart, cycleEnd, eligibleCount, methodAPct, methodBPct, delta, status }) {
    return await this.db.query(
      `INSERT INTO verification_audits 
        (generated_by, cycle_start, cycle_end, eligible_count, method_a_pct, method_b_pct, delta, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [generatedBy, cycleStart, cycleEnd, eligibleCount, methodAPct, methodBPct, delta, status]
    );
  }

  /**
   * Retrieves verification audit history.
   */
  async getVerificationAudits(limit = 50) {
    return await this.db.query(
      `SELECT a.*, u.full_name AS auditor_name, u.email AS auditor_email
       FROM verification_audits a
       LEFT JOIN users u ON a.generated_by = u.user_id
       ORDER BY a.audited_at DESC
       LIMIT ?`,
      [limit]
    );
  }

  /**
   * Retrieves quarantined excluded records log.
   */
  async getExcludedRecordsLog(limit = 100) {
    return await this.db.query(
      `SELECT e.*, b.source_filename
       FROM excluded_records_log e
       JOIN import_batches b ON e.batch_id = b.batch_id
       ORDER BY e.logged_at DESC, e.exclusion_id DESC
       LIMIT ?`,
      [limit]
    );
  }

  /**
   * Retrieves active rule parameters.
   */
  async getRuleParametersList() {
    return await this.db.query(`
      SELECT param_id, rule_id, param_key, param_value, unit, valid_from, valid_to
      FROM rule_parameters
      ORDER BY param_id ASC
    `);
  }

  /**
   * User repository queries
   */
  async getUserByEmail(email) {
    const rows = await this.db.query(`SELECT * FROM users WHERE email = ? LIMIT 1`, [email.toLowerCase().trim()]);
    return rows[0] || null;
  }

  async getUserById(userId) {
    const rows = await this.db.query(`SELECT user_id, full_name, email, role, created_at FROM users WHERE user_id = ? LIMIT 1`, [userId]);
    return rows[0] || null;
  }

  async createUser({ fullName, email, passwordHash, role }) {
    const result = await this.db.query(
      `INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)`,
      [fullName, email.toLowerCase().trim(), passwordHash, role]
    );
    return result.insertId;
  }
}
