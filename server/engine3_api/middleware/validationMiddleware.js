/**
 * Engine 3: API & Presentation Engine
 * validationMiddleware.js
 * 
 * Server-side input validation enforcing Hard Rules R-01 to R-04 before DB operations.
 */

export function validateManualRecordInput(req, res, next) {
  const { cycleNo, protectiveStop, gripLost, joints, toolCurrent } = req.body;

  // Rule R-01
  const cNo = Number(cycleNo);
  if (!cycleNo || isNaN(cNo) || !Number.isInteger(cNo) || cNo < 1) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_CYCLE_NO',
      ruleId: 'R-01',
      message: `Hard Rule R-01 Violation: cycle_no must be a positive integer >= 1, received '${cycleNo}'`
    });
  }

  // Rule R-04: Protective Stop
  const ps = Number(protectiveStop);
  if (protectiveStop === undefined || isNaN(ps) || ![0, 1].includes(ps)) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_PROTECTIVE_STOP',
      ruleId: 'R-04',
      message: `Hard Rule R-04 Violation: protective_stop must be strictly 0 or 1, received '${protectiveStop}'`
    });
  }

  // Rule R-04: Grip Lost
  const gl = Number(gripLost);
  if (gripLost === undefined || isNaN(gl) || ![0, 1].includes(gl)) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_GRIP_LOST',
      ruleId: 'R-04',
      message: `Hard Rule R-04 Violation: grip_lost must be strictly 0 or 1, received '${gripLost}'`
    });
  }

  // Validate Joints array (6 joints)
  if (!Array.isArray(joints) || joints.length !== 6) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_JOINTS_COUNT',
      ruleId: 'R-02',
      message: 'Payload must include telemetry for exactly 6 joints (J0 to J5).'
    });
  }

  for (let j = 0; j < 6; j++) {
    const jm = joints[j];
    const curr = Number(jm.current);
    const temp = Number(jm.temp);
    const speed = Number(jm.speed);

    // Rule R-03: Current range
    if (jm.current === undefined || isNaN(curr) || curr < 0.0 || curr > 25.0) {
      return res.status(400).json({
        ok: false,
        code: 'CURRENT_OUT_OF_BOUNDS',
        ruleId: 'R-03',
        message: `Hard Rule R-03 Violation: Joint J${j} current must be between 0.0A and 25.0A, received '${jm.current}'`
      });
    }

    // Rule R-02: Temperature range
    if (jm.temp === undefined || isNaN(temp) || temp < -10.0 || temp > 150.0) {
      return res.status(400).json({
        ok: false,
        code: 'TEMP_OUT_OF_BOUNDS',
        ruleId: 'R-02',
        message: `Hard Rule R-02 Violation: Joint T${j} temperature must be between -10.0°C and 150.0°C, received '${jm.temp}'`
      });
    }

    // Speed check
    if (jm.speed === undefined || isNaN(speed)) {
      return res.status(400).json({
        ok: false,
        code: 'INVALID_SPEED',
        ruleId: 'R-03',
        message: `Joint J${j} speed must be a valid number, received '${jm.speed}'`
      });
    }
  }

  next();
}
