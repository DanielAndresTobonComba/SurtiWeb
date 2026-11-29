import { Product } from '../domain/Product.js';

export class SaveProductUseCase {
  /** @param {import('../domain/ProductRepository.js').ProductRepository} productRepository */
  constructor(productRepository) {
    this.productRepository = productRepository;
  }

  /**
   * @param {{ id?: string, name: string, price: number, stock: number, active: boolean, unit?: string }} data
   */
  async execute({ id, name, price, stock, active, unit = 'Unidad' }) {
    if (!name) {
      throw new Error('Escribe el nombre del producto');
    }
    if (!Number.isInteger(price) || price < 0) {
      throw new Error('Escribe un precio válido, por ejemplo 4500');
    }
    if (!Number.isInteger(stock) || stock < 0) {
      throw new Error('La cantidad disponible debe ser un número entero de 0 en adelante');
    }
    return this.productRepository.save(new Product({ id, name, price, unit, stock, active }));
  }
}
