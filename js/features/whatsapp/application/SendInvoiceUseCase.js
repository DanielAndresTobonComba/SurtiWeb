import { InvoiceMessageFormatter } from '../domain/InvoiceMessageFormatter.js';

export class SendInvoiceUseCase {
  /**
   * @param {import('../domain/MessageSender.js').MessageSender} messageSender
   * @param {string} phoneNumber E.164-style digits, no "+" (e.g. "573001234567")
   */
  constructor(messageSender, phoneNumber) {
    this.messageSender = messageSender;
    this.phoneNumber = phoneNumber;
  }

  /** @param {import('../../invoice/domain/Invoice.js').Invoice} invoice */
  validate(invoice) {
    if (invoice.isEmpty) {
      throw new Error('Agrega al menos un producto antes de enviar la factura');
    }
  }

  /**
   * @param {import('../../invoice/domain/Invoice.js').Invoice} invoice
   * @param {{ orderCode?: string }} [extras]
   */
  execute(invoice, extras = {}) {
    this.validate(invoice);
    const message = InvoiceMessageFormatter.format(invoice, extras);
    this.messageSender.send(this.phoneNumber, message);
  }
}
