import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import KPIStatCard from '../components/KPIStatCard';

export default function DashboardPage() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState(null);
  const [error, setError] = useState('');

  // Quick range controls
  const [cycleStart, setCycleStart] = useState('');
  const [cycleEnd, setCycleEnd] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const fetchSummary = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (cycleStart) params.append('cycle_start', cycleStart);
      if (cycleEnd) params.append('cycle_end', cycleEnd);
      if (statusFilter && statusFilter !== 'ALL') params.append('status_filter', statusFilter);

      const res = await api.get(`/reports/summary?${params.toString()}`);
      if (res.data.ok) {
        setReportData(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load MIS summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    fetchSummary();
  };

  const handleResetFilters = () => {
    setCycleStart('');
    setCycleEnd('');
    setStatusFilter('ALL');
    setTimeout(() => {
      api.get('/reports/summary').then((res) => {
        if (res.data.ok) setReportData(res.data.data);
      });
    }, 50);
  };

  const kpis = reportData?.kpis;
  const dual = reportData?.dual_verification;
  const isNA = kpis?.is_na || kpis?.total_eligible === 0;

  return (
    <div className="container-fluid px-3 px-md-4 py-4">
      {/* Page Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 pb-2 border-bottom">
        <div>
          <h2 className="fw-bold mb-1 text-dark">
            <i className="bi bi-speedometer2 text-primary me-2"></i>CobotOps Performance Dashboard
          </h2>
          <p className="text-muted small mb-0">
            Operational telemetry summary, verified calculations, and cycle performance overview.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2 mt-3 mt-md-0">
          <Link to="/reports" className="btn btn-primary btn-sm">
            <i className="bi bi-graph-up me-1"></i>Detailed Reports
          </Link>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-body py-2 px-3">
          <form onSubmit={handleFilterSubmit} className="row g-2 align-items-center">
            <div className="col-auto">
              <span className="small fw-semibold text-secondary">
                <i className="bi bi-funnel me-1"></i>Filter Range:
              </span>
            </div>

            <div className="col-6 col-sm-auto">
              <input
                type="number"
                className="form-control form-control-sm"
                placeholder="Cycle Start (e.g. 1)"
                value={cycleStart}
                onChange={(e) => setCycleStart(e.target.value)}
              />
            </div>

            <div className="col-6 col-sm-auto">
              <input
                type="number"
                className="form-control form-control-sm"
                placeholder="Cycle End (e.g. 500)"
                value={cycleEnd}
                onChange={(e) => setCycleEnd(e.target.value)}
              />
            </div>

            <div className="col-12 col-sm-auto">
              <select
                className="form-select form-select-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Operational Statuses</option>
                <option value="Completed">Completed Only (Nominal)</option>
                <option value="Failed">Failed Only (Grip Lost)</option>
                <option value="Interrupted">Interrupted Only (Protective Stop)</option>
              </select>
            </div>

            <div className="col-auto d-flex gap-2">
              <button type="submit" className="btn btn-dark btn-sm">
                Apply Range
              </button>
              <button type="button" onClick={handleResetFilters} className="btn btn-outline-secondary btn-sm">
                Reset
              </button>
            </div>

            {loading && (
              <div className="col-auto ms-auto">
                <span className="spinner-border spinner-border-sm text-primary me-2"></span>
                <small className="text-muted">Computing...</small>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Prominent Rule R-08 Zero Denominator Banner */}
      {isNA && (
        <div className="alert alert-warning border-warning shadow-sm mb-4 p-3" role="alert">
          <div className="d-flex align-items-center">
            <i className="bi bi-exclamation-octagon-fill fs-2 text-warning me-3"></i>
            <div>
              <h5 className="alert-heading fw-bold mb-1">
                No Eligible Operations in Selected Range
              </h5>
              <p className="mb-0 small">
                The selected cycle filter range contains <strong>0 eligible operations</strong>. Percentages are displayed as <code>'Not Applicable (N/A)'</code> to avoid division-by-zero or misleading 0.00% values.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Dual Verification & Thermal Alerts Header Ribbon */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-3 bg-white rounded-3 shadow-sm border mb-4">
        <div className="d-flex align-items-center gap-2">
          <span className="text-secondary small fw-semibold">
            <i className="bi bi-shield-check me-1"></i>Calculation Verification:
          </span>
          {dual?.status === 'MATCH' ? (
            <span className="badge dual-badge-match px-3 py-2">
              <i className="bi bi-check-circle-fill me-1"></i>VERIFIED MATCH (Δ = {dual.delta})
            </span>
          ) : dual?.status === 'N/A' ? (
            <span className="badge bg-secondary px-3 py-2">
              <i className="bi bi-slash-circle me-1"></i>VERIFICATION N/A (N = 0)
            </span>
          ) : (
            <span className="badge dual-badge-mismatch px-3 py-2">
              <i className="bi bi-exclamation-triangle-fill me-1"></i>DISCREPANCY DETECTED (Δ = {dual?.delta})
            </span>
          )}
          <small className="text-muted d-none d-md-inline" style={{ fontSize: '0.78rem' }}>
            [Primary: {dual?.method_a_pct ?? 'N/A'}% vs. SQL Cross-Check: {dual?.method_b_pct ?? 'N/A'}%]
          </small>
        </div>

        {kpis?.has_thermal_warnings && (
          <div>
            <span className="badge thermal-badge px-3 py-2">
              <i className="bi bi-thermometer-high me-1"></i>
              Thermal Alert: {kpis.thermal_warning_count} High-Temp Cycle(s) &gt; 85°C
            </span>
          </div>
        )}
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-xl-3">
          <KPIStatCard
            title="Total Eligible Operations (N)"
            value={kpis?.total_eligible ?? 0}
            count={kpis?.total_eligible ?? 0}
            icon="bi-collection-play-fill"
            borderVariant="primary"
            textVariant="primary"
            subtitle="Validated operational cycles"
            isNA={false}
          />
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <KPIStatCard
            title="Nominal Completion Rate (C)"
            value={kpis?.completed_pct}
            count={kpis?.completed_count}
            icon="bi-check2-circle"
            borderVariant="success"
            textVariant="success"
            subtitle="No protective stop or grip loss"
            isNA={isNA}
          />
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <KPIStatCard
            title="Grip Failure Rate (F)"
            value={kpis?.failed_pct}
            count={kpis?.failed_count}
            icon="bi-x-octagon-fill"
            borderVariant="danger"
            textVariant="danger"
            subtitle="Grip lost without protective stop"
            isNA={isNA}
          />
        </div>

        <div className="col-12 col-sm-6 col-xl-3">
          <KPIStatCard
            title="Interruption Rate (I)"
            value={kpis?.interrupted_pct}
            count={kpis?.interrupted_count}
            icon="bi-shield-fill-exclamation"
            borderVariant="warning"
            textVariant="warning"
            subtitle="Protective stop triggered"
            isNA={isNA}
          />
        </div>
      </div>

      {/* Recent Cycles Preview Table */}
      <div className="card shadow-sm border-0">
        <div className="card-header card-header-styled d-flex justify-content-between align-items-center py-3">
          <div className="d-flex align-items-center">
            <i className="bi bi-table text-primary me-2"></i>
            <span className="fw-bold text-dark">Recent Telemetry Cycles Preview</span>
          </div>

          <Link to="/reports" className="btn btn-outline-primary btn-sm">
            View All Records <i className="bi bi-arrow-right ms-1"></i>
          </Link>
        </div>

        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>Cycle No</th>
                  <th>Recorded At</th>
                  <th>Derived Status</th>
                  <th>Peak Temp (°C)</th>
                  <th>Peak Current (A)</th>
                  <th>Tool Current (A)</th>
                  <th>Safety Flags</th>
                </tr>
              </thead>
              <tbody>
                {reportData?.records && reportData.records.length > 0 ? (
                  reportData.records.slice(0, 8).map((r) => (
                    <tr key={r.record_id || r.cycle_no}>
                      <td className="fw-bold">#{r.cycle_no}</td>
                      <td className="text-muted">{r.recorded_at}</td>
                      <td>
                        {r.derived_status === 'Completed' && (
                          <span className="badge bg-success-subtle text-success border border-success-subtle px-2 py-1">
                            <i className="bi bi-check-circle me-1"></i>Completed
                          </span>
                        )}
                        {r.derived_status === 'Failed' && (
                          <span className="badge bg-danger-subtle text-danger border border-danger-subtle px-2 py-1">
                            <i className="bi bi-x-circle me-1"></i>Failed
                          </span>
                        )}
                        {r.derived_status === 'Interrupted' && (
                          <span className="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
                            <i className="bi bi-exclamation-triangle me-1"></i>Interrupted
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={r.peak_temp > 85 ? 'text-danger fw-bold' : ''}>
                          {Number(r.peak_temp).toFixed(2)}°C
                        </span>
                        {r.peak_temp > 85 && (
                          <span className="badge thermal-badge ms-1" style={{ fontSize: '0.65rem' }}>High</span>
                        )}
                      </td>
                      <td>{Number(r.peak_current).toFixed(4)} A</td>
                      <td>{Number(r.tool_current).toFixed(4)} A</td>
                      <td>
                        <span className="text-muted me-2">E-Stop: {r.protective_stop}</span>
                        <span className="text-muted">Grip: {r.grip_lost}</span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="text-center py-4 text-muted">
                      No telemetry operations matching current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
