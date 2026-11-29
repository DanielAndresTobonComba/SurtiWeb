export const ORDER_STATUS = { pending: 'pendiente', confirmed: 'confirmado', cancelled: 'cancelado' };

/** Short code shown in the app and sent in the WhatsApp message to match them. */
export function orderCode(orderId) {
  return orderId.slice(0, 6).toUpperCase();
}

export class Order {
  constructor({ id, uid, customerName, customerEmail, invoiceId, lines = [], total = 0, status, createdAt }) {
    this.id = id;
    this.uid = uid;
    this.customerName = customerName;
    this.customerEmail = customerEmail;
    this.invoiceId = invoiceId;
    /**
     * What was reserved, as recorded on each product when the order was placed.
     * @type {{ productId: string, name: string, price: number, quantity: number }[]}
     */
    this.lines = lines;
    this.total = total;
    this.status = status;
    /** @type {Date|null} null for an instant while the server sets it */
    this.createdAt = createdAt;
  }

  get code() {
    return orderCode(this.id);
  }
}
