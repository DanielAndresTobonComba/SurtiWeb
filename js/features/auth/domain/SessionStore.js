// Port: persists the current session between page loads.
export class SessionStore {
  /** @param {import('./User.js').User} _user */
  save(_user) {
    throw new Error('SessionStore.save() not implemented');
  }
  /** @returns {Promise<import('./User.js').User|null>} */
  async load() {
    throw new Error('SessionStore.load() not implemented');
  }
  async clear() {
    throw new Error('SessionStore.clear() not implemented');
  }
}
