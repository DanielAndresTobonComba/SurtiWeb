// Centered modal over a blurred page, built on the native <dialog>. Closes on
// Escape or a tap on the blurred area. Shared by confirmDialog and form popups.

/**
 * @param {HTMLElement} bodyEl content of the popup
 * @param {() => void} [onClose] runs once however the popup is closed
 * @returns {{ dialog: HTMLDialogElement, close: () => void }}
 */
export function openModal(bodyEl, onClose) {
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm-dialog';
  bodyEl.classList.add('confirm-body');
  // The dialog itself has no padding, so a click whose target is the dialog
  // element can only be on the backdrop around the body.
  dialog.append(bodyEl);

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  // Fires for every way of closing, including the Escape key.
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose?.();
  });

  document.body.append(dialog);
  dialog.showModal();
  return { dialog, close: () => dialog.close() };
}
