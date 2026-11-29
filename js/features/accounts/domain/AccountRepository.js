// Port: manages the accounts that can use the app. Only administrators use it.
export class AccountRepository {
  /**
   * Accounts whose name or email has a word starting with `token`.
   * @returns {Promise<import('./Account.js').Account[]>}
   */
  async searchByToken(_token) {
    throw new Error('AccountRepository.searchByToken() not implemented');
  }

  /**
   * Creates the login and the profile, and emails the user a link to set their
   * own password.
   * @returns {Promise<{ account: import('./Account.js').Account, invitationSent: boolean }>}
   */
  async create(_data) {
    throw new Error('AccountRepository.create() not implemented');
  }

  async remove(_uid) {
    throw new Error('AccountRepository.remove() not implemented');
  }
}
