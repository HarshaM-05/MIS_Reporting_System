/**
 * Engine 3: API & Presentation Engine
 * authRoutes.js
 * 
 * Standardized Inter-Engine JSON Contract I-1:
 *  - POST /api/auth/register (bcrypt work factor 12)
 *  - POST /api/auth/login
 *  - GET /api/auth/me
 */

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { RecordRepository } from '../../engine1_dbms/RecordRepository.js';
import { dbManager } from '../../engine1_dbms/DatabaseManager.js';
import { config } from '../../config/db.config.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();
const repo = new RecordRepository(dbManager);

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { fullName, email, password, role } = req.body;

    if (!fullName || !email || !password || !role) {
      return res.status(400).json({
        ok: false,
        code: 'MISSING_FIELDS',
        ruleId: 'AUTH-01',
        message: 'All fields (fullName, email, password, role) are required.'
      });
    }

    const validRoles = ['Operator', 'Supervisor', 'Auditor'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_ROLE',
        ruleId: 'AUTH-02',
        message: `Role must be one of: ${validRoles.join(', ')}`
      });
    }

    // Email format check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_EMAIL',
        ruleId: 'AUTH-03',
        message: 'Please provide a valid email address.'
      });
    }

    // Check existing
    const existing = await repo.getUserByEmail(email);
    if (existing) {
      return res.status(409).json({
        ok: false,
        code: 'EMAIL_ALREADY_EXISTS',
        ruleId: 'AUTH-04',
        message: 'An account with this email address already exists.'
      });
    }

    // bcrypt work factor 12
    const passwordHash = await bcrypt.hash(password, 12);
    const userId = await repo.createUser({
      fullName: fullName.trim(),
      email: email.trim(),
      passwordHash,
      role
    });

    const token = jwt.sign(
      { user_id: userId, full_name: fullName.trim(), email: email.trim(), role },
      config.jwtSecret,
      { expiresIn: '8h' }
    );

    return res.status(201).json({
      ok: true,
      message: 'User registered successfully.',
      data: {
        token,
        user: {
          user_id: userId,
          full_name: fullName.trim(),
          email: email.trim(),
          role
        }
      }
    });
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      ruleId: 'ERR-500',
      message: 'Failed to register user due to server error.'
    });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        ok: false,
        code: 'MISSING_CREDENTIALS',
        ruleId: 'AUTH-01',
        message: 'Email and password are required.'
      });
    }

    const user = await repo.getUserByEmail(email);
    if (!user) {
      return res.status(401).json({
        ok: false,
        code: 'INVALID_CREDENTIALS',
        ruleId: 'AUTH-05',
        message: 'Invalid email or password.'
      });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({
        ok: false,
        code: 'INVALID_CREDENTIALS',
        ruleId: 'AUTH-05',
        message: 'Invalid email or password.'
      });
    }

    const token = jwt.sign(
      { user_id: user.user_id, full_name: user.full_name, email: user.email, role: user.role },
      config.jwtSecret,
      { expiresIn: '8h' }
    );

    return res.json({
      ok: true,
      message: 'Login successful.',
      data: {
        token,
        user: {
          user_id: user.user_id,
          full_name: user.full_name,
          email: user.email,
          role: user.role
        }
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      ruleId: 'ERR-500',
      message: 'Authentication failed due to server error.'
    });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await repo.getUserById(req.user.user_id);
    if (!user) {
      return res.status(404).json({
        ok: false,
        code: 'USER_NOT_FOUND',
        ruleId: 'AUTH-06',
        message: 'User profile not found.'
      });
    }
    return res.json({
      ok: true,
      data: user
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      ruleId: 'ERR-500',
      message: 'Failed to retrieve profile.'
    });
  }
});

export default router;
