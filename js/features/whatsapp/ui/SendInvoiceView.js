import { confirmDialog } from '../../../core/confirmDialog.js';
import { formatCurrency } from '../../../core/formatters.js';

export class SendInvoiceView {
  /**
   * @param {import('../application/SendInvoiceUseCase.js').SendInvoiceUseCase} sendInvoiceUseCase
   * @param {() => import('../../invoice/domain/Invoice.js').Invoice} getInvoice
   * @param {(invoice: import('../../invoice/domain/Invoice.js').Invoice) => void} [onSent]
   * @param {(invoice: import('../../invoice/domain/Invoice.js').Invoice) => Promise<{ orderCode?: string }|null>} [beforeSend]
   *   runs after the customer confirms (e.g. validates and reserves the stock);
   *   the message is only sent when it resolves to an object, whose fields
   *   are added to the message. It handles its own errors with the customer.
   */
  constructor(sendInvoiceUseCase, getInvoice, onSent, beforeSend) {
    this.sendInvoiceUseCase = sendInvoiceUseCase;
    this.getInvoice = getInvoice;
    this.onSent = onSent || (() => {});
    this.beforeSend = beforeSend || (async () => ({}));
  }

  mount({ buttonEl, errorEl }) {
    const label = buttonEl.textContent;
    buttonEl.addEventListener('click', async () => {
      errorEl.hidden = true;
      const invoice = this.getInvoice();
      try {
        this.sendInvoiceUseCase.validate(invoice);
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.hidden = false;
        return;
      }

      // Asked before anything is reserved: cancelling leaves the invoice
      // exactly as it was (still saved as a draft) and the stock untouched.
      const confirmed = await confirmDialog({
        title: 'Enviar factura',
        message: '¿Quieres enviar la factura por WhatsApp?',
        detail: [
          ...invoice.lines.map((l) => `• ${l.product.name} x${l.quantity} — ${formatCurrency(l.subtotal)}`),
          '',
          `Total: ${formatCurrency(invoice.total)}`,
        ].join('\n'),
        note: 'Al enviarla reservamos estos productos para tu pedido.',
        confirmText: 'Enviar',
      });
      if (!confirmed) return;

      buttonEl.disabled = true;
      buttonEl.textContent = 'Validando disponibilidad…';
      try {
        const extras = await this.beforeSend(invoice);
        if (extras) {
          this.sendInvoiceUseCase.execute(invoice, extras);
          this.onSent(invoice);
        }
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.hidden = false;
      } finally {
        buttonEl.disabled = false;
        buttonEl.textContent = label;
      }
    });
  }
}
