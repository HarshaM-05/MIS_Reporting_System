/**
 * Engine 3: API & Presentation Engine
 * server.js
 * 
 * Express REST API server integrating:
 *  - Engine 1 DBMS (DatabaseManager, BatchIngestionService, RecordRepository)
 *  - Engine 2 Logic (StatusClassifier, MergeSorter, ReportCalculator)
 *  - Role-Based Access Control (RBAC) middleware
 *  - Standardized JSON responses (Gate 2 Contracts)
 */

import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { config } from '../config/db.config.js';
import { initializeAndSeed } from '../init_db.js';

import authRoutes from './routes/authRoutes.js';
import batchRoutes from './routes/batchRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import auditRoutes from './routes/auditRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Middleware
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Request logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[API ${req.method}] ${req.originalUrl} -> ${res.statusCode} (${duration}ms)`);
    }
  });
  next();
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    status: 'ONLINE',
    system: 'Robotic Arm Performance Analysis and Reporting System (Theme 4 MIS)',
    timestamp: new Date().toISOString()
  });
});

// REST API Route Mounts
app.use('/api/auth', authRoutes);
app.use('/api/batches', batchRoutes);
app.use('/api/records', batchRoutes); // Supports POST /api/records/manual per contract
app.use('/api/reports', reportRoutes);
app.use('/api/audit', auditRoutes);

// Serve Client Static Build in Production / Single-Server Mode
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.originalUrl.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Global 404 Route Handler
app.use('/api/*', (req, res) => {
  res.status(404).json({
    ok: false,
    code: 'ROUTE_NOT_FOUND',
    ruleId: 'API-404',
    message: `API endpoint '${req.originalUrl}' does not exist.`
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Engine 3 API Unhandled Error]:', err);
  res.status(err.status || 500).json({
    ok: false,
    code: err.code || 'INTERNAL_SERVER_ERROR',
    ruleId: err.ruleId || 'ERR-500',
    message: err.message || 'An unexpected internal server error occurred.'
  });
});

// Start Server if executed directly
if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID) {
  const PORT = config.port;
  initializeAndSeed(false)
    .then(() => {
      app.listen(PORT, () => {
        console.log(`========================================================`);
        console.log(`🦾 ROBOTIC ARM MIS BACKEND RUNNING ON http://localhost:${PORT}`);
        console.log(`👉 Health Check: http://localhost:${PORT}/api/health`);
        console.log(`👉 Summary Reports: http://localhost:${PORT}/api/reports/summary`);
        console.log(`========================================================`);
      });
    })
    .catch((err) => {
      console.error('Fatal initialization error:', err);
      process.exit(1);
    });
}

export default app;
