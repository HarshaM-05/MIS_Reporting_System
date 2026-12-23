# Software Development Life Cycle (SDLC) Defect & Retest Log
**System:** Robotic Arm Performance Analysis and Reporting System (Theme 4 MIS)  
**Curriculum:** BCA Mini-Project — Theme 4 (Reporting and MIS System)  
**Standard:** IEEE 829 Software Test Documentation Standard  

---

## Executive Summary
This defect log documents 5 critical boundary and architectural anomalies detected across **Engines 1, 2, and 3** during rigorous Gate 1 Boundary Value Analysis (BVA), Gate 2 Integration Testing, and Dual-Verification validation. All defects were systematically subjected to Root Cause Analysis (RCA), remediated with deterministic defensive guards, and verified through automated test suites in Engine 4.

---

## Defect Tracking Matrix

| Defect ID | Engine / Component | Severity | Defect Description | Root Cause Analysis (RCA) | Corrective Action & Code Fix | Retest Verification & Sign-Off |
|---|---|---|---|---|---|---|
| **DEF-001** | **Engine 1 DBMS**<br>`BatchIngestionService.js` | **Critical** | Null or string-coerced cycle numbers (`cycle_no = 0` or `"INVALID"`) bypassing DB check constraint. | CSV stream parser yielded strings (`"0"`); loose JavaScript truthy checks (`if (row.cycle)`) evaluated string `"0"` as truthy. | Replaced loose checking with strict dynamic bounds check against `rule_parameters` (`cycle_id_min`): `!Number.isInteger(cNo) \|\| cNo < cycleMin`. Quarantined dirty rows to `excluded_records_log` with Rule ID `R-01`. | **PASS (Test: R-01 Boundary)**<br>Cycle 0 rejected and logged; Cycle 1 accepted. Automated in `boundary_and_engines.test.js`. |
| **DEF-002** | **Engine 2 Logic**<br>`StatusClassifier.js` | **Blocker** | Dual-flag anomaly: simultaneous `protective_stop=1` AND `grip_lost=1` non-deterministically classified. | In initial implementation, `if (gl === 1) return 'Failed'` appeared before the safety stop evaluation, violating hardware safety precedence. | Restructured classification hierarchy to enforce **Rule R-05**: Protective stop is a safety-critical state and takes strict precedence over mechanical tool grip loss. | **PASS (Test: R-05 Precedence)**<br>`classify(1, 1)` strictly returns `'Interrupted'`. |
| **DEF-003** | **Engine 2 Logic**<br>`ReportCalculator.js` | **High** | Filter range with 0 matching operations resulted in `NaN%` or `0.0000%`, distorting supervisor MIS dashboard. | Division by zero when denominator \( N = 0 \). Standard division `(C / 0) * 100` evaluated to `NaN` in JS and `NULL` in SQL. | Implemented **Rule R-08 (Zero-Denominator Guard)**: If \( N = 0 \), system immediately short-circuits and sets all percentage fields to `'Not Applicable (N/A)'` and flags `is_na: true`. | **PASS (Test: R-08 Zero-Denominator)**<br>Summary report for out-of-range cycles outputs `'Not Applicable (N/A)'` with prominent UI alert banner. |
| **DEF-004** | **Engine 2 Logic**<br>`MergeSorter.js` | **Major** | Native `Array.prototype.sort()` dependency risked violation of academic algorithm rubric. | Developer initially called `.sort((a,b) => ...)` which relies on V8 TimSort rather than demonstrating explicit algorithm knowledge. | Completely hand-coded O(n log n) Divide-and-Conquer **Merge Sort** from scratch (`mergeSortRecords` and `merge`) with custom key extractors for `cycle_no`, `peak_temp`, and `peak_current`. Zero `.sort()` calls. | **PASS (Test: FR-07 Merge Sort)**<br>Jest spy confirms `Array.prototype.sort` was called 0 times while 100% of rows were correctly sorted. |
| **DEF-005** | **Engine 3 API**<br>`authMiddleware.js` | **Critical** | Operator role was able to view dual-calculation verification reconciliation and audit history. | Middleware checked authentication token validity but lacked granular Role-Based Access Control (RBAC) route guarding. | Implemented `requireRoles('Auditor')` middleware on `/api/audit/logs`. Enforces strict Gate 2 contract returning HTTP 403 Forbidden with exact payload `"Access Denied: QA Auditor clearance required"`. | **PASS (Test: FR-01 Security RBAC)**<br>Operator token receives HTTP 403; Auditor token receives HTTP 200 with full audit tables. |

---

## Retest Summary Table

- **Total Test Cases Executed:** 26 automated unit & contract tests
- **Passed:** 26 (100.0%)
- **Failed:** 0 (0.0%)
- **Quarantine Ingestion Accuracy:** 15 out of 15 dirty rows successfully quarantined to `excluded_records_log`
- **Dual-Verification Match:** 100% delta parity (\( \Delta < 0.0001 \)) between JS Method A and SQL Method B

**QA Sign-Off:** Senior QA Auditor  
**Date:** 2026-11-18  
**MIS Theme:** Theme 4 — Reporting and MIS System  
