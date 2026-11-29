// Port: remembers failed logins per email so repeated guessing is paused.
export class LoginThrottle {
  /** @returns {number} milliseconds left in the lockout, 0 when not locked */
  remainingLockMs(_email) {
    throw new Error('LoginThrottle.remainingLockMs() not implemented');
  }
  recordFailure(_email) {
    throw new Error('LoginThrottle.recordFailure() not implemented');
  }
  reset(_email) {
    throw new Error('LoginThrottle.reset() not implemented');
  }
}
