export class ConfirmOrderUseCase {
  /** @param {import('../domain/OrderRepository.js').OrderRepository} orderRepository */
  constructor(orderRepository) {
    this.orderRepository = orderRepository;
  }

  /** @param {import('../domain/Order.js').Order} order */
  execute(order) {
    return this.orderRepository.confirm(order.id);
  }
}
