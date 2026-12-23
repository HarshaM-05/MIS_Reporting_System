# Robotic Arm Performance Analysis and Reporting System (Theme 4 MIS)

> **Academic BCA Mini-Project — Theme 4: Reporting and MIS System**  
> **Institution:** KLE Technological University / BCA Program  
> **Architecture:** Strict 4-Engine Decoupled Object-Oriented System (ES6 Classes)  
> **Technology Stack:** React.js (Vite) + Node.js (Express) + MySQL 8.0 (InnoDB) / Zero-Config SQLite Fallback + Chart.js + Bootstrap 5

---

## 1. Project Overview & Strict Guardrails
This system delivers an industrial-grade Management Information System (MIS) for operational reporting, telemetry classification, and quality assurance auditing of a **Universal Robots UR3 robotic arm**.

### Strict Architectural Guardrails Enforced:
1. **Zero Machine Learning / AI:** No predictive maintenance, machine learning models, or Remaining Useful Life (RUL) forecasting. All reports and classifications are 100% deterministic, mathematically verifiable, and grounded in physical sensor rules.
2. **Strict 4-Engine Decoupling:**
   - **Engine 1 (`server/engine1_dbms/`):** Owns MySQL connection pooling, schema initialization, ACID batch CSV ingestion, manual entry storage, range validation, and quarantining dirty records into `excluded_records_log`. *Strict Rule: Never sorts data or calculates KPIs.*
   - **Engine 2 (`server/engine2_logic/`):** Owns deterministic status classification, a **hand-built O(n log n) Merge Sort algorithm** (written from scratch without `Array.prototype.sort()`), zero-denominator guards (`'N/A'`), and **Independent Dual-Calculation Verification** (Method A: JS in-memory loop vs. Method B: SQL aggregate query).
   - **Engine 3 (`server/engine3_api/` & `client/`):** Owns Express REST API routes, server-side input validation, Role-Based Access Control (RBAC) middleware (`Operator`, `Supervisor`, `Auditor`), and the 7-page React + Bootstrap 5 + Chart.js frontend.
   - **Engine 4 (`tests/` & `docs/`):** Owns automated boundary value test scripts (`jest` / `supertest`), dirty CSV test fixtures, dual-math discrepancy injection tests, and a structured `defect_log.md`.

---

## 2. Quick-Start Guide: How to Run

### Step 1: Clone or Navigate to the Workspace
```powershell
cd C:\Users\91636\.gemini\antigravity\scratch\robotic_arm_mis
```

### Step 2: Initialize Database and Ingest Initial Telemetry
The project includes an automatic initialization and seeder script that creates the 7 normalized tables, seeds 3 demo users, and ingests `server/sample_data/ur3_cobotops_batch.csv` (500 rows: 485 valid stored, 15 dirty rows quarantined):
```powershell
npm run seed
```
*(Alternatively: `cd server && node init_db.js`)*

### Step 3: Run the Application

