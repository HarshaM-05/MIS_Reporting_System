/**
 * Engine 4: Automated Testing & Verification Suite
 * tests/boundary_and_engines.test.js
 * 
 * Gate 1 Boundary Value Analysis (BVA) & Inter-Engine Contract Tests:
 *  - R-01 Cycle ID Boundaries (0 vs 1)
 *  - R-02 Joint Temperature Boundaries (-10.1C, -10.0C, 150.0C, 150.1C)
 *  - R-03 Joint Current Boundaries (-0.01A, 0.00A, 25.00A, 25.01A)
 *  - R-04 Binary Flag Boundaries (protective_stop, grip_lost)
 *  - R-05 Status Precedence (protective_stop=1 AND grip_lost=1 -> 'Interrupted')
 *  - R-08 Zero-Denominator Guard (N = 0 -> 'Not Applicable (N/A)')
 *  - FR-07 Hand-Built O(n log n) Merge Sort Verification (Zero Array.prototype.sort calls)
 *  - R-09 Dual-Calculation Verification (Method A vs. Method B & Discrepancy Detection)
 *  - R-10 Soft Rule Thermal Warning (> 85.0C badge)
 */

import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { StatusClassifier } from '../server/engine2_logic/StatusClassifier.js';
import { MergeSorter } from '../server/engine2_logic/MergeSorter.js';
import { ReportCalculator } from '../server/engine2_logic/ReportCalculator.js';
import { BatchIngestionService } from '../server/engine1_dbms/BatchIngestionService.js';

describe('Gate 1 Boundary Value Analysis: Status Classifier (Rules R-04, R-05, R-06, R-07)', () => {
  it('R-05 Precedence: protective_stop=1 and grip_lost=1 MUST classify as Interrupted', () => {
    const status = StatusClassifier.classify(1, 1);
    expect(status).toBe('Interrupted');
  });

  it('R-05 Protective Stop: protective_stop=1 and grip_lost=0 MUST classify as Interrupted', () => {
    const status = StatusClassifier.classify(1, 0);
    expect(status).toBe('Interrupted');
  });

  it('R-06 Grip Loss: protective_stop=0 and grip_lost=1 MUST classify as Failed', () => {
    const status = StatusClassifier.classify(0, 1);
    expect(status).toBe('Failed');
  });

  it('R-07 Nominal: protective_stop=0 and grip_lost=0 MUST classify as Completed', () => {
    const status = StatusClassifier.classify(0, 0);
    expect(status).toBe('Completed');
  });

  it('R-04 Binary Constraint: Non-binary protective_stop throws R-04 violation', () => {
    expect(() => StatusClassifier.classify(2, 0)).toThrow(/Rule R-04 Violation/);
    expect(() => StatusClassifier.classify(-1, 0)).toThrow(/Rule R-04 Violation/);
    expect(() => StatusClassifier.classify('INVALID', 0)).toThrow(/Rule R-04 Violation/);
  });

  it('R-04 Binary Constraint: Non-binary grip_lost throws R-04 violation', () => {
    expect(() => StatusClassifier.classify(0, 3)).toThrow(/Rule R-04 Violation/);
    expect(() => StatusClassifier.classify(0, null)).toThrow(/Rule R-04 Violation/);
  });
});

describe('Gate 1 Boundary Value Analysis: Ingestion Limits (Rules R-01, R-02, R-03)', () => {
  const service = new BatchIngestionService(null);
  const limits = { tempMin: -10.0, tempMax: 150.0, currentMax: 25.0, cycleMin: 1 };

  function createValidRow() {
    const row = {
      cycle: 1,
      timestamp: '2026-11-18 10:00:00',
      Robot_ProtectiveStop: 0,
      grip_lost: 0,
      Tool_current: 0.5
    };
    for (let j = 0; j < 6; j++) {
      row[`Current_J${j}`] = 5.0;
      row[`Temperature_T${j}`] = 45.0;
      row[`Speed_J${j}`] = 1.0;
    }
    return row;
  }

  // R-01 Boundaries
  it('R-01 Boundary: cycle=0 MUST be rejected', () => {
    const row = createValidRow();
    row.cycle = 0;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(false);
    expect(res.ruleId).toBe('R-01');
  });

  it('R-01 Boundary: cycle=1 MUST be accepted', () => {
    const row = createValidRow();
    row.cycle = 1;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(true);
  });

  // R-02 Temperature Boundaries
  it('R-02 Boundary: temp=-10.1C MUST be quarantined', () => {
    const row = createValidRow();
    row.Temperature_T0 = -10.1;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(false);
    expect(res.ruleId).toBe('R-02');
  });

  it('R-02 Boundary: temp=-10.0C MUST be accepted', () => {
    const row = createValidRow();
    row.Temperature_T0 = -10.0;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(true);
  });

  it('R-02 Boundary: temp=150.0C MUST be accepted', () => {
    const row = createValidRow();
    row.Temperature_T2 = 150.0;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(true);
  });

  it('R-02 Boundary: temp=150.1C MUST be quarantined', () => {
    const row = createValidRow();
    row.Temperature_T2 = 150.1;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(false);
    expect(res.ruleId).toBe('R-02');
  });

  // R-03 Current Boundaries
  it('R-03 Boundary: current=-0.01A MUST be quarantined', () => {
    const row = createValidRow();
    row.Current_J1 = -0.01;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(false);
    expect(res.ruleId).toBe('R-03');
  });

  it('R-03 Boundary: current=0.00A MUST be accepted', () => {
    const row = createValidRow();
    row.Current_J1 = 0.00;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(true);
  });

  it('R-03 Boundary: current=25.00A MUST be accepted', () => {
    const row = createValidRow();
    row.Current_J3 = 25.00;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(true);
  });

  it('R-03 Boundary: current=25.01A MUST be quarantined', () => {
    const row = createValidRow();
    row.Current_J3 = 25.01;
    const res = service.validateTelemetryRow(row, limits);
    expect(res.valid).toBe(false);
    expect(res.ruleId).toBe('R-03');
  });
});

