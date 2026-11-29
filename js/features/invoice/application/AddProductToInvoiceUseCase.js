export class AddProductToInvoiceUseCase {
  /**
   * @param {import('../domain/Invoice.js').Invoice} invoice
   * @param {import('../../catalog/domain/Product.js').Product} product
   * @param {number} quantity
   */
  execute(invoice, product, quantity) {
    if (!product) {
      throw new Error('Busca y selecciona un producto');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('La cantidad debe ser un número entero mayor a 0');
    }
    if (product.isOutOfStock) {
      throw new Error(`${product.name} está agotado`);
    }
    if (invoice.quantityOf(product.id) + quantity > product.stock) {
      throw new Error(`Solo hay ${product.stock} unidades de ${product.name}`);
    }
    invoice.addLine(product, quantity);
    return invoice;
  }
}
