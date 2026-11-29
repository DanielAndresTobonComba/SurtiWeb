export class PlaceOrderUseCase {
  /** @param {import('../domain/OrderRepository.js').OrderRepository} orderRepository */
  constructor(orderRepository) {
    this.orderRepository = orderRepository;
  }

  /**
   * @param {import('../../invoice/domain/Invoice.js').Invoice} invoice
   * @param {{ uid: string, displayName: string, email: string }} customer
   */
  execute(invoice, customer) {
    if (invoice.isEmpty) {
      throw new Error('Agrega al menos un producto antes de enviar la factura');
    }
    return this.orderRepository.placeOrder(invoice, customer);
  }
}
