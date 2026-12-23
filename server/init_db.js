/**
 * Database Initializer & Seeder Script
 * server/init_db.js
 * 
 * Sets up the 7-table schema, pre-seeds 3 demo users (Operator, Supervisor, QA Auditor),
 * and automatically ingests the initial UR3 CobotOps CSV batch on first run.
 */

import bcrypt from 'bcryptjs';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dbManager } from './engine1_dbms/DatabaseManager.js';
import { RecordRepository } from './engine1_dbms/RecordRepository.js';
import { BatchIngestionService } from './engine1_dbms/BatchIngestionService.js';
import { ReportCalculator } from './engine2_logic/ReportCalculator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function initializeAndSeed(forceIngest = false) {
  console.log('========================================================');
  console.log('🚀 INITIALIZING ROBOTIC ARM MIS DATABASE (THEME 4 MIS)');
  console.log('========================================================');

  // 1. Initialize DBMS & Schema
  await dbManager.initialize();
  const repo = new RecordRepository(dbManager);
  const ingestionService = new BatchIngestionService(dbManager);

  // 2. Pre-seed 3 Demo Users
  const demoUsers = [
    {
      fullName: 'Cobot Operator Alpha',
      email: 'operator@kletech.ac.in',
      role: 'Operator',
      password: 'Password@123'
    },
    {
      fullName: 'Production Line Supervisor',
      email: 'supervisor@kletech.ac.in',
      role: 'Supervisor',
      password: 'Password@123'
    },
    {
      fullName: 'Senior QA Auditor',
      email: 'auditor@kletech.ac.in',
      role: 'Auditor',
      password: 'Password@123'
    }
  ];

  let operatorUserId = 1;
  let auditorUserId = 3;

  for (const u of demoUsers) {
    const existing = await repo.getUserByEmail(u.email);
    if (!existing) {
      const hash = await bcrypt.hash(u.password, 12);
      const insertedId = await repo.createUser({
        fullName: u.fullName,
        email: u.email,
        passwordHash: hash,
        role: u.role
      });
      console.log(`[Seed] Created demo user: ${u.email} [${u.role}] (ID: ${insertedId})`);
      if (u.role === 'Operator') operatorUserId = insertedId;
      if (u.role === 'Auditor') auditorUserId = insertedId;
    } else {
      console.log(`[Seed] Demo user already exists: ${u.email} [${u.role}]`);
      if (u.role === 'Operator') operatorUserId = existing.user_id;
      if (u.role === 'Auditor') auditorUserId = existing.user_id;
    }
  }

  // 3. Check and ingest initial UR3 CobotOps batch
  const existingBatches = await dbManager.query('SELECT COUNT(*) AS cnt FROM import_batches');
  const batchCount = existingBatches[0].cnt || existingBatches[0]['COUNT(*)'] || 0;

  if (batchCount === 0 || forceIngest) {
    const sampleCsvPath = path.resolve(__dirname, 'sample_data/ur3_cobotops_batch.csv');
    if (fs.existsSync(sampleCsvPath)) {
      console.log(`[Seed] Auto-ingesting UR3 CobotOps baseline CSV: ${sampleCsvPath}`);
      const ingestResult = await ingestionService.ingestCsvBatch(
        sampleCsvPath,
        operatorUserId,
        'ur3_cobotops_batch.csv'
      );
      console.log(`[Seed] Ingestion successful! Stored: ${ingestResult.valid_rows}, Quarantined: ${ingestResult.excluded_rows}`);

      // 4. Generate Initial Verification Audit Records for Viva Demo
      console.log('[Seed] Generating initial dual-calculation audit trail...');
      const records = await repo.getOperationRecords({ cycleStart: 1, cycleEnd: 250 });
      const methodA = ReportCalculator.calculateMethodA(records);
      const methodB = await repo.executeSqlAggregateMethodB({ cycleStart: 1, cycleEnd: 250 });
      const verification = ReportCalculator.reconcileDualCalculation(methodA, methodB, 0.0001);

      await repo.saveVerificationAudit({
        generatedBy: auditorUserId,
        cycleStart: 1,
        cycleEnd: 250,
        eligibleCount: methodA.total_eligible,
        methodAPct: methodA.completed_pct,
        methodBPct: methodB.completed_pct,
        delta: verification.delta,
        status: verification.status
      });

      console.log(`[Seed] Initial dual verification logged: ${verification.status} (Delta: ${verification.delta})`);
    } else {
      console.warn(`[Seed] Sample CSV not found at: ${sampleCsvPath}. Run generate_ur3_sample_csv.js first.`);
    }
  } else {
    console.log(`[Seed] Import batches already populated (${batchCount} existing batch records).`);
  }

  console.log('========================================================');
  console.log('✅ DATABASE INITIALIZATION AND SEEDING COMPLETE');
  console.log('========================================================');
}

// Execute standalone if called directly
if (process.argv[1] && process.argv[1].endsWith('init_db.js')) {
  initializeAndSeed(false)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Database initialization failed:', err);
      process.exit(1);
    });
}
