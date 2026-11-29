export class ListAllProductsUseCase {
  /** @param {import('../domain/ProductRepository.js').ProductRepository} productRepository */
  constructor(productRepository) {
    this.productRepository = productRepository;
  }

  execute() {
    return this.productRepository.getAllIncludingInactive();
  }
}
