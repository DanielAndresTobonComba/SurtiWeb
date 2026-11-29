export class WatchCatalogUseCase {
  /** @param {import('../domain/ProductRepository.js').ProductRepository} productRepository */
  constructor(productRepository) {
    this.productRepository = productRepository;
  }

  /**
   * Resolves with the products for sale now; afterwards calls onUpdate every
   * time they change.
   * @param {(products: import('../domain/Product.js').Product[]) => void} onUpdate
   * @returns {Promise<import('../domain/Product.js').Product[]>}
   */
  execute(onUpdate) {
    return new Promise((resolve, reject) => {
      let first = true;
      this.productRepository.watchAll(
        (products) => {
          if (first) {
            first = false;
            resolve(products);
          } else {
            onUpdate(products);
          }
        },
        (err) => {
          if (first) reject(err);
        }
      );
    });
  }
}
