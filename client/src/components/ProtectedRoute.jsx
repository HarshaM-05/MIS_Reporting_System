import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Forbidden403 from './Forbidden403';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center py-5">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    let requiredRoleLabel = allowedRoles.join(' / ');
    if (allowedRoles.includes('Auditor') && !allowedRoles.includes('Operator')) {
      requiredRoleLabel = 'QA Auditor';
    } else if (allowedRoles.includes('Operator') && !allowedRoles.includes('Auditor')) {
      requiredRoleLabel = 'Operator';
    }
    return <Forbidden403 requiredRole={requiredRoleLabel} />;
  }

  return children;
}
