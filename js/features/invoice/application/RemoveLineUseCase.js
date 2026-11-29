export class RemoveLineUseCase {
  /**
   * @param {import('../domain/Invoice.js').Invoice} invoice
   * @param {string} productId
   */
  execute(invoice, productId) {
    invoice.removeLine(productId);
    return invoice;
  }
}
