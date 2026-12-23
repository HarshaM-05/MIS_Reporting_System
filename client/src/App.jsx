import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import DataEntryPage from './pages/DataEntryPage';
import ReportsPage from './pages/ReportsPage';
import ComparisonPage from './pages/ComparisonPage';
import AuditPage from './pages/AuditPage';

export default function App() {
  return (
    <div className="min-vh-100 d-flex flex-column bg-light">
      <Navbar />
      <main className="flex-grow-1">
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Page 3: Dashboard - Accessible to all authenticated users */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />

          {/* Page 4: Data Entry - Restricted to Operator & Supervisor */}
          <Route
            path="/data-entry"
            element={
              <ProtectedRoute allowedRoles={['Operator', 'Supervisor']}>
                <DataEntryPage />
              </ProtectedRoute>
            }
          />

          {/* Page 5: Reports - Restricted to Supervisor & Auditor */}
          <Route
            path="/reports"
            element={
              <ProtectedRoute allowedRoles={['Supervisor', 'Auditor']}>
                <ReportsPage />
              </ProtectedRoute>
            }
          />

          {/* Page 6: Comparison - Restricted to Supervisor & Auditor */}
          <Route
            path="/comparison"
            element={
              <ProtectedRoute allowedRoles={['Supervisor', 'Auditor']}>
                <ComparisonPage />
              </ProtectedRoute>
            }
          />

          {/* Page 7: Audit - Strictly Restricted to QA Auditor */}
          <Route
            path="/audit"
            element={
              <ProtectedRoute allowedRoles={['Auditor']}>
                <AuditPage />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>

      <footer className="bg-white py-3 border-top mt-auto text-center small text-muted">
        <div className="container">
          <span>Robotic Arm Performance Analysis and Reporting System</span>
        </div>
      </footer>
    </div>
  );
}
