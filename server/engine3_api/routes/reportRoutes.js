/**
 * Engine 3: API & Presentation Engine
 * reportRoutes.js
 * 
 * Standardized Inter-Engine JSON Contracts I-3 & I-4:
 *  - GET /api/reports/summary
 *  - GET /api/reports/comparison
 *  - GET /api/reports/joints
 */

import { Router } from 'express';
import { dbManager } from '../../engine1_dbms/DatabaseManager.js';
import { RecordRepository } from '../../engine1_dbms/RecordRepository.js';
import { ReportCalculator } from '../../engine2_logic/ReportCalculator.js';
import { MergeSorter } from '../../engine2_logic/MergeSorter.js';
import { authenticate, requireRoles } from '../middleware/authMiddleware.js';

const router = Router();
const repo = new RecordRepository(dbManager);

// GET /api/reports/summary (Accessible to all authenticated users; Supervisor & Auditor detailed access)
router.get('/summary', authenticate, async (req, res) => {
  try {
    const {
      cycle_start,
      cycle_end,
      joint_no,
      status_filter,
      sort_key = 'cycle_no',
      sort_dir = 'asc'
    } = req.query;

    const cycleStart = cycle_start ? Number(cycle_start) : undefined;
    const cycleEnd = cycle_end ? Number(cycle_end) : undefined;
    const statusFilter = status_filter || 'ALL';

    // 1. Engine 1: Retrieve raw records without sorting or KPI computation
    const rawRecords = await repo.getOperationRecords({
      cycleStart,
      cycleEnd,
      statusFilter
    });

    // 2. Engine 2: Method A (In-Memory OOP pass)
    const ruleParams = await dbManager.getRuleParameters();
    const thermalThreshold = ruleParams.high_temp_warning ? ruleParams.high_temp_warning.value : 85.0;
    const tolerance = ruleParams.dual_math_tolerance ? ruleParams.dual_math_tolerance.value : 0.0001;

    const methodA = ReportCalculator.calculateMethodA(rawRecords, thermalThreshold);

    // 3. Engine 1: Method B (Independent SQL GROUP BY & Aggregate query)
    const methodB = await repo.executeSqlAggregateMethodB({
      cycleStart,
      cycleEnd,
      statusFilter
    });

    // 4. Engine 2: Dual-Calculation Verification & Reconciliation
    const dualVerification = ReportCalculator.reconcileDualCalculation(methodA, methodB, tolerance);

    // Log to verification_audits if there are eligible records
    if (rawRecords.length > 0) {
      try {
        await repo.saveVerificationAudit({
          generatedBy: req.user.user_id,
          cycleStart: cycleStart || 1,
          cycleEnd: cycleEnd || 999999,
          eligibleCount: methodA.total_eligible,
          methodAPct: methodA.completed_pct === 'Not Applicable (N/A)' ? null : methodA.completed_pct,
          methodBPct: methodB.completed_pct === 'Not Applicable (N/A)' ? null : methodB.completed_pct,
          delta: dualVerification.delta,
          status: dualVerification.status
        });
      } catch (auditErr) {
        console.warn('Failed to record verification audit row:', auditErr.message);
      }
    }

    // 5. Engine 2: Hand-Built O(n log n) Merge Sort (NO Array.prototype.sort)
    const sortedRecords = MergeSorter.mergeSortRecords(rawRecords, sort_key, sort_dir);

    // 6. Construct Chart.js Datasets
    const charts = buildChartDatasets(sortedRecords, methodA, joint_no);

    return res.json({
      ok: true,
      data: {
        filter_meta: {
          cycle_start: cycleStart,
          cycle_end: cycleEnd,
          status_filter: statusFilter,
          sort_key,
          sort_dir
        },
        kpis: {
          total_eligible: methodA.total_eligible,
          completed_count: methodA.completed_count,
          failed_count: methodA.failed_count,
          interrupted_count: methodA.interrupted_count,
          completed_pct: methodA.completed_pct,
          failed_pct: methodA.failed_pct,
          interrupted_pct: methodA.interrupted_pct,
          is_na: methodA.is_na,
          thermal_warning_count: methodA.thermal_warning_count,
          has_thermal_warnings: methodA.has_thermal_warnings
        },
        dual_verification: dualVerification,
        joint_aggregates: methodA.joint_aggregates,
        charts,
        records_count: sortedRecords.length,
        records: sortedRecords.slice(0, 200) // Return first 200 sorted rows for snappy UI table
      }
    });
  } catch (err) {
    console.error('Report summary error:', err);
    return res.status(500).json({
      ok: false,
      code: 'REPORT_CALCULATION_FAILED',
      ruleId: 'ERR-500',
      message: `Failed to compute performance report: ${err.message}`
    });
  }
});

// GET /api/reports/comparison (Supervisor & Auditor only)
router.get('/comparison', authenticate, requireRoles('Supervisor', 'Auditor'), async (req, res) => {
  try {
    const { periodA_start, periodA_end, periodB_start, periodB_end } = req.query;

    const pAStart = periodA_start ? Number(periodA_start) : 1;
    const pAEnd = periodA_end ? Number(periodA_end) : 250;
    const pBStart = periodB_start ? Number(periodB_start) : 251;
    const pBEnd = periodB_end ? Number(periodB_end) : 500;

    const recordsA = await repo.getOperationRecords({ cycleStart: pAStart, cycleEnd: pAEnd });
    const recordsB = await repo.getOperationRecords({ cycleStart: pBStart, cycleEnd: pBEnd });

    const reportA = ReportCalculator.calculateMethodA(recordsA);
    const reportB = ReportCalculator.calculateMethodA(recordsB);

    const comparison = ReportCalculator.comparePeriods(reportA, reportB);

    return res.json({
      ok: true,
      data: {
        meta: {
          period_a: { start: pAStart, end: pAEnd },
          period_b: { start: pBStart, end: pBEnd }
        },
        comparison
      }
    });
  } catch (err) {
    console.error('Comparison report error:', err);
    return res.status(500).json({
      ok: false,
      code: 'COMPARISON_FAILED',
      ruleId: 'ERR-500',
      message: `Failed to compute comparison: ${err.message}`
    });
  }
});

