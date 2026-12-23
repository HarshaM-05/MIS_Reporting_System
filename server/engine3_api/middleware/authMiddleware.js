/**
 * Engine 3: API & Presentation Engine
 * authMiddleware.js
 * 
 * Implements JWT authentication and Role-Based Access Control (RBAC).
 * Enforces role restrictions: 'Operator', 'Supervisor', 'Auditor'.
 */

import jwt from 'jsonwebtoken';
import { config } from '../../config/db.config.js';

export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED',
      ruleId: 'SEC-01',
      message: 'Authentication token missing or invalid format. Please log in.'
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    req.user = decoded; // { user_id, email, full_name, role }
    next();
  } catch (err) {
    return res.status(401).json({
      ok: false,
      code: 'TOKEN_EXPIRED_OR_INVALID',
      ruleId: 'SEC-01',
      message: 'Session has expired or token is invalid. Please log in again.'
    });
  }
}

/**
 * Higher-order middleware enforcing role clearance.
 * @param  {...string} allowedRoles 
 */
export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        ok: false,
        code: 'UNAUTHORIZED',
        ruleId: 'SEC-01',
        message: 'Authentication required.'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      // Gate 2 Contract & Theme 4 Audit Requirement:
      // Return exact 403 Forbidden message
      let message = `Access Denied: Requires one of [${allowedRoles.join(', ')}] clearance.`;
      if (allowedRoles.includes('Auditor') && !allowedRoles.includes('Operator')) {
        message = 'Access Denied: QA Auditor clearance required';
      } else if (allowedRoles.includes('Operator') && !allowedRoles.includes('Auditor')) {
        message = 'Access Denied: Operator clearance required';
      }

      return res.status(403).json({
        ok: false,
        code: 'FORBIDDEN_ROLE',
        ruleId: 'SEC-02',
        message: message,
        currentRole: req.user.role,
        requiredRoles: allowedRoles
      });
    }

    next();
  };
}
