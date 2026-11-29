import { InvoiceLine } from './InvoiceLine.js';

export class Invoice {
  constructor(id, date = new Date()) {
    this.id = id;
    this.date = date;
    /** @type {InvoiceLine[]} */
    this.lines = [];
  }

  addLine(product, quantity) {
    const existing = this.lines.find((line) => line.product.id === product.id);
    if (existing) {
      existing.quantity += quantity;
    } else {
      this.lines.push(new InvoiceLine(product, quantity));
    }
  }

  quantityOf(productId) {
    const line = this.lines.find((l) => l.product.id === productId);
    return line ? line.quantity : 0;
  }

  /**
   * Replaces each line's product with its current catalog version (fresh
   * price and stock) and drops lines whose product is no longer for sale.
   * @param {import('../../catalog/domain/Product.js').Product[]} products
   */
  syncWithCatalog(products) {
    this.lines = this.lines.filter((line) => {
      const current = products.find((p) => p.id === line.product.id);
      if (current) line.product = current;
      return Boolean(current);
    });
  }

  /**
   * Lowers each listed line to the units still available, dropping lines with
   * none left. Returns what changed so it can be explained to the customer.
   * @param {Map<string, number>} availableById
   */
  limitToStock(availableById) {
    const changes = [];
    this.lines = this.lines.filter((line) => {
      if (!availableById.has(line.product.id)) return true;
      const available = Math.max(0, availableById.get(line.product.id));
      if (line.quantity <= available) return true;
      changes.push({ name: line.product.name, requested: line.quantity, available });
      line.quantity = available;
      return available > 0;
    });
    return changes;
  }

  removeLine(productId) {
    this.lines = this.lines.filter((line) => line.product.id !== productId);
  }

  updateQuantity(productId, quantity) {
    const line = this.lines.find((l) => l.product.id === productId);
    if (line) line.quantity = quantity;
  }

  get subtotal() {
    return this.lines.reduce((sum, line) => sum + line.subtotal, 0);
  }

  // No taxes/discounts modeled for this catalog; kept distinct from
  // subtotal so the concept has a place to live if that changes later.
  get total() {
    return this.subtotal;
  }

  get isEmpty() {
    return this.lines.length === 0;
  }
}
