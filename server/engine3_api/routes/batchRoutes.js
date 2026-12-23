/**
 * Engine 3: API & Presentation Engine
 * batchRoutes.js
 * 
 * Standardized Inter-Engine JSON Contract I-2:
 *  - POST /api/batches/upload (Operator / Supervisor)
 *  - POST /api/records/manual (Operator / Supervisor)
 *  - GET /api/batches
 */

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dbManager } from '../../engine1_dbms/DatabaseManager.js';
import { BatchIngestionService } from '../../engine1_dbms/BatchIngestionService.js';
import { RecordRepository } from '../../engine1_dbms/RecordRepository.js';
import { authenticate, requireRoles } from '../middleware/authMiddleware.js';
import { validateManualRecordInput } from '../middleware/validationMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = Router();
const batchService = new BatchIngestionService(dbManager);
const repo = new RecordRepository(dbManager);

// Multer upload config
const uploadDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, `${uniqueSuffix}-${file.originalname}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files (.csv) are allowed for batch ingestion!'), false);
    }
  }
});

// POST /api/batches/upload
router.post(
  '/upload',
  authenticate,
  requireRoles('Operator', 'Supervisor'),
  upload.single('csvFile'),
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        ok: false,
        code: 'MISSING_FILE',
        ruleId: 'INGEST-01',
        message: 'No CSV file was uploaded. Please attach a valid .csv file under key "csvFile".'
      });
    }

    const tempFilePath = req.file.path;
    const originalName = req.file.originalname;

    try {
      const result = await batchService.ingestCsvBatch(tempFilePath, req.user.user_id, originalName);

      // Clean up uploaded temporary file
      try {
        fs.unlinkSync(tempFilePath);
      } catch (_) {}

      return res.status(201).json({
        ok: true,
        message: `Batch ingestion complete. ${result.valid_rows} records accepted, ${result.excluded_rows} records quarantined to excluded_records_log.`,
        data: result
      });
    } catch (err) {
      // Clean up uploaded temporary file
      try {
        fs.unlinkSync(tempFilePath);
      } catch (_) {}

      console.error('Batch upload error:', err);
      return res.status(500).json({
        ok: false,
        code: 'INGESTION_FAILED',
        ruleId: 'ERR-500',
        message: `Batch ingestion failed: ${err.message}`
      });
    }
  }
);

// POST /api/records/manual
router.post(
  '/manual',
  authenticate,
  requireRoles('Operator', 'Supervisor'),
  validateManualRecordInput,
  async (req, res) => {
    try {
      const result = await repo.insertManualRecord(req.body, req.user.user_id);
      return res.status(201).json({
        ok: true,
        message: 'Manual cycle telemetry record successfully validated and stored.',
        data: result
      });
    } catch (err) {
      console.error('Manual entry error:', err);
      return res.status(500).json({
        ok: false,
        code: 'RECORD_INSERTION_FAILED',
        ruleId: 'ERR-500',
        message: `Failed to insert manual cycle: ${err.message}`
      });
    }
  }
);

// GET /api/batches
router.get('/', authenticate, async (req, res) => {
  try {
    const batches = await dbManager.query(`
      SELECT b.*, u.full_name AS uploaded_by_name, u.email AS uploaded_by_email
      FROM import_batches b
      LEFT JOIN users u ON b.uploaded_by = u.user_id
      ORDER BY b.imported_at DESC
    `);

    return res.json({
      ok: true,
      data: batches
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      ruleId: 'ERR-500',
      message: 'Failed to retrieve batch records.'
    });
  }
});

export default router;
