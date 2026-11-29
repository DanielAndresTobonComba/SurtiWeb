import { openModal } from './modal.js';

// Styled replacement for window.confirm(). Resolves true only when the confirm
// button is pressed; Cancel, Escape or a tap on the blurred area resolve false.

/**
 * @param {{ title: string, message: string, detail?: string, note?: string, confirmText?: string, cancelText?: string, danger?: boolean }} options
 *   note: shown in bold after the detail, for what the person must not miss
 * @returns {Promise<boolean>}
 */
export function confirmDialog({ title, message, detail, note, confirmText = 'Aceptar', cancelText = 'Cancelar', danger = false }) {
  return new Promise((resolve) => {
    const body = document.createElement('div');

    const titleEl = document.createElement('h2');
    titleEl.className = 'confirm-title';
    titleEl.textContent = title;

    const messageEl = document.createElement('p');
    messageEl.className = 'confirm-message';
    messageEl.textContent = message;
    body.append(titleEl, messageEl);

    if (detail) {
      const detailEl = document.createElement('p');
      detailEl.className = 'confirm-detail';
      detailEl.textContent = detail;
      body.append(detailEl);
    }

    if (note) {
      const noteEl = document.createElement('p');
      noteEl.className = 'confirm-note';
      noteEl.textContent = note;
      body.append(noteEl);
    }

    const actions = document.createElement('div');
    actions.className = 'confirm-actions';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-ghost';
    cancelBtn.textContent = cancelText;
    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';
    confirmBtn.textContent = confirmText;
    actions.append(cancelBtn, confirmBtn);
    body.append(actions);

    let result = false;
    const { close } = openModal(body, () => resolve(result));
    cancelBtn.addEventListener('click', close);
    confirmBtn.addEventListener('click', () => {
      result = true;
      close();
    });
    // Safer default: Enter on an accidental open cancels instead of confirming.
    cancelBtn.focus();
  });
}
