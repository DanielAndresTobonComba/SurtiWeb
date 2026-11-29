import { Invoice } from '../domain/Invoice.js';

export class CreateInvoiceUseCase {
  /** @param {import('../domain/InvoiceIdGenerator.js').InvoiceIdGenerator} invoiceIdGenerator */
  constructor(invoiceIdGenerator) {
    this.invoiceIdGenerator = invoiceIdGenerator;
  }

  execute() {
    return new Invoice(this.invoiceIdGenerator.generate());
  }
}
