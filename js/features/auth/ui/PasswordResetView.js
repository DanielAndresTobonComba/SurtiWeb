export class PasswordResetView {
  /** @param {import('../application/RequestPasswordResetUseCase.js').RequestPasswordResetUseCase} requestPasswordResetUseCase */
  constructor(requestPasswordResetUseCase) {
    this.requestPasswordResetUseCase = requestPasswordResetUseCase;
  }

  mount({ formEl, errorEl, successEl }) {
    formEl.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorEl.hidden = true;
      successEl.hidden = true;
      const submitBtn = formEl.querySelector('button[type="submit"]');
      const email = String(new FormData(formEl).get('email') || '').trim();
      submitBtn.disabled = true;
      try {
        await this.requestPasswordResetUseCase.execute(email);
        successEl.textContent =
          `Si ${email} está registrado, te llegará un correo con un enlace para crear una nueva contraseña. Revisa también la carpeta de spam.`;
        successEl.hidden = false;
        formEl.reset();
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    });
  }
}
