import React, { useState } from 'react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function DataEntryPage() {
  const { user } = useAuth();

  // Section A: CSV Batch Upload State
  const [csvFile, setCsvFile] = useState(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadReceipt, setUploadReceipt] = useState(null);
  const [uploadError, setUploadError] = useState('');

  // Section B: Manual Telemetry Entry State
  const [cycleNo, setCycleNo] = useState('');
  const [toolCurrent, setToolCurrent] = useState('0.4500');
  const [protectiveStop, setProtectiveStop] = useState('0');
  const [gripLost, setGripLost] = useState('0');

  // J0 to J5 joints
  const defaultJoints = [
    { joint_no: 0, current: '2.1000', temp: '42.50', speed: '0.8000' },
    { joint_no: 1, current: '5.4000', temp: '48.20', speed: '1.2000' },
    { joint_no: 2, current: '3.8000', temp: '45.10', speed: '0.6000' },
    { joint_no: 3, current: '1.5000', temp: '38.00', speed: '1.5000' },
    { joint_no: 4, current: '0.9000', temp: '34.20', speed: '0.3000' },
    { joint_no: 5, current: '0.7000', temp: '31.50', speed: '0.2000' }
  ];
  const [joints, setJoints] = useState(defaultJoints);

  const [manualLoading, setManualLoading] = useState(false);
  const [manualReceipt, setManualReceipt] = useState(null);
  const [manualError, setManualError] = useState('');

  // Handle CSV Upload
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setCsvFile(e.target.files[0]);
      setUploadError('');
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      setUploadError('Please select a valid CSV telemetry file to upload.');
      return;
    }

    setUploadLoading(true);
    setUploadError('');
    setUploadReceipt(null);

    const formData = new FormData();
    formData.append('csvFile', csvFile);

    try {
      const res = await api.post('/batches/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data.ok) {
        setUploadReceipt(res.data.data);
        setCsvFile(null);
      }
    } catch (err) {
      setUploadError(err.response?.data?.message || 'CSV Ingestion failed.');
    } finally {
      setUploadLoading(false);
    }
  };

  // Handle Manual Entry change
  const handleJointChange = (index, field, val) => {
    const updated = [...joints];
    updated[index][field] = val;
    setJoints(updated);
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setManualLoading(true);
    setManualError('');
    setManualReceipt(null);

    const payload = {
      cycleNo: Number(cycleNo),
      toolCurrent: Number(toolCurrent),
      protectiveStop: Number(protectiveStop),
      gripLost: Number(gripLost),
      joints: joints.map(j => ({
        joint_no: j.joint_no,
        current: Number(j.current),
        temp: Number(j.temp),
        speed: Number(j.speed)
      }))
    };

    try {
      const res = await api.post('/records/manual', payload);
      if (res.data.ok) {
        setManualReceipt(res.data.data);
        setCycleNo(''); // clear for next entry
      }
    } catch (err) {
      setManualError(err.response?.data?.message || 'Validation failed. Ensure hard limits are met.');
    } finally {
      setManualLoading(false);
    }
  };

  return (
    <div className="container-fluid px-3 px-md-4 py-4">
      {/* Page Header */}
      <div className="mb-4 pb-2 border-bottom">
        <h2 className="fw-bold mb-1 text-dark">
          <i className="bi bi-cloud-arrow-up text-primary me-2"></i>Data Entry &amp; Ingestion Hub
        </h2>
        <p className="text-muted small mb-0">
          Upload UR3 cobot telemetry CSV batches or record individual cycle measurements.
        </p>
      </div>

      <div className="row g-4">
        {/* Section A: Batch CSV Ingestion */}
        <div className="col-lg-6">
          <div className="card shadow-sm border-0 h-100">
            <div className="card-header card-header-styled py-3">
              <span className="fw-bold text-dark">Batch CSV Telemetry Upload</span>
            </div>

            <div className="card-body p-4">
              <p className="text-muted small mb-3">
                Upload raw UR3 cobot telemetry batches. Records are validated against physical bounds, and invalid rows are quarantined to the excluded records log.
              </p>

              {uploadError && (
                <div className="alert alert-danger py-2 small d-flex align-items-center mb-3">
                  <i className="bi bi-exclamation-octagon-fill me-2 fs-5"></i>
                  <div>{uploadError}</div>
                </div>
              )}

              {/* Upload Receipt Card */}
              {uploadReceipt && (
                <div className="alert alert-success border-success mb-3 p-3 shadow-sm">
                  <div className="d-flex align-items-center mb-2">
                    <i className="bi bi-receipt text-success fs-3 me-2"></i>
                    <h6 className="fw-bold mb-0 text-success">Live Upload Receipt — Batch #{uploadReceipt.batch_id}</h6>
                  </div>

                  <div className="row g-2 text-dark mt-2">
                    <div className="col-4">
                      <div className="p-2 bg-light rounded text-center">
                        <small className="text-muted d-block">Total Received</small>
                        <strong className="fs-5">{uploadReceipt.total_rows}</strong>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="p-2 bg-success bg-opacity-10 text-success rounded text-center">
                        <small className="d-block">Valid Stored</small>
                        <strong className="fs-5">{uploadReceipt.valid_rows}</strong>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="p-2 bg-danger bg-opacity-10 text-danger rounded text-center">
                        <small className="d-block">Quarantined</small>
                        <strong className="fs-5">{uploadReceipt.excluded_rows}</strong>
                      </div>
                    </div>
                  </div>

                  <small className="text-muted d-block mt-2">
                    <i className="bi bi-info-circle me-1"></i>
                    Quarantined records are visible in the Quality Audit Log for inspection by QA Auditors.
                  </small>
                </div>
              )}

              <form onSubmit={handleUploadSubmit}>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Select Telemetry CSV File</label>
                  <input
                    type="file"
                    className="form-control"
                    accept=".csv"
                    onChange={handleFileChange}
                    required
                  />
                  <div className="form-text small">
                    Accepts UR3 telemetry format: <code>ur3_cobotops_batch.csv</code> (~500 rows with 6 joints).
                  </div>
                </div>

                <div className="p-3 bg-light rounded mb-3 small">
                  <div className="fw-bold text-secondary mb-1">
                    <i className="bi bi-shield-check text-success me-1"></i>Validation Bounds Enforced on Upload:
                  </div>
                  <ul className="mb-0 ps-3 text-muted">
                    <li><strong>Cycle Number:</strong> <code>&gt;= 1</code> (0 or negative rows quarantined)</li>
                    <li><strong>Joint Temperature:</strong> -10.0°C to 150.0°C</li>
                    <li><strong>Joint Current:</strong> 0.0A to 25.0A</li>
                    <li><strong>Fault Flags:</strong> Strictly binary <code>(0, 1)</code></li>
                  </ul>
                </div>

                <button type="submit" className="btn btn-primary w-100 py-2 fw-semibold" disabled={uploadLoading}>
                  {uploadLoading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                      Ingesting &amp; Validating Records...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-cloud-arrow-up-fill me-2"></i>Ingest CSV Batch
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Section B: Manual Cycle Telemetry Entry */}
        <div className="col-lg-6">
          <div className="card shadow-sm border-0 h-100">
            <div className="card-header card-header-styled py-3">
              <span className="fw-bold text-dark">Manual Single-Cycle Telemetry Entry</span>
            </div>

            <div className="card-body p-4">
              <p className="text-muted small mb-3">
                Record individual cycle telemetry with automatic range validation and status classification.
              </p>

              {manualError && (
                <div className="alert alert-danger py-2 small d-flex align-items-center mb-3">
                  <i className="bi bi-exclamation-triangle-fill me-2 fs-5"></i>
                  <div>{manualError}</div>
                </div>
              )}

              {manualReceipt && (
                <div className="alert alert-success border-success py-2 mb-3">
                  <i className="bi bi-check-circle-fill me-2"></i>
                  <strong>Cycle #{manualReceipt.cycle_no} successfully saved!</strong> Classified status:
                  <span className="badge bg-dark ms-2">{manualReceipt.derived_status}</span>
                </div>
              )}

              <form onSubmit={handleManualSubmit}>
                <div className="row g-2 mb-3">
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Cycle Number (&gt;= 1)</label>
                    <input
                      type="number"
                      min="1"
                      className="form-control form-control-sm"
                      placeholder="e.g. 501"
                      value={cycleNo}
                      onChange={(e) => setCycleNo(e.target.value)}
                      required
                    />
                  </div>

                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Tool Current (A)</label>
                    <input
                      type="number"
                      step="0.0001"
                      className="form-control form-control-sm"
                      value={toolCurrent}
                      onChange={(e) => setToolCurrent(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="row g-2 mb-3">
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Robot Protective Stop</label>
                    <select
                      className="form-select form-select-sm"
                      value={protectiveStop}
                      onChange={(e) => setProtectiveStop(e.target.value)}
                    >
                      <option value="0">0 - Nominal (No Estop)</option>
                      <option value="1">1 - Tripped (Interrupted)</option>
                    </select>
                  </div>

                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold">Grip Lost Flag</label>
                    <select
                      className="form-select form-select-sm"
                      value={gripLost}
                      onChange={(e) => setGripLost(e.target.value)}
                    >
                      <option value="0">0 - Grip Maintained</option>
                      <option value="1">1 - Grip Lost (Failed)</option>
                    </select>
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold text-secondary">
                    Joints Telemetry Matrix (J0 - J5)
                  </label>
                  <div className="table-responsive">
                    <table className="table table-sm table-bordered align-middle small mb-0">
                      <thead className="table-light">
                        <tr>
                          <th>Joint</th>
                          <th>Current (A) [0-25]</th>
                          <th>Temp (°C) [-10 to 150]</th>
                          <th>Speed (rad/s)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {joints.map((j, idx) => (
                          <tr key={j.joint_no}>
                            <td className="fw-semibold text-muted">J{j.joint_no}</td>
                            <td>
                              <input
                                type="number"
                                step="0.0001"
                                className="form-control form-control-sm py-0"
                                value={j.current}
                                onChange={(e) => handleJointChange(idx, 'current', e.target.value)}
                                required
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.01"
                                className="form-control form-control-sm py-0"
                                value={j.temp}
                                onChange={(e) => handleJointChange(idx, 'temp', e.target.value)}
                                required
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.0001"
                                className="form-control form-control-sm py-0"
                                value={j.speed}
                                onChange={(e) => handleJointChange(idx, 'speed', e.target.value)}
                                required
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <button type="submit" className="btn btn-dark w-100 py-2 fw-semibold" disabled={manualLoading}>
                  {manualLoading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                      Saving Telemetry...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-check2-circle me-1"></i>Validate &amp; Save Cycle Record
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
