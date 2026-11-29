// Port: records orders and reserves their stock.
export class OrderRepository {
  /**
   * Atomically checks the current stock of every line, subtracts the ordered
   * units, reserves them for the order and records it. Nothing is written when
   * any line falls short. Any number of lines.
   * @param {import('../../invoice/domain/Invoice.js').Invoice} _invoice
   * @param {{ uid: string, displayName: string, email: string }} _customer
   * @returns {Promise<string>} the new order id
   * @throws {import('./StockShortageError.js').StockShortageError}
   */
  async placeOrder(_invoice, _customer) {
    throw new Error('OrderRepository.placeOrder() not implemented');
  }

  /**
   * Calls onChange with the pending orders now and every time they change.
   * Administrators only.
   * @param {(orders: import('./Order.js').Order[]) => void} _onChange
   * @param {(error: Error) => void} _onError
   * @returns {() => void} stops listening
   */
  watchPending(_onChange, _onError) {
    throw new Error('OrderRepository.watchPending() not implemented');
  }

  /** Marks the order as received on WhatsApp; its units stay sold. */
  async confirm(_orderId) {
    throw new Error('OrderRepository.confirm() not implemented');
  }

  /** Marks the order as cancelled and gives its units back to the stock. */
  async cancel(_orderId) {
    throw new Error('OrderRepository.cancel() not implemented');
  }
}
