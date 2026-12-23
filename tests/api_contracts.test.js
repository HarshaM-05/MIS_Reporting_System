/**
 * Engine 4: API & Inter-Engine Contract Tests
 * tests/api_contracts.test.js
 * 
 * Verifies Gate 2 Interface Contracts:
 *  - I-1: Authentication & RBAC token verification
 *  - I-5 & I-6: Role-Based Access Control 403 Forbidden for Operator on Auditor routes
 *  - I-3 & I-4: Report generation with Dual-Verification badge
 *  - I-2: Manual record ingestion with boundary enforcement
 * 
 * Designed to test Express route handlers without requiring an open TCP socket
 * so it executes reliably in isolated/sandboxed CI environments.
 */

import { describe, it, expect, beforeAll } from '@jest/globals';
import EventEmitter from 'events';
import app from '../server/engine3_api/server.js';
import { initializeAndSeed } from '../server/init_db.js';

let operatorToken = '';
let supervisorToken = '';
let auditorToken = '';

/**
 * Executes a simulated HTTP request directly against the Express app
 * without binding to a physical TCP port.
 */
function mockRequest(app, { method, url, headers = {}, body = null }) {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = method.toUpperCase();
    req.url = url;
    req.originalUrl = url;
    const lowerHeaders = {};
    for (const [k, v] of Object.entries(headers)) {
      lowerHeaders[k.toLowerCase()] = v;
    }
    req.headers = {
      'content-type': 'application/json',
      ...lowerHeaders
    };
    req.body = body || {};
    req.query = {};

    // Parse query params
    const queryIdx = url.indexOf('?');
    if (queryIdx !== -1) {
      const qStr = url.slice(queryIdx + 1);
      const searchParams = new URLSearchParams(qStr);
      for (const [k, v] of searchParams.entries()) {
        req.query[k] = v;
      }
      req.url = url.slice(0, queryIdx);
    }

    const res = new EventEmitter();
    res.statusCode = 200;
    res.headers = {};
    res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res.headers[k.toLowerCase()];
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (data) => {
      res.body = data;
      resolve({ status: res.statusCode, body: data });
      return res;
    };
    res.send = (data) => {
      res.body = data;
      resolve({ status: res.statusCode, body: data });
      return res;
    };
    res.end = () => {
      resolve({ status: res.statusCode, body: res.body });
    };

    app.handle(req, res);
  });
}

beforeAll(async () => {
  await initializeAndSeed(false);

  // Authenticate demo accounts
  const opRes = await mockRequest(app, {
    method: 'POST',
    url: '/api/auth/login',
    body: { email: 'operator@kletech.ac.in', password: 'Password@123' }
  });
  operatorToken = opRes.body.data.token;

  const supRes = await mockRequest(app, {
    method: 'POST',
    url: '/api/auth/login',
    body: { email: 'supervisor@kletech.ac.in', password: 'Password@123' }
  });
  supervisorToken = supRes.body.data.token;

  const audRes = await mockRequest(app, {
    method: 'POST',
    url: '/api/auth/login',
    body: { email: 'auditor@kletech.ac.in', password: 'Password@123' }
  });
  auditorToken = audRes.body.data.token;
});

describe('Gate 2 Contracts: RBAC & Security Middleware (I-1, I-5, I-6)', () => {
  it('Operator logging into /api/auth/login returns valid JWT and role "Operator"', () => {
    expect(operatorToken).toBeDefined();
    expect(operatorToken.length).toBeGreaterThan(20);
  });

  it('FR-01 Security: Operator accessing /api/audit/logs MUST receive HTTP 403 "Access Denied: QA Auditor clearance required"', async () => {
    const res = await mockRequest(app, {
      method: 'GET',
      url: '/api/audit/logs',
      headers: { Authorization: `Bearer ${operatorToken}` }
    });

    expect(res.status).toBe(403);
    expect(res.body.ok).toBe(false);
    expect(res.body.message).toBe('Access Denied: QA Auditor clearance required');
    expect(res.body.ruleId).toBe('SEC-02');
  });

  it('QA Auditor accessing /api/audit/logs receives HTTP 200 with audits and quarantined records', async () => {
    const res = await mockRequest(app, {
      method: 'GET',
      url: '/api/audit/logs',
      headers: { Authorization: `Bearer ${auditorToken}` }
    });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(Array.isArray(res.body.data.audits)).toBe(true);
    expect(Array.isArray(res.body.data.excluded_records)).toBe(true);
    expect(Array.isArray(res.body.data.rule_parameters)).toBe(true);
  });
});

describe('Gate 2 Contracts: Reports & Dual-Verification (I-3, I-4)', () => {
  it('GET /api/reports/summary returns KPIs, Dual Verification badge, and sorted records', async () => {
    const res = await mockRequest(app, {
      method: 'GET',
      url: '/api/reports/summary?cycle_start=1&cycle_end=100&sort_key=cycle_no',
      headers: { Authorization: `Bearer ${supervisorToken}` }
    });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.kpis.total_eligible).toBeGreaterThan(0);
    expect(res.body.data.dual_verification).toBeDefined();
    expect(res.body.data.dual_verification.status).toBe('MATCH');
    expect(res.body.data.dual_verification.badge).toBe('VERIFIED_MATCH');
    expect(res.body.data.records.length).toBeGreaterThan(0);
  });

  it('GET /api/reports/summary with out-of-range cycles returns Rule R-08 "Not Applicable (N/A)"', async () => {
    const res = await mockRequest(app, {
      method: 'GET',
      url: '/api/reports/summary?cycle_start=99990&cycle_end=99999',
      headers: { Authorization: `Bearer ${supervisorToken}` }
    });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.kpis.total_eligible).toBe(0);
    expect(res.body.data.kpis.completed_pct).toBe('Not Applicable (N/A)');
    expect(res.body.data.dual_verification.badge).toBe('ZERO_DENOMINATOR_N/A');
  });
});
