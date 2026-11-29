// Thrown when, at the moment of placing the order, the database no longer has
// enough stock for one or more invoice lines (someone else ordered first).
export class StockShortageError extends Error {
  /** @param {{ productId: string, name: string, requested: number, available: number }[]} shortages */
  constructor(shortages) {
    super('Algunos productos ya no tienen suficiente disponibilidad');
    this.name = 'StockShortageError';
    this.shortages = shortages;
  }

  /** productId → units still available, for every line that fell short. */
  get availableById() {
    return new Map(this.shortages.map((s) => [s.productId, s.available]));
  }
}
