import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Forbidden403({ requiredRole = 'QA Auditor' }) {
  const { user } = useAuth();

  return (
    <div className="container py-5 text-center">
      <div className="row justify-content-center">
        <div className="col-md-8 col-lg-6">
          <div className="card shadow-sm border-danger p-4 p-md-5">
            <div className="mb-3">
              <span className="badge bg-danger fs-6 py-2 px-3 mb-2">HTTP 403 FORBIDDEN</span>
              <div className="text-danger my-3">
                <i className="bi bi-shield-lock-fill" style={{ fontSize: '4rem' }}></i>
              </div>
            </div>
            
            <h3 className="fw-bold text-danger mb-3">Access Denied</h3>
            
            <div className="alert alert-danger py-2 mb-4 fw-semibold">
              Access Denied: {requiredRole} clearance required
            </div>

            <p className="text-muted small mb-4">
              Your current active role is <strong className="text-dark">[{user?.role || 'Unassigned'}]</strong>.
              Only authenticated users with <strong>{requiredRole}</strong> clearance are authorized to view this section.
            </p>

            <div className="d-flex justify-content-center gap-3">
              <Link to="/dashboard" className="btn btn-primary px-4">
                <i className="bi bi-speedometer2 me-2"></i>Return to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
