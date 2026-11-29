import { formatCurrency, formatDate } from '../../../core/formatters.js';

// Domain service: turns an Invoice into the plain-text structure sent over WhatsApp.
export class InvoiceMessageFormatter {
  /**
   * @param {import('../../invoice/domain/Invoice.js').Invoice} invoice
   * @param {{ orderCode?: string }} [extras] orderCode lets the admin match
   *   this message with the order registered in the app.
   */
  static format(invoice, { orderCode } = {}) {
    const productLines = invoice.lines
      .map(
        (line) =>
          `• ${line.product.name} x${line.quantity} — ${formatCurrency(line.subtotal)}`
      )
      .join('\n');

    return [
      '*Factura SurtiWeb*',
      ...(orderCode ? [`*Código de pedido: ${orderCode}*`] : []),
      `N° de factura: ${invoice.id}`,
      `Fecha: ${formatDate(invoice.date)}`,
      '',
      '*Detalle del pedido:*',
      productLines,
      '',
      `Subtotal: ${formatCurrency(invoice.subtotal)}`,
      `*Total: ${formatCurrency(invoice.total)}*`,
    ].join('\n');
  }
}
