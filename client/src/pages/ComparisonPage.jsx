import React, { useState, useEffect } from 'react';
import api from '../api/client';

export default function ComparisonPage() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // Period inputs
  const [periodAStart, setPeriodAStart] = useState('1');
  const [periodAEnd, setPeriodAEnd] = useState('250');
  const [periodBStart, setPeriodBStart] = useState('251');
  const [periodBEnd, setPeriodBEnd] = useState('500');

  const fetchComparison = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        periodA_start: periodAStart,
        periodA_end: periodAEnd,
        periodB_start: periodBStart,
        periodB_end: periodBEnd
      });

      const res = await api.get(`/reports/comparison?${params.toString()}`);
      if (res.data.ok) {
        setData(res.data.data.comparison);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to compute period comparison.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComparison();
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    fetchComparison();
  };

  const pA = data?.period_a;
  const pB = data?.period_b;
  const d = data?.deltas;

  return (
    <div className="container-fluid px-3 px-md-4 py-4">
      {/* Page Title */}
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 pb-2 border-bottom">
        <div>
          <h2 className="fw-bold mb-1 text-dark">
            <i className="bi bi-layout-split text-primary me-2"></i>Period Comparison Report
          </h2>
          <p className="text-muted small mb-0">
            Side-by-side performance comparison across two operational cycle ranges with Delta (Δ) computation.
          </p>
        </div>
      </div>

      {/* Period Selection Controls */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-body p-4">
          <form onSubmit={handleSubmit}>
            <div className="row g-3 align-items-end">
              <div className="col-md-5">
                <div className="p-3 bg-light rounded border">
                  <div className="fw-bold text-primary mb-2">
                    <i className="bi bi-calendar-event me-1"></i>Period A (Baseline)
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label small text-muted">Cycle Start</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={periodAStart}
                        onChange={(e) => setPeriodAStart(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small text-muted">Cycle End</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={periodAEnd}
                        onChange={(e) => setPeriodAEnd(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-md-5">
                <div className="p-3 bg-light rounded border">
                  <div className="fw-bold text-success mb-2">
                    <i className="bi bi-calendar-check me-1"></i>Period B (Comparison Target)
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label small text-muted">Cycle Start</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={periodBStart}
                        onChange={(e) => setPeriodBStart(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small text-muted">Cycle End</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={periodBEnd}
                        onChange={(e) => setPeriodBEnd(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-md-2">
                <button type="submit" className="btn btn-primary w-100 py-2 fw-semibold" disabled={loading}>
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1" role="status"></span>
                      Comparing...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-arrow-left-right me-1"></i>Compute Δ
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger py-2 small mb-4">{error}</div>
      )}

      {/* Comparison Table */}
      {data && (
        <div className="card shadow-sm border-0 mb-4">
          <div className="card-header card-header-styled py-3 d-flex justify-content-between align-items-center">
            <span className="fw-bold text-dark">
              Comparative Summary (Period B vs. Period A)
            </span>
            <span className="badge bg-secondary">
              Formula: Δ = Period B Value - Period A Value
            </span>
          </div>

          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table table-bordered table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: '35%' }}>Operational Metric</th>
                    <th className="text-center text-primary" style={{ width: '20%' }}>
                      Period A (Cycles {periodAStart}–{periodAEnd})
                    </th>
                    <th className="text-center text-success" style={{ width: '20%' }}>
                      Period B (Cycles {periodBStart}–{periodBEnd})
                    </th>
                    <th className="text-center" style={{ width: '25%' }}>
                      Computed Delta (Δ)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="fw-semibold">
                      <i className="bi bi-collection me-2 text-secondary"></i>
                      Total Eligible Cycles (N)
                    </td>
                    <td className="text-center fw-bold">{pA?.total_eligible ?? 0}</td>
                    <td className="text-center fw-bold">{pB?.total_eligible ?? 0}</td>
                    <td className="text-center fw-bold">
                      <span className={d?.total_eligible >= 0 ? 'text-success' : 'text-danger'}>
                        {d?.total_eligible > 0 ? `+${d.total_eligible}` : d?.total_eligible}
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="fw-semibold">
                      <i className="bi bi-check2-circle me-2 text-success"></i>
                      Completion Rate (%)
                    </td>
                    <td className="text-center">
                      {typeof pA?.completed_pct === 'number' ? `${pA.completed_pct}%` : pA?.completed_pct}
                    </td>
                    <td className="text-center">
                      {typeof pB?.completed_pct === 'number' ? `${pB.completed_pct}%` : pB?.completed_pct}
                    </td>
                    <td className="text-center fw-bold">
                      <span className={String(d?.completed_pct).startsWith('+') ? 'text-success' : 'text-danger'}>
                        {d?.completed_pct}
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="fw-semibold">
                      <i className="bi bi-x-octagon me-2 text-danger"></i>
                      Failure Rate (%) — Grip Lost
                    </td>
                    <td className="text-center">
                      {typeof pA?.failed_pct === 'number' ? `${pA.failed_pct}%` : pA?.failed_pct}
                    </td>
                    <td className="text-center">
                      {typeof pB?.failed_pct === 'number' ? `${pB.failed_pct}%` : pB?.failed_pct}
                    </td>
                    <td className="text-center fw-bold">
                      <span className={String(d?.failed_pct).startsWith('+') ? 'text-danger' : 'text-success'}>
                        {d?.failed_pct}
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="fw-semibold">
                      <i className="bi bi-shield-exclamation me-2 text-warning"></i>
                      Interruption Rate (%) — Protective Stop
                    </td>
                    <td className="text-center">
                      {typeof pA?.interrupted_pct === 'number' ? `${pA.interrupted_pct}%` : pA?.interrupted_pct}
                    </td>
                    <td className="text-center">
                      {typeof pB?.interrupted_pct === 'number' ? `${pB.interrupted_pct}%` : pB?.interrupted_pct}
                    </td>
                    <td className="text-center fw-bold">
                      <span className={String(d?.interrupted_pct).startsWith('+') ? 'text-danger' : 'text-success'}>
                        {d?.interrupted_pct}
                      </span>
                    </td>
                  </tr>

                  <tr>
                    <td className="fw-semibold">
                      <i className="bi bi-thermometer-high me-2 text-warning"></i>
                      High-Temperature Cycles (&gt;85°C)
                    </td>
                    <td className="text-center">{pA?.thermal_warnings ?? 0}</td>
                    <td className="text-center">{pB?.thermal_warnings ?? 0}</td>
                    <td className="text-center fw-bold">
                      <span className={d?.thermal_warnings > 0 ? 'text-danger' : 'text-success'}>
                        {d?.thermal_warnings > 0 ? `+${d.thermal_warnings}` : d?.thermal_warnings}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
