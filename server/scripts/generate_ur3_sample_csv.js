/**
 * Robotic Arm Performance Analysis and Reporting System (Theme 4 MIS)
 * Script: generate_ur3_sample_csv.js
 * Generates realistic UR3 cobot operational telemetry CSV datasets:
 *  1. ur3_cobotops_batch.csv (500 rows: ~485 valid, ~15 intentionally dirty/corrupt rows for quarantine testing)
 *  2. ur3_clean_reference.csv (100 rows: 100% valid golden baseline)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const targetDir = path.resolve(__dirname, '../sample_data');
if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

const HEADER = [
  'cycle',
  'timestamp',
  'Current_J0', 'Current_J1', 'Current_J2', 'Current_J3', 'Current_J4', 'Current_J5',
  'Temperature_T0', 'Temperature_T1', 'Temperature_T2', 'Temperature_T3', 'Temperature_T4', 'Temperature_T5',
  'Speed_J0', 'Speed_J1', 'Speed_J2', 'Speed_J3', 'Speed_J4', 'Speed_J5',
  'Tool_current',
  'Robot_ProtectiveStop',
  'grip_lost'
].join(',');

function randomBetween(min, max, decimals = 4) {
  const val = Math.random() * (max - min) + min;
  return Number(val.toFixed(decimals));
}

function formatDate(date) {
  const pad = (n) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function generateCleanRow(cycleNo, baseDate) {
  const timestamp = formatDate(new Date(baseDate.getTime() + cycleNo * 25000));
  
  // Currents J0-J5 (UR3 nominal: 0.5 - 15.0 A)
  const currents = [
    randomBetween(1.2, 5.5),
    randomBetween(2.0, 11.2),
    randomBetween(1.5, 9.8),
    randomBetween(0.8, 4.2),
    randomBetween(0.5, 3.8),
    randomBetween(0.4, 3.2)
  ];

  // Temperatures T0-T5 (32.0C - 78.0C, with occasional hot cycles 86C-92C for Rule R-10 thermal warnings)
  const isHotCycle = cycleNo % 18 === 0;
  const temps = [
    randomBetween(isHotCycle ? 86.5 : 34.0, isHotCycle ? 94.0 : 62.0, 2),
    randomBetween(isHotCycle ? 88.0 : 38.0, isHotCycle ? 96.5 : 72.0, 2),
    randomBetween(35.0, 68.0, 2),
    randomBetween(30.0, 58.0, 2),
    randomBetween(28.0, 52.0, 2),
    randomBetween(26.0, 48.0, 2)
  ];

  // Speeds J0-J5 (-2.5 to +2.5 rad/s)
  const speeds = [
    randomBetween(-2.1, 2.1),
    randomBetween(-1.8, 1.8),
    randomBetween(-2.4, 2.4),
    randomBetween(-3.0, 3.0),
    randomBetween(-3.0, 3.0),
    randomBetween(-3.0, 3.0)
  ];

  const toolCurrent = randomBetween(0.15, 1.45);

  // Status distributions:
  // ~8% Protective Stop (Interrupted)
  // ~10% Grip Lost (Failed)
  // ~82% Normal Completed
  let protectiveStop = 0;
  let gripLost = 0;

  if (cycleNo % 15 === 0) {
    protectiveStop = 1;
  }
  if (cycleNo % 11 === 0) {
    gripLost = 1;
  }

  return [
    cycleNo,
    timestamp,
    ...currents,
    ...temps,
    ...speeds,
    toolCurrent,
    protectiveStop,
    gripLost
  ].join(',');
}

function generateDataset() {
  const baseDate = new Date('2026-11-18T08:00:00');
  const rows = [HEADER];
  
  // Specific dirty row definitions mapped to exact cycle positions
  const dirtyRowGenerators = {
    14: (c) => `${c},2026-11-18 08:05:50,2.1,3.4,2.2,1.1,0.9,0.8,42.5,45.1,165.50,38.2,35.0,32.1,0.5,0.8,0.4,1.1,0.2,0.1,0.5,0,0`, // R-02: Temp 165.50 > 150
    35: (c) => `0,2026-11-18 08:14:35,1.5,4.2,2.0,1.2,0.8,0.7,40.1,43.2,46.5,37.0,33.1,30.5,0.6,0.7,0.3,1.0,0.3,0.2,0.4,0,0`, // R-01: Cycle 0
    62: (c) => `${c},2026-11-18 08:25:50,-1.2000,4.5,2.1,1.0,0.9,0.8,41.0,44.5,47.0,38.5,34.0,31.0,0.5,0.6,0.4,0.9,0.2,0.1,0.5,0,0`, // R-03: Negative current -1.2A
    89: (c) => `${c},2026-11-18 08:37:05,2.0,3.9,2.4,1.1,0.8,0.7,-15.40,42.0,45.0,36.0,32.0,29.0,0.4,0.5,0.3,0.8,0.2,0.1,0.4,0,0`, // R-02: Temp -15.40 < -10.0
    115: (c) => `${c},2026-11-18 08:47:55,2.2,4.1,2.3,28.5000,0.9,0.8,43.0,46.0,48.0,39.0,35.0,32.0,0.5,0.7,0.4,1.0,0.3,0.2,0.6,0,0`, // R-03: Current 28.5A > 25.0
    148: (c) => `${c},2026-11-18 09:01:40,2.1,3.8,2.0,1.0,0.7,0.6,42.0,45.0,46.0,37.0,34.0,30.0,0.4,0.6,0.3,0.8,0.2,0.1,0.5,2,0`, // R-04: ProtectiveStop = 2 (not in 0,1)
    177: (c) => `${c},2026-11-18 09:13:45,1.9,3.5,2.1,1.2,0.8,0.7,40.0,43.0,44.0,36.0,33.0,29.0,0.5,0.5,0.4,0.9,0.2,0.1,0.4,0,`, // R-04: Empty grip_lost
    212: (c) => `${c},2026-11-18 09:28:20,2.0,4.0,2.2,1.1,0.8,0.7,44.0,47.0,49.0,38.0,152.80,31.0,0.6,0.7,0.4,1.0,0.3,0.2,0.5,0,0`, // R-02: Temp T4 152.80 > 150
    245: (c) => `${c},2026-11-18 09:42:05,2.3,4.3,2.5,1.3,0.9,-0.5000,41.0,44.0,46.0,37.0,34.0,30.0,0.5,0.6,0.3,0.8,0.2,0.1,0.4,0,0`, // R-03: Current J5 -0.5A < 0.0
    280: (c) => `INVALID_ID,2026-11-18 09:56:40,2.1,3.9,2.1,1.0,0.8,0.7,42.0,45.0,47.0,38.0,34.0,31.0,0.4,0.5,0.3,0.9,0.2,0.1,0.5,0,0`, // R-01: Non-numeric cycle
    315: (c) => `${c},2026-11-18 10:11:15,2.0,3.8,2.2,1.1,0.8,0.7,43.0,46.0,48.0,39.0,35.0,32.0,0.5,0.6,0.3,0.8,0.2,0.1,0.4,0,4`, // R-04: grip_lost = 4 (not in 0,1)
    352: (c) => `${c},2026-11-18 10:26:40,2.2,4.1,32.1000,1.2,0.9,0.8,42.0,45.0,47.0,38.0,34.0,31.0,0.5,0.7,0.4,1.0,0.3,0.2,0.5,0,0`, // R-03: Current J2 32.10A > 25.0
    388: (c) => `${c},2026-11-18 10:41:40,1.8,3.6,2.0,1.0,0.7,0.6,41.0,44.0,46.0,37.0,33.0,175.00,0.4,0.5,0.3,0.8,0.2,0.1,0.4,0,0`, // R-02: Temp T5 175.00 > 150
    424: (c) => `-5,2026-11-18 10:56:40,2.0,3.9,2.2,1.1,0.8,0.7,42.0,45.0,47.0,38.0,34.0,31.0,0.5,0.6,0.4,0.9,0.2,0.1,0.5,0,0`, // R-01: Negative cycle -5
    460: (c) => `${c},2026-11-18 11:11:40,NaN,3.8,2.1,1.0,0.8,0.7,40.0,43.0,45.0,36.0,33.0,30.0,0.4,0.5,0.3,0.8,0.2,0.1,0.4,0,0` // R-03: NaN Current J0
  };

  for (let cycleNo = 1; cycleNo <= 500; cycleNo++) {
    if (dirtyRowGenerators[cycleNo]) {
      rows.push(dirtyRowGenerators[cycleNo](cycleNo));
    } else {
      rows.push(generateCleanRow(cycleNo, baseDate));
    }
  }

  const batchCsvPath = path.join(targetDir, 'ur3_cobotops_batch.csv');
  fs.writeFileSync(batchCsvPath, rows.join('\n'), 'utf8');
  console.log(`Generated batch CSV with 500 rows at: ${batchCsvPath}`);

  // Also generate 100 rows clean reference CSV
  const cleanRows = [HEADER];
  for (let i = 1; i <= 100; i++) {
    cleanRows.push(generateCleanRow(i, baseDate));
  }
  const cleanCsvPath = path.join(targetDir, 'ur3_clean_reference.csv');
  fs.writeFileSync(cleanCsvPath, cleanRows.join('\n'), 'utf8');
  console.log(`Generated clean reference CSV with 100 rows at: ${cleanCsvPath}`);
}

generateDataset();
