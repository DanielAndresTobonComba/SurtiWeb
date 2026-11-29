import { LoginThrottle } from '../domain/LoginThrottle.js';

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;
const KEY_PREFIX = 'surtiweb.loginFailures';

// Adapter: counts failed logins per email in this browser and pauses that
// email for LOCK_MINUTES after MAX_FAILED_ATTEMPTS. It slows down guessing
// from the app itself; Firebase also throttles repeated failures on its
// servers (auth/too-many-requests), which also covers direct API calls.
export class LocalStorageLoginThrottle extends LoginThrottle {
  _key(email) {
    return `${KEY_PREFIX}.${String(email).trim().toLowerCase()}`;
  }

  _read(email) {
    try {
      return JSON.parse(localStorage.getItem(this._key(email))) || { count: 0, lockedUntil: 0 };
    } catch {
      return { count: 0, lockedUntil: 0 };
    }
  }

  remainingLockMs(email) {
    return Math.max(0, this._read(email).lockedUntil - Date.now());
  }

  recordFailure(email) {
    const state = this._read(email);
    state.count += 1;
    if (state.count >= MAX_FAILED_ATTEMPTS) {
      state.lockedUntil = Date.now() + LOCK_MINUTES * 60_000;
      state.count = 0;
    }
    localStorage.setItem(this._key(email), JSON.stringify(state));
    return MAX_FAILED_ATTEMPTS - state.count;
  }

  reset(email) {
    localStorage.removeItem(this._key(email));
  }
}
