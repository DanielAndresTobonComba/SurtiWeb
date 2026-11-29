export class InvoiceLine {
  /**
   * @param {import('../../catalog/domain/Product.js').Product} product
   * @param {number} quantity
   */
  constructor(product, quantity) {
    this.product = product;
    this.quantity = quantity;
  }

  get subtotal() {
    return this.product.price * this.quantity;
  }
}
