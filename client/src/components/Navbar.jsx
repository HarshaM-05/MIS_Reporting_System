import React from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'Operator':
        return <span className="badge badge-role-operator px-2 py-1"><i className="bi bi-cpu me-1"></i>Operator</span>;
      case 'Supervisor':
        return <span className="badge badge-role-supervisor px-2 py-1"><i className="bi bi-person-badge me-1"></i>Supervisor</span>;
      case 'Auditor':
        return <span className="badge badge-role-auditor px-2 py-1"><i className="bi bi-patch-check-fill me-1"></i>QA Auditor</span>;
      default:
        return <span className="badge bg-secondary">{role}</span>;
    }
  };

  return (
    <nav className="navbar navbar-expand-lg navbar-dark bg-dark sticky-top shadow-sm py-2">
      <div className="container-fluid px-3 px-md-4">
        <Link className="navbar-brand d-flex align-items-center" to="/dashboard">
          <i className="bi bi-robot text-primary fs-3 me-2"></i>
          <div>
            <div className="fw-bold lh-1 text-white">CobotOps MIS</div>
            <small className="text-secondary" style={{ fontSize: '0.72rem' }}>
              Robotic Arm Performance & Quality System
            </small>
          </div>
        </Link>

        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#navbarContent"
          aria-controls="navbarContent"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>

        <div className="collapse navbar-collapse" id="navbarContent">
          {isAuthenticated ? (
            <>
              <ul className="navbar-nav me-auto mb-2 mb-lg-0 ms-lg-3">
                <li className="nav-item">
                  <NavLink className={({ isActive }) => `nav-link ${isActive ? 'active fw-bold' : ''}`} to="/dashboard">
                    <i className="bi bi-speedometer2 me-1"></i>Dashboard
                  </NavLink>
                </li>
                
                {/* Data Entry (Operator / Supervisor) */}
                <li className="nav-item">
                  <NavLink className={({ isActive }) => `nav-link ${isActive ? 'active fw-bold' : ''}`} to="/data-entry">
                    <i className="bi bi-cloud-arrow-up me-1"></i>Data Entry & Ingestion
                  </NavLink>
                </li>

                {/* Reports & Analytics (Supervisor / Auditor) */}
                <li className="nav-item">
                  <NavLink className={({ isActive }) => `nav-link ${isActive ? 'active fw-bold' : ''}`} to="/reports">
                    <i className="bi bi-graph-up-arrow me-1"></i>Performance Reports
                  </NavLink>
                </li>

                {/* Comparison */}
                <li className="nav-item">
                  <NavLink className={({ isActive }) => `nav-link ${isActive ? 'active fw-bold' : ''}`} to="/comparison">
                    <i className="bi bi-layout-split me-1"></i>Period Comparison
                  </NavLink>
                </li>

                {/* Audit Trail (QA Auditor Only) */}
                <li className="nav-item">
                  <NavLink className={({ isActive }) => `nav-link ${isActive ? 'active fw-bold text-warning' : 'text-warning-emphasis'}`} to="/audit">
                    <i className="bi bi-shield-check me-1"></i>Quality Audit Log
                  </NavLink>
                </li>
              </ul>

              <div className="d-flex align-items-center gap-3">
                <div className="text-end d-none d-sm-block">
                  <div className="text-light small fw-semibold">{user?.full_name}</div>
                  <div className="mt-1">{getRoleBadge(user?.role)}</div>
                </div>

                <button onClick={handleLogout} className="btn btn-outline-danger btn-sm">
                  <i className="bi bi-box-arrow-right me-1"></i>Logout
                </button>
              </div>
            </>
          ) : (
            <ul className="navbar-nav ms-auto mb-2 mb-lg-0">
              <li className="nav-item">
                <NavLink className="nav-link" to="/login">Login</NavLink>
              </li>
              <li className="nav-item">
                <NavLink className="nav-link" to="/register">Register</NavLink>
              </li>
            </ul>
          )}
        </div>
      </div>
    </nav>
  );
}
