import { queryToken, matchesAllWords } from '../domain/searchTokens.js';
import { MIN_SEARCH_LENGTH } from '../../../core/search.js';

export class SearchAccountsUseCase {
  /** @param {import('../domain/AccountRepository.js').AccountRepository} accountRepository */
  constructor(accountRepository) {
    this.accountRepository = accountRepository;
  }

  async execute(term) {
    const token = queryToken(term);
    if (token.length < MIN_SEARCH_LENGTH) return [];
    const accounts = await this.accountRepository.searchByToken(token);
    return accounts
      .filter((a) => matchesAllWords(a, term))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'));
  }
}
