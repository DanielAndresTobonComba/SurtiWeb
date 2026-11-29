import { ROLES } from '../domain/Account.js';

export class CreateAccountUseCase {
  /** @param {import('../domain/AccountRepository.js').AccountRepository} accountRepository */
  constructor(accountRepository) {
    this.accountRepository = accountRepository;
  }

  /**
   * The admin never chooses the password: the new user gets an email to set
   * their own, so only they know it.
   * @returns {Promise<{ account: import('../domain/Account.js').Account, invitationSent: boolean }>}
   */
  async execute({ displayName, email, role }) {
    if (!displayName || !email) {
      throw new Error('Completa todos los campos');
    }
    if (!(role in ROLES)) {
      throw new Error('Selecciona un rol válido');
    }
    // Firebase stores emails in lowercase; the profile must match it.
    return this.accountRepository.create({ displayName, email: email.trim().toLowerCase(), role });
  }
}