describe('Engine 2 FR-07: Hand-Built Merge Sort Algorithm', () => {
  it('Sorts records in O(n log n) strictly WITHOUT calling Array.prototype.sort', () => {
    // Spy on Array.prototype.sort to guarantee zero usage
    const sortSpy = jest.spyOn(Array.prototype, 'sort');

    const unsorted = [
      { cycle_no: 42, peak_temp: 55.2, peak_current: 4.1 },
      { cycle_no: 7, peak_temp: 88.4, peak_current: 9.8 },
      { cycle_no: 105, peak_temp: 34.1, peak_current: 2.3 },
      { cycle_no: 1, peak_temp: 62.0, peak_current: 5.5 },
      { cycle_no: 23, peak_temp: 95.1, peak_current: 12.0 }
    ];

    // Ascending by cycle_no
    const sortedByCycleAsc = MergeSorter.mergeSortRecords(unsorted, 'cycle_no', 'asc');
    expect(sortedByCycleAsc.map(r => r.cycle_no)).toEqual([1, 7, 23, 42, 105]);

    // Descending by peak_temp
    const sortedByTempDesc = MergeSorter.mergeSortRecords(unsorted, 'peak_temp', 'desc');
    expect(sortedByTempDesc.map(r => r.cycle_no)).toEqual([23, 7, 1, 42, 105]);

    // Descending by peak_current
    const sortedByCurrDesc = MergeSorter.mergeSortRecords(unsorted, 'peak_current', 'desc');
    expect(sortedByCurrDesc.map(r => r.cycle_no)).toEqual([23, 7, 1, 42, 105]);

    // Verify Array.prototype.sort was NEVER invoked
    expect(sortSpy).not.toHaveBeenCalled();
    sortSpy.mockRestore();
  });
});

describe('Engine 2 Rule R-08: Zero-Denominator Guard', () => {
  it('Returns "Not Applicable (N/A)" for empty filter range without dividing by zero', () => {
    const emptyRecords = [];
    const result = ReportCalculator.calculateMethodA(emptyRecords);

    expect(result.total_eligible).toBe(0);
    expect(result.completed_pct).toBe('Not Applicable (N/A)');
    expect(result.failed_pct).toBe('Not Applicable (N/A)');
    expect(result.interrupted_pct).toBe('Not Applicable (N/A)');
    expect(result.is_na).toBe(true);
  });
});

describe('Engine 2 Rule R-09: Dual-Calculation Verification Reconciler', () => {
  it('Passes with VERIFIED_MATCH when delta < 0.0001 and sum conservation holds', () => {
    const methodA = {
      total_eligible: 100,
      completed_count: 85,
      failed_count: 10,
      interrupted_count: 5,
      completed_pct: 85.0000,
      is_na: false
    };

    const methodB = {
      total_eligible: 100,
      completed_count: 85,
      failed_count: 10,
      interrupted_count: 5,
      completed_pct: 85.0000,
      is_na: false
    };

    const reconciliation = ReportCalculator.reconcileDualCalculation(methodA, methodB, 0.0001);
    expect(reconciliation.status).toBe('MATCH');
    expect(reconciliation.badge).toBe('VERIFIED_MATCH');
    expect(reconciliation.delta).toBeLessThan(0.0001);
  });

  it('Fails with DISCREPANCY_DETECTED when delta >= 0.0001 (e.g., 0.0002)', () => {
    const methodA = {
      total_eligible: 100,
      completed_count: 85,
      failed_count: 10,
      interrupted_count: 5,
      completed_pct: 85.0000,
      is_na: false
    };

    const methodB = {
      total_eligible: 100,
      completed_count: 85,
      failed_count: 10,
      interrupted_count: 5,
      completed_pct: 85.0002, // 0.0002 difference
      is_na: false
    };

    const reconciliation = ReportCalculator.reconcileDualCalculation(methodA, methodB, 0.0001);
    expect(reconciliation.status).toBe('MISMATCH');
    expect(reconciliation.badge).toBe('DISCREPANCY_DETECTED');
    expect(reconciliation.delta).toBe(0.0002);
  });
});

describe('Engine 2 Rule R-10: Soft Rule Thermal Warning', () => {
  it('Flags cycle with amber thermal warning when joint temp > 85.0C without rejecting record', () => {
    const hotRecord = {
      record_id: 1,
      cycle_no: 1,
      derived_status: 'Completed',
      joints: [
        { joint_no: 0, temp_celsius: 86.5, current_amp: 2.1, speed_rad_s: 0.5 },
        { joint_no: 1, temp_celsius: 50.0, current_amp: 4.2, speed_rad_s: 0.8 },
        { joint_no: 2, temp_celsius: 45.0, current_amp: 3.1, speed_rad_s: 0.4 },
        { joint_no: 3, temp_celsius: 40.0, current_amp: 1.5, speed_rad_s: 1.1 },
        { joint_no: 4, temp_celsius: 35.0, current_amp: 1.0, speed_rad_s: 0.2 },
        { joint_no: 5, temp_celsius: 30.0, current_amp: 0.8, speed_rad_s: 0.1 }
      ]
    };

    const result = ReportCalculator.calculateMethodA([hotRecord], 85.0);
    expect(result.thermal_warning_count).toBe(1);
    expect(result.has_thermal_warnings).toBe(true);
    expect(result.joint_aggregates[0].thermal_warnings).toBe(1);
    expect(result.completed_pct).toBe(100.0);
  });
});
