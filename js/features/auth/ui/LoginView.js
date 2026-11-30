import { withFeedback } from '../../../core/buttonFeedback.js';

export class LoginView {
  /**
   * @param {import('../application/LoginUseCase.js').LoginUseCase} loginUseCase
   * @param {import('../domain/SessionStore.js').SessionStore} sessionStore
   * @param {(user: import('../domain/User.js').User) => void} onLoginSuccess
   */
  constructor(loginUseCase, sessionStore, onLoginSuccess) {
    this.loginUseCase = loginUseCase;
    this.sessionStore = sessionStore;
    this.onLoginSuccess = onLoginSuccess;
  }

  mount({ formEl, errorEl }) {
    formEl.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorEl.hidden = true;
      const formData = new FormData(formEl);
      const email = String(formData.get('email') || '').trim();
      const password = String(formData.get('password') || '');

      try {
        const user = await withFeedback(formEl.querySelector('button[type="submit"]'), () =>
          this.loginUseCase.execute(email, password)
        );
        this.sessionStore.save(user);
        this.onLoginSuccess(user);
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.hidden = false;
      }
    });
  }
}