#### Option A: Unified Full-Stack Server (Recommended — One Command)
The Express backend automatically serves both the REST API and the production-built React frontend:
```powershell
npm start
```
- **Web Application URL:** [http://localhost:5000](       )
- **API Health Check:** [http://localhost:5000/api/health](http://localhost:5000/api/health)

#### Option B: Dual Terminal Development Mode (Vite Hot-Reload)
**Terminal 1 (Backend API):**
```powershell
cd server
npm start
```
*(Runs on `http://localhost:5000`)*

**Terminal 2 (Frontend React + Vite):**
```powershell
cd client
npm run dev
```
*(Runs on `http://localhost:3000` with instant hot-reload and proxy to port 5000)*

---

## 3. Demo User Accounts (Pre-Seeded for Viva)

For smooth viva examination, click the **Viva Demo Quick-Fill** buttons on the login page ([http://localhost:5000/login](http://localhost:5000/login)) or use these credentials:

| Role | Email | Password | Permissions & Page Clearances |
|---|---|---|---|
| **Cobot Operator** | `operator@kletech.ac.in` | `Password@123` | Dashboard, Data Entry & CSV Upload (`/data-entry`). *Blocked from `/audit` with HTTP 403.* |
| **Production Supervisor** | `supervisor@kletech.ac.in` | `Password@123` | Dashboard, Performance Reports (`/reports`), Period Comparison (`/comparison`). |
| **QA Auditor** | `auditor@kletech.ac.in` | `Password@123` | Full Access: Quality Audit Log (`/audit`), Dual-Verification Trail, Quarantine Excluded Records Log. |

---

## 4. Automated Testing (Engine 4)
Run the 26 automated Boundary Value Analysis (BVA) and Gate 1 / Gate 2 contract tests:
```powershell
npm test
```
### Verified Boundary Test Vectors:
- **Rule R-01 (Cycle ID):** `0` -> Rejected & quarantined | `1` -> Accepted.
- **Rule R-02 (Joint Temp):** `-10.1°C` -> Quarantined | `-10.0°C` & `150.0°C` -> Accepted | `150.1°C` -> Quarantined.
- **Rule R-03 (Joint Current):** `-0.01A` -> Quarantined | `0.00A` & `25.00A` -> Accepted | `25.01A` -> Quarantined.
- **Rule R-04 (Binary Flags):** Non-binary `protective_stop` or `grip_lost` strictly throws violation.
- **Rule R-05 (Precedence):** `protective_stop=1` AND `grip_lost=1` strictly classifies as `'Interrupted'`.
- **Rule R-08 (Zero-Denominator):** Empty filter range (\( N = 0 \)) returns `'Not Applicable (N/A)'` without dividing by zero.
- **FR-07 (Hand-Built Merge Sort):** O(n log n) sorting verified strictly without calling `Array.prototype.sort`.
- **Rule R-09 (Dual-Calculation Check):** \( \Delta < 0.0001 \) yields `VERIFIED_MATCH`; injected \( \Delta = 0.0002 \) yields `DISCREPANCY_DETECTED`.
- **Rule R-10 (Soft Thermal Warning):** Joint temp \( > 85.0^\circ\text{C} \) triggers amber badge without blocking.
- **FR-01 (Security RBAC):** Operator accessing `/api/audit/logs` strictly receives HTTP 403 `"Access Denied: QA Auditor clearance required"`.

---

## 5. 7-Page Frontend Tour & Viva Walkthrough Guide

1. **Page 1: Login (`/login`)**
   - Click any of the 3 quick-fill demo buttons (`Operator`, `Supervisor`, `QA Auditor`) for 1-click login.
2. **Page 2: Registration (`/register`)**
   - Create a user with specified role and password hashing (bcrypt work factor 12).
3. **Page 3: Main Dashboard (`/dashboard`)**
   - 4 KPI cards: Total Eligible Cycles \( N \), Completion %, Failure %, Interruption %.
   - Click **"Test R-08 Zero-Denominator (N=0)"** button: Watch all percentage cards switch to `'Not Applicable (N/A)'` and a prominent yellow warning banner appear!
   - Dual-Verification status badge shows Method A vs Method B and \( \Delta = 0.000000 \).
4. **Page 4: Data Entry & CSV Ingestion (`/data-entry`)**
   - Accessible to Operator (renders 403 Forbidden if accessed by Auditor).
   - **Section A:** Ingest `server/sample_data/ur3_cobotops_batch.csv` to witness the live **Upload Receipt Card** (Total: 500, Valid: 485, Quarantined: 15).
   - **Section B:** Submit a manual cycle with instant boundary feedback.
5. **Page 5: Performance Reports & Analytics (`/reports`)**
   - Interactive filter bar with cycle range, joint selector, and status filter.
   - **Engine 2 Merge Sorter Selector:** Toggle between *Chronological*, *Peak Temp Descending*, and *Peak Current Descending* to see the table sorted in O(n log n) by hand-built algorithm.
   - 3 interactive Chart.js graphs:
     - *Chart 1:* Grouped/Stacked Bar of completed vs failed vs interrupted cycles.
     - *Chart 2:* Dual-axis line chart for Joint Temp (°C) and Current (A).
     - *Chart 3:* Joint-to-Joint (J0–J5) Min, Mean, Max comparison.
   - Rows with temperature \( > 85.0^\circ\text{C} \) display an amber Soft Rule R-10 badge.
6. **Page 6: Period Comparison (`/comparison`)**
   - Compares Period A (e.g. Cycles 1–250) vs Period B (e.g. Cycles 251–500) and displays calculated mathematical Delta (\( \Delta \)).
7. **Page 7: Quality & Dual-Verification Audit (`/audit`)**
   - Strictly restricted to `QA Auditor` (if logged in as `Operator`, navigating here displays HTTP 403 Forbidden screen).
   - **Table 1:** Dual-Calculation Reconciliation Table with Method A vs Method B, Delta \( \Delta \), and `VERIFIED MATCH` badge.
   - **Simulate Discrepancy Button:** Click to inject simulated math variance (\( \Delta = 0.0525 \)) for viva demonstration to show the system immediately detecting `DISCREPANCY_DETECTED`.
   - **Table 2:** Quarantined Excluded Records Log displaying all 15 dirty rows with exact row number, raw value, violated rule ID, and reason.
   - **Table 3:** Active Rule Parameters table (`P-01` to `P-06`) showing validity windows.

---

## 6. Project Directory Structure
```
robotic_arm_mis/
├── client/                     # Engine 3 Frontend (React.js + Vite + Bootstrap 5)
│   ├── src/
│   │   ├── api/client.js       # Axios client with JWT interceptors
│   │   ├── context/AuthContext # RBAC Auth Context Provider
│   │   ├── components/         # Navbar, ProtectedRoute, Forbidden403, KPIStatCard
│   │   ├── pages/              # 7 Full Application Pages
│   │   └── styles/custom.css   # Industrial grade styles
│   └── vite.config.js
├── server/                     # Backend Engines 1, 2, & 3
│   ├── config/db.config.js     # MySQL & SQLite connection configuration
│   ├── models/
│   │   ├── schema.sql          # MySQL 8.0 InnoDB schema (7 normalized tables)
│   │   └── schema_sqlite.sql   # SQLite parity schema
│   ├── engine1_dbms/           # DatabaseManager, BatchIngestionService, RecordRepository
│   ├── engine2_logic/          # StatusClassifier, MergeSorter, ReportCalculator
│   ├── engine3_api/            # Express REST Server, RBAC & Validation Middleware, Routes
│   ├── sample_data/            # ur3_cobotops_batch.csv (500 rows with 15 dirty rows)
│   ├── scripts/                # generate_ur3_sample_csv.js
│   └── init_db.js              # Database initialization and seeder
├── tests/                      # Engine 4 Automated Test Suites (Jest)
│   ├── boundary_and_engines.test.js  # 21 Gate 1 BVA vector tests
│   └── api_contracts.test.js         # 5 Gate 2 contract & RBAC tests
├── docs/
│   └── defect_log.md           # IEEE 829 SDLC Defect & Retest Matrix (5 Defects)
├── jest.config.js
├── package.json
└── README.md
```
