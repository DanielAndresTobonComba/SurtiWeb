// Port: source of the product catalog. Implemented by an infrastructure adapter.
export class ProductRepository {
  /**
   * Products offered for sale (active only).
   * @returns {Promise<import('./Product.js').Product[]>}
   */
  async getAll() {
    throw new Error('ProductRepository.getAll() not implemented');
  }

  /**
   * Calls onChange with the products for sale now and again every time they
   * change (e.g. another customer's order lowers the stock).
   * @param {(products: import('./Product.js').Product[]) => void} _onChange
   * @param {(error: Error) => void} _onError
   * @returns {() => void} stops listening
   */
  watchAll(_onChange, _onError) {
    throw new Error('ProductRepository.watchAll() not implemented');
  }

  /**
   * Every product, including inactive ones. Administrators only.
   * @returns {Promise<import('./Product.js').Product[]>}
   */
  async getAllIncludingInactive() {
    throw new Error('ProductRepository.getAllIncludingInactive() not implemented');
  }

  /**
   * Creates the product when it has no id yet, otherwise updates it.
   * @param {import('./Product.js').Product} _product
   * @returns {Promise<import('./Product.js').Product>}
   */
  async save(_product) {
    throw new Error('ProductRepository.save() not implemented');
  }

  async remove(_id) {
    throw new Error('ProductRepository.remove() not implemented');
  }
}
