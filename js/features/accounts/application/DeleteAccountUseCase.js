export class DeleteAccountUseCase {
  /** @param {import('../domain/AccountRepository.js').AccountRepository} accountRepository */
  constructor(accountRepository) {
    this.accountRepository = accountRepository;
  }

  /**
   * @param {import('../domain/Account.js').Account} account
   * @param {string} currentUid the administrator doing the deletion
   */
  async execute(account, currentUid) {
    // Also guarantees at least one administrator always remains.
    if (account.uid === currentUid) {
      throw new Error('No puedes eliminar tu propia cuenta');
    }
    await this.accountRepository.remove(account.uid);
  }
}
