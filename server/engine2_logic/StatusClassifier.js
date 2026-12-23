/**
 * Engine 2: Core Logic Engine
 * StatusClassifier.js
 * 
 * Implements deterministic status classification based on robotic arm sensor flags:
 *  - Rule R-05 (Precedence): If protective_stop === 1 -> 'Interrupted'
 *    (Protective stop ALWAYS takes strict precedence over grip loss)
 *  - Rule R-06: Else if grip_lost === 1 and protective_stop === 0 -> 'Failed'
 *  - Rule R-07: Else (protective_stop === 0 and grip_lost === 0) -> 'Completed'
 */

export class StatusClassifier {
  /**
   * Deterministically classifies a robotic arm cycle's operational status.
   * 
   * @param {number|string|boolean} protectiveStop - Binary flag (0 or 1) indicating safety stop
   * @param {number|string|boolean} gripLost - Binary flag (0 or 1) indicating end-effector vacuum/grip loss
   * @returns {'Completed' | 'Failed' | 'Interrupted'}
   * @throws {Error} if inputs are invalid or out of binary bounds
   */
  static classify(protectiveStop, gripLost) {
    if (protectiveStop === null || protectiveStop === undefined || protectiveStop === '') {
      const err = new Error(`Rule R-04 Violation: protective_stop cannot be null or empty, received: ${protectiveStop}`);
      err.ruleId = 'R-04';
      err.code = 'INVALID_PROTECTIVE_STOP';
      throw err;
    }

    if (gripLost === null || gripLost === undefined || gripLost === '') {
      const err = new Error(`Rule R-04 Violation: grip_lost cannot be null or empty, received: ${gripLost}`);
      err.ruleId = 'R-04';
      err.code = 'INVALID_GRIP_LOST';
      throw err;
    }

    const ps = Number(protectiveStop);
    const gl = Number(gripLost);

    if (isNaN(ps) || (ps !== 0 && ps !== 1)) {
      const err = new Error(`Rule R-04 Violation: protective_stop must be binary (0 or 1), received: ${protectiveStop}`);
      err.ruleId = 'R-04';
      err.code = 'INVALID_PROTECTIVE_STOP';
      throw err;
    }

    if (isNaN(gl) || (gl !== 0 && gl !== 1)) {
      const err = new Error(`Rule R-04 Violation: grip_lost must be binary (0 or 1), received: ${gripLost}`);
      err.ruleId = 'R-04';
      err.code = 'INVALID_GRIP_LOST';
      throw err;
    }

    // Rule R-05: Protective Stop Precedence (Safety critical over mechanical failure)
    if (ps === 1) {
      return 'Interrupted';
    }

    // Rule R-06: Grip Lost with no protective stop
    if (gl === 1) {
      return 'Failed';
    }

    // Rule R-07: Standard Nominal Cycle
    return 'Completed';
  }
}
