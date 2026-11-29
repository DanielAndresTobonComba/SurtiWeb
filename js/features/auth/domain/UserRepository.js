// Port: resolves user accounts. Accounts are created by an administrator, not from the app. Implemented by an infrastructure adapter.
export class UserRepository {
  /** @returns {Promise<import('./User.js').User|null>} */
  async findByCredentials(_email, _password) {
    throw new Error('UserRepository.findByCredentials() not implemented');
  }

  /** Emails a reset link if the account exists; silently does nothing otherwise. */
  async sendPasswordReset(_email) {
    throw new Error('UserRepository.sendPasswordReset() not implemented');
  }
}
