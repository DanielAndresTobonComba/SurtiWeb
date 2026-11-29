import { confirmDialog } from '../../../core/confirmDialog.js';
import { ROLES } from '../domain/Account.js';
import { MIN_SEARCH_LENGTH } from '../../../core/search.js';

const SEARCH_DELAY_MS = 300;

export class AccountsView {
  /**
   * @param {import('../application/SearchAccountsUseCase.js').SearchAccountsUseCase} searchAccountsUseCase
   * @param {import('../application/CreateAccountUseCase.js').CreateAccountUseCase} createAccountUseCase
   * @param {import('../application/DeleteAccountUseCase.js').DeleteAccountUseCase} deleteAccountUseCase
   * @param {string} currentUid
   */
  constructor(searchAccountsUseCase, createAccountUseCase, deleteAccountUseCase, currentUid) {
    this.searchAccountsUseCase = searchAccountsUseCase;
    this.createAccountUseCase = createAccountUseCase;
    this.deleteAccountUseCase = deleteAccountUseCase;
    this.currentUid = currentUid;
    this.accounts = [];
    this.searchSeq = 0;
  }

  mount({ formEl, formErrorEl, formSuccessEl, searchEl, statusEl, listEl, listErrorEl }) {
    this.searchEl = searchEl;
    this.statusEl = statusEl;
    this.listEl = listEl;
    this.listErrorEl = listErrorEl;

    formEl.addEventListener('submit', async (event) => {
      event.preventDefault();
      formErrorEl.hidden = true;
      formSuccessEl.hidden = true;
      const submitBtn = formEl.querySelector('button[type="submit"]');
      const formData = new FormData(formEl);
      submitBtn.disabled = true;
      try {
        const { account, invitationSent } = await this.createAccountUseCase.execute({
          displayName: String(formData.get('displayName') || '').trim(),
          email: String(formData.get('email') || '').trim(),
          role: String(formData.get('role') || 'client'),
        });
        formEl.reset();
        formSuccessEl.textContent = invitationSent
          ? `Cuenta creada para ${account.displayName}. Le enviamos a ${account.email} un correo de SurtiWeb con el asunto «Restablece tu contraseña»; con ese enlace crea la suya. Avísale y pídele que revise también el spam.`
          : `Cuenta creada para ${account.displayName}, pero no se pudo enviar el correo. Pídele que use "¿Olvidaste tu contraseña?" en el inicio de sesión.`;
        formSuccessEl.hidden = false;
        await this.search();
      } catch (err) {
        formErrorEl.textContent = err.message;
        formErrorEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    });

    let timer;
    searchEl.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => this.search(), SEARCH_DELAY_MS);
    });

    listEl.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-delete-uid]');
      if (!btn) return;
      const account = this.accounts.find((a) => a.uid === btn.dataset.deleteUid);
      if (!account) return;
      const confirmed = await confirmDialog({
        title: 'Eliminar cuenta',
        message: `¿Seguro que quieres eliminar la cuenta de ${account.displayName} (${account.email})?`,
        detail: 'Ya no podrá ingresar a SurtiWeb. Esta acción no se puede deshacer.',
        confirmText: 'Eliminar',
        danger: true,
      });
      if (!confirmed) return;
      listErrorEl.hidden = true;
      btn.disabled = true;
      try {
        await this.deleteAccountUseCase.execute(account, this.currentUid);
        await this.search();
      } catch (err) {
        listErrorEl.textContent = err.message;
        listErrorEl.hidden = false;
        btn.disabled = false;
      }
    });

    this._showStatus(`Escribe al menos ${MIN_SEARCH_LENGTH} letras del nombre o del correo`);
  }

  async search() {
    const term = this.searchEl.value.trim();
    // Ignore responses from earlier keystrokes that arrive after newer ones.
    const seq = ++this.searchSeq;
    this.listErrorEl.hidden = true;

    if (term.length < MIN_SEARCH_LENGTH) {
      this._render([]);
      this._showStatus(`Escribe al menos ${MIN_SEARCH_LENGTH} letras del nombre o del correo`);
      return;
    }

    this._showStatus('Buscando…');
    let accounts;
    try {
      accounts = await this.searchAccountsUseCase.execute(term);
    } catch (err) {
      if (seq !== this.searchSeq) return;
      this._render([]);
      this._showStatus('');
      this.listErrorEl.textContent = err.message;
      this.listErrorEl.hidden = false;
      return;
    }
    if (seq !== this.searchSeq) return;
    this._render(accounts);
    this._showStatus(accounts.length ? '' : `No hay cuentas que coincidan con "${term}"`);
  }

  _showStatus(text) {
    this.statusEl.textContent = text;
    this.statusEl.hidden = !text;
  }

  _render(accounts) {
    this.accounts = accounts;
    this.listEl.replaceChildren(...accounts.map((a) => this._renderRow(a)));
    this.listEl.hidden = accounts.length === 0;
  }

  _renderRow(account) {
    const li = document.createElement('li');
    li.className = 'account-row';

    const info = document.createElement('div');
    info.className = 'account-info';
    const name = document.createElement('span');
    name.className = 'account-name';
    name.textContent = account.displayName;
    const email = document.createElement('span');
    email.className = 'account-email';
    email.textContent = account.email;
    info.append(name, email);

    const role = document.createElement('span');
    role.className = `role-badge role-${account.role}`;
    role.textContent = ROLES[account.role] || account.role;

    li.append(info, role);

    if (account.uid === this.currentUid) {
      const you = document.createElement('span');
      you.className = 'account-you';
      you.textContent = 'Tú';
      li.append(you);
    } else {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-danger-ghost btn-small';
      del.dataset.deleteUid = account.uid;
      del.textContent = 'Eliminar';
      li.append(del);
    }
    return li;
  }
}
