/**
 * Engine 2: Core Logic Engine
 * ReportCalculator.js
 * 
 * Implements:
 *  - FR-06 & FR-08: MIS KPI reporting calculations & period comparison
 *  - Rule R-08: Zero-Denominator Guard ('Not Applicable (N/A)')
 *  - Rule R-09: Dual-Calculation Verification (Method A vs. Method B)
 *  - Rule R-10: Soft-Rule Thermal Warning (> 85.0C amber badge)
 */

export class ReportCalculator {
  /**
   * Method A: In-Memory OOP pass through retrieved records.
   * Loops through array of operation records in JavaScript to compute
   * counts (C, F, I), percentages, joint Min/Max/Mean stats, and thermal flags.
   * 
   * @param {Array<Object>} records - Raw cycle records with associated joint metrics
   * @param {number} thermalThreshold - Threshold for Rule R-10 (default 85.0)
   * @returns {Object} Method A Calculation Results
   */
  static calculateMethodA(records, thermalThreshold = 85.0) {
    if (!Array.isArray(records)) {
      records = [];
    }

    const N = records.length;

    // Rule R-08: Zero-Denominator Guard
    if (N === 0) {
      return {
        total_eligible: 0,
        completed_count: 0,
        failed_count: 0,
        interrupted_count: 0,
        completed_pct: 'Not Applicable (N/A)',
        failed_pct: 'Not Applicable (N/A)',
        interrupted_pct: 'Not Applicable (N/A)',
        is_na: true,
        thermal_warning_count: 0,
        has_thermal_warnings: false,
        joint_aggregates: {},
        records_processed: 0
      };
    }

    let completedCount = 0;
    let failedCount = 0;
    let interruptedCount = 0;
    let thermalWarningCount = 0;

    // Joint aggregators: 0 to 5
    const jointStats = {};
    for (let j = 0; j < 6; j++) {
      jointStats[j] = {
        joint_no: j,
        min_temp: Infinity,
        max_temp: -Infinity,
        sum_temp: 0,
        min_current: Infinity,
        max_current: -Infinity,
        sum_current: 0,
        min_speed: Infinity,
        max_speed: -Infinity,
        sum_speed: 0,
        count: 0,
        thermal_warnings: 0
      };
    }

    for (let i = 0; i < N; i++) {
      const rec = records[i];
      const status = rec.derived_status;

      if (status === 'Completed') {
        completedCount++;
      } else if (status === 'Failed') {
        failedCount++;
      } else if (status === 'Interrupted') {
        interruptedCount++;
      }

      // Check joint metrics
      let cycleHasHotJoint = false;
      if (Array.isArray(rec.joints)) {
        for (let k = 0; k < rec.joints.length; k++) {
          const jm = rec.joints[k];
          const jNo = Number(jm.joint_no);
          if (jointStats[jNo]) {
            const temp = Number(jm.temp_celsius);
            const curr = Number(jm.current_amp);
            const spd = Number(jm.speed_rad_s);

            jointStats[jNo].count++;
            jointStats[jNo].sum_temp += temp;
            jointStats[jNo].sum_current += curr;
            jointStats[jNo].sum_speed += spd;

            if (temp < jointStats[jNo].min_temp) jointStats[jNo].min_temp = temp;
            if (temp > jointStats[jNo].max_temp) jointStats[jNo].max_temp = temp;

            if (curr < jointStats[jNo].min_current) jointStats[jNo].min_current = curr;
            if (curr > jointStats[jNo].max_current) jointStats[jNo].max_current = curr;

            if (spd < jointStats[jNo].min_speed) jointStats[jNo].min_speed = spd;
            if (spd > jointStats[jNo].max_speed) jointStats[jNo].max_speed = spd;

            // Rule R-10: Soft Rule Thermal Warning
            if (temp > thermalThreshold) {
              jointStats[jNo].thermal_warnings++;
              cycleHasHotJoint = true;
            }
          }
        }
      }

      if (cycleHasHotJoint) {
        thermalWarningCount++;
      }
    }

    // Compute percentages to 4 decimal precision
    const completedPct = Number(((completedCount / N) * 100).toFixed(4));
    const failedPct = Number(((failedCount / N) * 100).toFixed(4));
    const interruptedPct = Number(((interruptedCount / N) * 100).toFixed(4));

    // Format joint summary
    const formattedJoints = {};
    for (let j = 0; j < 6; j++) {
      const st = jointStats[j];
      const count = st.count || 1;
      formattedJoints[j] = {
        joint_no: j,
        min_temp: st.count > 0 ? Number(st.min_temp.toFixed(2)) : 0,
        max_temp: st.count > 0 ? Number(st.max_temp.toFixed(2)) : 0,
        mean_temp: st.count > 0 ? Number((st.sum_temp / count).toFixed(2)) : 0,
        min_current: st.count > 0 ? Number(st.min_current.toFixed(4)) : 0,
        max_current: st.count > 0 ? Number(st.max_current.toFixed(4)) : 0,
        mean_current: st.count > 0 ? Number((st.sum_current / count).toFixed(4)) : 0,
        min_speed: st.count > 0 ? Number(st.min_speed.toFixed(4)) : 0,
        max_speed: st.count > 0 ? Number(st.max_speed.toFixed(4)) : 0,
        mean_speed: st.count > 0 ? Number((st.sum_speed / count).toFixed(4)) : 0,
        thermal_warnings: st.thermal_warnings
      };
    }

    return {
      total_eligible: N,
      completed_count: completedCount,
      failed_count: failedCount,
      interrupted_count: interruptedCount,
      completed_pct: completedPct,
      failed_pct: failedPct,
      interrupted_pct: interruptedPct,
      is_na: false,
      thermal_warning_count: thermalWarningCount,
      has_thermal_warnings: thermalWarningCount > 0,
      joint_aggregates: formattedJoints,
      records_processed: N
    };
  }

