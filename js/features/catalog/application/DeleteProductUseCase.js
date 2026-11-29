export class DeleteProductUseCase {
  /** @param {import('../domain/ProductRepository.js').ProductRepository} productRepository */
  constructor(productRepository) {
    this.productRepository = productRepository;
  }

  /** @param {import('../domain/Product.js').Product} product */
  execute(product) {
    return this.productRepository.remove(product.id);
  }
}
