/**
 * Engine 3: API & Presentation Engine
 * auditRoutes.js
 * 
 * Standardized Inter-Engine JSON Contracts I-5 & I-6:
 *  - GET /api/audit/logs (Strictly QA Auditor only)
 *  - POST /api/audit/simulate-discrepancy (Viva Demonstration Tool)
 *  - GET /api/audit/parameters
 */

import { Router } from 'express';
import { dbManager } from '../../engine1_dbms/DatabaseManager.js';
import { RecordRepository } from '../../engine1_dbms/RecordRepository.js';
import { ReportCalculator } from '../../engine2_logic/ReportCalculator.js';
import { authenticate, requireRoles } from '../middleware/authMiddleware.js';

const router = Router();
const repo = new RecordRepository(dbManager);

// GET /api/audit/logs (Strictly QA Auditor only)
router.get('/logs', authenticate, requireRoles('Auditor'), async (req, res) => {
  try {
    const audits = await repo.getVerificationAudits(50);
    const excludedRecords = await repo.getExcludedRecordsLog(100);
    const parameters = await repo.getRuleParametersList();

    return res.json({
      ok: true,
      data: {
        audits,
        excluded_records: excludedRecords,
        rule_parameters: parameters
      }
    });
  } catch (err) {
    console.error('Audit logs error:', err);
    return res.status(500).json({
      ok: false,
      code: 'AUDIT_LOG_FETCH_FAILED',
      ruleId: 'ERR-500',
      message: `Failed to retrieve audit records: ${err.message}`
    });
  }
});

// POST /api/audit/simulate-discrepancy (Viva demonstration trigger)
router.post('/simulate-discrepancy', authenticate, requireRoles('Auditor'), async (req, res) => {
  try {
    const rawRecords = await repo.getOperationRecords({ cycleStart: 1, cycleEnd: 100 });
    const methodA = ReportCalculator.calculateMethodA(rawRecords);
    const methodB = await repo.executeSqlAggregateMethodB({ cycleStart: 1, cycleEnd: 100 });

    // Intentionally inject discrepancy into reconciliation
    const simulated = ReportCalculator.reconcileDualCalculation(methodA, methodB, 0.0001, true);

    // Save discrepancy audit entry into database
    await repo.saveVerificationAudit({
      generatedBy: req.user.user_id,
      cycleStart: 1,
      cycleEnd: 100,
      eligibleCount: methodA.total_eligible,
      methodAPct: methodA.completed_pct,
      methodBPct: simulated.method_b_pct,
      delta: simulated.delta,
      status: simulated.status
    });

    return res.json({
      ok: true,
      message: 'Discrepancy successfully simulated and captured in audit trail for viva demonstration.',
      data: simulated
    });
  } catch (err) {
    console.error('Simulate discrepancy error:', err);
    return res.status(500).json({
      ok: false,
      code: 'SIMULATION_FAILED',
      ruleId: 'ERR-500',
      message: `Discrepancy simulation failed: ${err.message}`
    });
  }
});

// GET /api/audit/parameters (Accessible to Auditor and Supervisor)
router.get('/parameters', authenticate, requireRoles('Supervisor', 'Auditor'), async (req, res) => {
  try {
    const parameters = await repo.getRuleParametersList();
    return res.json({
      ok: true,
      data: parameters
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      ruleId: 'ERR-500',
      message: 'Failed to retrieve rule parameters.'
    });
  }
});

export default router;
