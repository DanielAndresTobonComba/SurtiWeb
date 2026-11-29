export class Product {
  constructor({ id, name, price, unit, stock = 0, active = true }) {
    this.id = id;
    this.name = name;
    this.price = price;
    this.unit = unit;
    this.stock = stock;
    this.active = active;
  }

  get isOutOfStock() {
    return this.stock <= 0;
  }
}
