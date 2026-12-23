import React, { useState, useEffect } from 'react';
import api from '../api/client';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

export default function ReportsPage() {
  const [loading, setLoading] = useState(true);
  const [reportData, setReportData] = useState(null);
  const [error, setError] = useState('');

  // Filters & Merge Sort options
  const [cycleStart, setCycleStart] = useState('');
  const [cycleEnd, setCycleEnd] = useState('');
  const [selectedJoint, setSelectedJoint] = useState('0');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState('cycle_no');
  const [sortDir, setSortDir] = useState('asc');

  const fetchReports = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (cycleStart) params.append('cycle_start', cycleStart);
      if (cycleEnd) params.append('cycle_end', cycleEnd);
      if (statusFilter && statusFilter !== 'ALL') params.append('status_filter', statusFilter);
      if (selectedJoint) params.append('joint_no', selectedJoint);
      params.append('sort_key', sortKey);
      params.append('sort_dir', sortDir);

      const res = await api.get(`/reports/summary?${params.toString()}`);
      if (res.data.ok) {
        setReportData(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load report analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [sortKey, sortDir, selectedJoint]);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    fetchReports();
  };

  const handleReset = () => {
    setCycleStart('');
    setCycleEnd('');
    setSelectedJoint('0');
    setStatusFilter('ALL');
    setSortKey('cycle_no');
    setSortDir('asc');
    setTimeout(() => {
      api.get('/reports/summary').then(res => {
        if (res.data.ok) setReportData(res.data.data);
      });
    }, 50);
  };

  const kpis = reportData?.kpis;
  const dual = reportData?.dual_verification;
  const charts = reportData?.charts;
  const records = reportData?.records || [];

  return (
    <div className="container-fluid px-3 px-md-4 py-4">
      {/* Page Title */}
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 pb-2 border-bottom">
        <div>
          <h2 className="fw-bold mb-1 text-dark">
            <i className="bi bi-graph-up-arrow text-primary me-2"></i>Performance Reports &amp; Analytics
          </h2>
          <p className="text-muted small mb-0">
            Filtered cycle telemetry, interactive performance charts, and verified summary records.
          </p>
        </div>

        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0">
          {dual?.status === 'MATCH' && (
            <span className="badge dual-badge-match px-3 py-2">
              <i className="bi bi-check2-all me-1"></i>Calculations Verified
            </span>
          )}
        </div>
      </div>

      {/* Filter and Merge Sort Bar */}
      <div className="card shadow-sm border-0 mb-4">
        <div className="card-body p-3">
          <form onSubmit={handleFilterSubmit} className="row g-3 align-items-end">
            <div className="col-6 col-md-2">
              <label className="form-label small fw-semibold">Cycle Start</label>
              <input
                type="number"
                className="form-control form-control-sm"
                placeholder="Start (e.g. 1)"
                value={cycleStart}
                onChange={(e) => setCycleStart(e.target.value)}
              />
            </div>

            <div className="col-6 col-md-2">
              <label className="form-label small fw-semibold">Cycle End</label>
              <input
                type="number"
                className="form-control form-control-sm"
                placeholder="End (e.g. 500)"
                value={cycleEnd}
                onChange={(e) => setCycleEnd(e.target.value)}
              />
            </div>

            <div className="col-6 col-md-2">
              <label className="form-label small fw-semibold">Joint Focus</label>
              <select
                className="form-select form-select-sm"
                value={selectedJoint}
                onChange={(e) => setSelectedJoint(e.target.value)}
              >
                <option value="0">J0 (Base)</option>
                <option value="1">J1 (Shoulder)</option>
                <option value="2">J2 (Elbow)</option>
                <option value="3">J3 (Wrist 1)</option>
                <option value="4">J4 (Wrist 2)</option>
                <option value="5">J5 (Wrist 3)</option>
              </select>
            </div>

            <div className="col-6 col-md-2">
              <label className="form-label small fw-semibold">Status Filter</label>
              <select
                className="form-select form-select-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="Completed">Completed Only</option>
                <option value="Failed">Failed (Grip Lost)</option>
                <option value="Interrupted">Interrupted (E-Stop)</option>
              </select>
            </div>

            {/* Sort Order Selector */}
            <div className="col-12 col-md-3">
              <label className="form-label small fw-semibold text-primary">
                <i className="bi bi-sort-down me-1"></i>Sort Order
              </label>
              <select
                className="form-select form-select-sm"
                value={`${sortKey}_${sortDir}`}
                onChange={(e) => {
                  const [k, d] = e.target.value.split('_');
                  setSortKey(k === 'peak' ? (e.target.value.includes('temp') ? 'peak_temp' : 'peak_current') : k);
                  setSortDir(d);
                }}
              >
                <option value="cycle_no_asc">Chronological Cycle (Ascending)</option>
                <option value="cycle_no_desc">Chronological Cycle (Descending)</option>
                <option value="peak_temp_desc">Peak Joint Temp (Highest First)</option>
                <option value="peak_temp_asc">Peak Joint Temp (Lowest First)</option>
                <option value="peak_current_desc">Peak Joint Current (Highest First)</option>
                <option value="peak_current_asc">Peak Joint Current (Lowest First)</option>
              </select>
            </div>

            <div className="col-auto d-flex gap-2">
              <button type="submit" className="btn btn-primary btn-sm">
                <i className="bi bi-search me-1"></i>Filter
              </button>
              <button type="button" onClick={handleReset} className="btn btn-outline-secondary btn-sm">
                Reset
              </button>
            </div>
          </form>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger py-2 small mb-4">{error}</div>
      )}

      {/* 3 Interactive Chart.js Visuals */}
      <div className="row g-4 mb-4">
        {/* Chart 1: Grouped/Stacked Bar Chart */}
        <div className="col-lg-6">
          <div className="card shadow-sm border-0 h-100">
            <div className="card-header card-header-styled py-3">
              <span className="fw-bold text-dark">Status Distribution Across Cycle Buckets</span>
            </div>
            <div className="card-body p-3">
              {charts?.chart1?.labels?.length > 0 ? (
                <div style={{ height: '280px' }}>
                  <Bar
                    data={charts.chart1}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { position: 'top' },
                        title: { display: false }
                      },
                      scales: {
                        x: { stacked: true },
                        y: { stacked: true, beginAtZero: true }
                      }
                    }}
                  />
                </div>
              ) : (
                <div className="text-center py-5 text-muted">No data available for Chart 1.</div>
              )}
            </div>
          </div>
        </div>

        {/* Chart 2: Telemetry Trends Line Chart */}
        <div className="col-lg-6">
          <div className="card shadow-sm border-0 h-100">
            <div className="card-header card-header-styled py-3">
              <span className="fw-bold text-dark">
                Joint J{selectedJoint} Temperature &amp; Current Trends
              </span>
            </div>
            <div className="card-body p-3">
              {charts?.chart2?.labels?.length > 0 ? (
                <div style={{ height: '280px' }}>
                  <Line
                    data={charts.chart2}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      interaction: { mode: 'index', intersect: false },
                      scales: {
                        yTemp: {
                          type: 'linear',
                          display: true,
                          position: 'left',
                          title: { display: true, text: 'Temperature (°C)' }
                        },
                        yCurrent: {
                          type: 'linear',
                          display: true,
                          position: 'right',
                          title: { display: true, text: 'Current (A)' },
                          grid: { drawOnChartArea: false }
                        }
                      }
                    }}
                  />
                </div>
              ) : (
                <div className="text-center py-5 text-muted">No trend data available for Chart 2.</div>
              )}
            </div>
          </div>
        </div>

        {/* Chart 3: Joint-to-Joint Min, Mean, Max Comparison */}
        <div className="col-12">
          <div className="card shadow-sm border-0">
            <div className="card-header card-header-styled py-3">
              <span className="fw-bold text-dark">
                Joint-to-Joint (J0 to J5) Thermal Comparison (Min, Mean, Max °C)
              </span>
            </div>
            <div className="card-body p-3">
              {charts?.chart3?.labels?.length > 0 ? (
                <div style={{ height: '260px' }}>
                  <Bar
                    data={charts.chart3}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { position: 'top' }
                      },
                      scales: {
                        y: { beginAtZero: false, title: { display: true, text: 'Temperature (°C)' } }
                      }
                    }}
                  />
                </div>
              ) : (
                <div className="text-center py-5 text-muted">No data available for Chart 3.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sorted Cycle & Joint Summary Table */}
      <div className="card shadow-sm border-0">
        <div className="card-header card-header-styled d-flex flex-wrap justify-content-between align-items-center py-3">
          <div>
            <span className="fw-bold text-dark">Cycle Telemetry Table</span>
          </div>

          <div className="small text-muted mt-2 mt-md-0">
            Showing top {records.length} sorted cycles
          </div>
        </div>

        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0 small">
              <thead className="table-light">
                <tr>
                  <th>Cycle No</th>
                  <th>Timestamp</th>
                  <th>Derived Status</th>
                  <th>Peak Temp (°C)</th>
                  <th>Peak Current (A)</th>
                  <th>Tool Curr (A)</th>
                  <th>J0-J5 Temp (°C)</th>
                  <th>Thermal Status</th>
                </tr>
              </thead>
              <tbody>
                {records.length > 0 ? (
                  records.map((r) => {
                    const isHot = r.peak_temp > 85.0;
                    return (
                      <tr key={r.record_id || r.cycle_no} className={isHot ? 'table-warning bg-opacity-25' : ''}>
                        <td className="fw-bold">#{r.cycle_no}</td>
                        <td className="text-muted">{r.recorded_at}</td>
                        <td>
                          {r.derived_status === 'Completed' && (
                            <span className="badge bg-success px-2 py-1">Completed</span>
                          )}
                          {r.derived_status === 'Failed' && (
                            <span className="badge bg-danger px-2 py-1">Failed (Grip Lost)</span>
                          )}
                          {r.derived_status === 'Interrupted' && (
                            <span className="badge bg-warning text-dark px-2 py-1">Interrupted (E-Stop)</span>
                          )}
                        </td>
                        <td className={isHot ? 'text-danger fw-bold' : ''}>
                          {Number(r.peak_temp).toFixed(2)}°C
                        </td>
                        <td>{Number(r.peak_current).toFixed(4)} A</td>
                        <td>{Number(r.tool_current).toFixed(4)} A</td>
                        <td>
                          <div className="d-flex gap-1">
                            {(r.joints || []).map((j) => (
                              <span
                                key={j.joint_no}
                                className={`badge ${j.temp_celsius > 85 ? 'bg-danger' : 'bg-light text-dark border'}`}
                                title={`Joint J${j.joint_no}: ${j.temp_celsius}°C, ${j.current_amp}A`}
                                style={{ fontSize: '0.68rem' }}
                              >
                                J{j.joint_no}: {Number(j.temp_celsius).toFixed(0)}°
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          {isHot ? (
                            <span className="badge thermal-badge px-2 py-1">
                              <i className="bi bi-exclamation-triangle-fill me-1"></i>High Temp (&gt;85°C)
                            </span>
                          ) : (
                            <span className="text-muted small">Nominal</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="8" className="text-center py-4 text-muted">
                      No records found for specified range.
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
