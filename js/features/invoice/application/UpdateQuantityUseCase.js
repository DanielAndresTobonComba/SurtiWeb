export class UpdateQuantityUseCase {
  /**
   * @param {import('../domain/Invoice.js').Invoice} invoice
   * @param {string} productId
   * @param {number} quantity
   */
  execute(invoice, productId, quantity) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('La cantidad debe ser un número entero mayor a 0');
    }
    const line = invoice.lines.find((l) => l.product.id === productId);
    if (line && quantity > line.product.stock) {
      throw new Error(`Solo hay ${line.product.stock} unidades de ${line.product.name}`);
    }
    invoice.updateQuantity(productId, quantity);
    return invoice;
  }
}
