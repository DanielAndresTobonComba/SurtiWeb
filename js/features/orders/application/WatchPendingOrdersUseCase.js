export class WatchPendingOrdersUseCase {
  /** @param {import('../domain/OrderRepository.js').OrderRepository} orderRepository */
  constructor(orderRepository) {
    this.orderRepository = orderRepository;
  }

  /**
   * Oldest first, so the list reads like a queue.
   * @param {(orders: import('../domain/Order.js').Order[]) => void} onChange
   * @param {(error: Error) => void} onError
   */
  execute(onChange, onError) {
    return this.orderRepository.watchPending(
      (orders) => onChange([...orders].sort((a, b) => (a.createdAt ?? Infinity) - (b.createdAt ?? Infinity))),
      onError
    );
  }
}