  /**
   * Rule R-09: Dual-Calculation Verification & Audit Reconciler.
   * Compares Method A (JS Loop) vs Method B (SQL Aggregate).
   * 
   * @param {Object} methodA - Output from calculateMethodA
   * @param {Object} methodB - Output from SQL aggregate query
   * @param {number} tolerance - Tolerance threshold (default: 0.0001 from rule P-04)
   * @param {boolean} simulateDiscrepancy - Debug flag for viva test to deliberately inject mismatch
   * @returns {Object} Reconciliation Result
   */
  static reconcileDualCalculation(methodA, methodB, tolerance = 0.0001, simulateDiscrepancy = false) {
    if (methodA.is_na || methodB.total_eligible === 0) {
      return {
        status: 'N/A',
        badge: 'ZERO_DENOMINATOR_N/A',
        eligible_count: 0,
        method_a_pct: null,
        method_b_pct: null,
        delta: null,
        sum_check: true,
        message: 'No eligible operations found for selected range. Dual verification Not Applicable (N/A).'
      };
    }

    const pctA = Number(methodA.completed_pct);
    let pctB = Number(methodB.completed_pct);

    if (simulateDiscrepancy) {
      // Viva demonstration discrepancy injection (+0.05%)
      pctB = Number((pctB + 0.0525).toFixed(4));
    }

    const delta = Number(Math.abs(pctA - pctB).toFixed(6));
    const countA = methodA.completed_count + methodA.failed_count + methodA.interrupted_count;
    const sumCheckPassed = countA === methodA.total_eligible && methodB.total_eligible === methodA.total_eligible;
    const withinTolerance = delta < tolerance;

    const isMatch = withinTolerance && sumCheckPassed && !simulateDiscrepancy;

    return {
      status: isMatch ? 'MATCH' : 'MISMATCH',
      badge: isMatch ? 'VERIFIED_MATCH' : 'DISCREPANCY_DETECTED',
      eligible_count: methodA.total_eligible,
      method_a_pct: pctA,
      method_b_pct: pctB,
      delta: delta,
      sum_check: sumCheckPassed,
      tolerance: tolerance,
      discrepancy_simulated: simulateDiscrepancy,
      message: isMatch
        ? `Dual-calculation verified: Method A (${pctA}%) matches SQL Method B (${pctB}%) within delta ${delta} < ${tolerance}`
        : `Discrepancy detected! Method A (${pctA}%) differs from SQL Method B (${pctB}%) by delta ${delta} >= ${tolerance}`
    };
  }

  /**
   * Compares two distinct operating periods (e.g. Period A vs Period B)
   * and computes mathematical deltas (Δ).
   * 
   * @param {Object} reportA 
   * @param {Object} reportB 
   * @returns {Object} Comparison report payload
   */
  static comparePeriods(reportA, reportB) {
    const calcDelta = (valB, valA, isPercentage = false) => {
      if (typeof valB === 'string' || typeof valA === 'string') {
        return 'N/A';
      }
      const diff = Number((valB - valA).toFixed(4));
      return isPercentage ? `${diff > 0 ? '+' : ''}${diff}%` : diff;
    };

    return {
      period_a: {
        total_eligible: reportA.total_eligible,
        completed_pct: reportA.completed_pct,
        failed_pct: reportA.failed_pct,
        interrupted_pct: reportA.interrupted_pct,
        thermal_warnings: reportA.thermal_warning_count
      },
      period_b: {
        total_eligible: reportB.total_eligible,
        completed_pct: reportB.completed_pct,
        failed_pct: reportB.failed_pct,
        interrupted_pct: reportB.interrupted_pct,
        thermal_warnings: reportB.thermal_warning_count
      },
      deltas: {
        total_eligible: (reportB.total_eligible || 0) - (reportA.total_eligible || 0),
        completed_pct: calcDelta(reportB.completed_pct, reportA.completed_pct, true),
        failed_pct: calcDelta(reportB.failed_pct, reportA.failed_pct, true),
        interrupted_pct: calcDelta(reportB.interrupted_pct, reportA.interrupted_pct, true),
        thermal_warnings: (reportB.thermal_warning_count || 0) - (reportA.thermal_warning_count || 0)
      }
    };
  }
}
