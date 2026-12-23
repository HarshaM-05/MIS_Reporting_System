import React from 'react';

export default function KPIStatCard({
  title,
  value,
  count,
  icon,
  borderVariant = 'primary',
  textVariant = 'dark',
  subtitle,
  isNA = false
}) {
  return (
    <div className={`card kpi-card h-100 border-start border-4 border-${borderVariant}`}>
      <div className="card-body p-3">
        <div className="d-flex justify-content-between align-items-start">
          <div>
            <div className="text-uppercase text-muted fw-semibold small mb-1" style={{ fontSize: '0.75rem', letterSpacing: '0.5px' }}>
              {title}
            </div>
            
            {isNA ? (
              <div className="text-danger fw-bold fs-4 my-1">
                <i className="bi bi-slash-circle me-1"></i>N/A
              </div>
            ) : (
              <h3 className={`fw-bold text-${textVariant} mb-0`}>
                {typeof value === 'number' ? `${value}%` : value}
              </h3>
            )}

            {count !== undefined && !isNA && (
              <div className="text-muted small mt-1">
                <span>{count.toLocaleString()} cycles</span>
              </div>
            )}

            {subtitle && (
              <div className="text-secondary small mt-1" style={{ fontSize: '0.75rem' }}>
                {subtitle}
              </div>
            )}
          </div>

          <div className={`p-3 bg-${borderVariant} bg-opacity-10 text-${borderVariant} rounded-3`}>
            <i className={`bi ${icon} fs-4`}></i>
          </div>
        </div>
      </div>
    </div>
  );
}