/**
 * Builds Chart.js datasets for the 3 visual graphics:
 *  1. Stacked/Grouped Bar: Completed vs Failed vs Interrupted across cycle buckets
 *  2. Multi-Line Chart: Joint Temperature & Current trends across cycles
 *  3. Grouped Bar: Joint-to-Joint (J0 to J5) Min, Mean, Max comparison
 */
function buildChartDatasets(records, methodA, selectedJointNo) {
  // Chart 1: Status Distribution in Buckets of cycles
  const bucketSize = records.length > 100 ? 50 : records.length > 30 ? 10 : 5;
  const buckets = {};

  for (const r of records) {
    const bucketIdx = Math.floor((r.cycle_no - 1) / bucketSize);
    const label = `C${bucketIdx * bucketSize + 1}-C${(bucketIdx + 1) * bucketSize}`;
    if (!buckets[label]) {
      buckets[label] = { completed: 0, failed: 0, interrupted: 0 };
    }
    if (r.derived_status === 'Completed') buckets[label].completed++;
    else if (r.derived_status === 'Failed') buckets[label].failed++;
    else if (r.derived_status === 'Interrupted') buckets[label].interrupted++;
  }

  const chart1Labels = Object.keys(buckets);
  const chart1 = {
    labels: chart1Labels,
    datasets: [
      {
        label: 'Completed',
        borderColor: '#0d6efd', // Matches Current Blue
        backgroundColor: 'rgba(13, 110, 253, 0.25)',
        borderWidth: 1.5,
        data: chart1Labels.map(l => buckets[l].completed)
      },
      {
        label: 'Failed (Grip Lost)',
        borderColor: '#fd7e14', // Matches Temp Amber/Orange
        backgroundColor: 'rgba(253, 126, 20, 0.25)',
        borderWidth: 1.5,
        data: chart1Labels.map(l => buckets[l].failed)
      },
      {
        label: 'Interrupted (Protective Stop)',
        borderColor: '#0dcaf0', // Complementary Cyan
        backgroundColor: 'rgba(13, 202, 240, 0.25)',
        borderWidth: 1.5,
        data: chart1Labels.map(l => buckets[l].interrupted)
      }
    ]
  };

  // Chart 2: Telemetry Trends for selected Joint or J0
  const targetJoint = selectedJointNo !== undefined && selectedJointNo !== null && selectedJointNo !== ''
    ? Number(selectedJointNo)
    : 0;

  // Take chronological sample of records (up to 50 points)
  const sortedByCycle = MergeSorter.mergeSortRecords(records, 'cycle_no', 'asc');
  const step = Math.max(1, Math.floor(sortedByCycle.length / 50));
  const trendSamples = sortedByCycle.filter((_, idx) => idx % step === 0);

  const chart2 = {
    labels: trendSamples.map(r => `C-${r.cycle_no}`),
    datasets: [
      {
        label: `Joint J${targetJoint} Temp (°C)`,
        borderColor: '#fd7e14', // Amber/Orange
        backgroundColor: 'rgba(253, 126, 20, 0.15)',
        yAxisID: 'yTemp',
        data: trendSamples.map(r => {
          const jm = (r.joints || []).find(j => j.joint_no === targetJoint);
          return jm ? jm.temp_celsius : null;
        }),
        tension: 0.3
      },
      {
        label: `Joint J${targetJoint} Current (A)`,
        borderColor: '#0d6efd', // Blue
        backgroundColor: 'rgba(13, 110, 253, 0.15)',
        yAxisID: 'yCurrent',
        data: trendSamples.map(r => {
          const jm = (r.joints || []).find(j => j.joint_no === targetJoint);
          return jm ? jm.current_amp : null;
        }),
        tension: 0.3
      }
    ]
  };

  // Chart 3: Joint-to-Joint (J0-J5) Min, Mean, Max Comparison
  const jointLabels = ['J0 (Base)', 'J1 (Shoulder)', 'J2 (Elbow)', 'J3 (Wrist 1)', 'J4 (Wrist 2)', 'J5 (Wrist 3)'];
  const jAgg = methodA.joint_aggregates || {};

  const chart3 = {
    labels: jointLabels,
    datasets: [
      {
        label: 'Min Temp (°C)',
        backgroundColor: '#6c757d',
        data: [0, 1, 2, 3, 4, 5].map(j => (jAgg[j] ? jAgg[j].min_temp : 0))
      },
      {
        label: 'Mean Temp (°C)',
        backgroundColor: '#0dcaf0',
        data: [0, 1, 2, 3, 4, 5].map(j => (jAgg[j] ? jAgg[j].mean_temp : 0))
      },
      {
        label: 'Max Temp (°C)',
        backgroundColor: '#d63384',
        data: [0, 1, 2, 3, 4, 5].map(j => (jAgg[j] ? jAgg[j].max_temp : 0))
      }
    ]
  };

  return { chart1, chart2, chart3 };
}

export default router;
