import { InvoiceIdGenerator } from '../domain/InvoiceIdGenerator.js';

const STORAGE_KEY = 'surtiweb.invoiceSequence';

// Adapter: keeps an incrementing counter in localStorage, formatted like
// "FV-SW-000123" to echo the FV-#### convention seen in Siigo.
export class SequentialInvoiceIdGenerator extends InvoiceIdGenerator {
  generate() {
    const next = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10) + 1;
    localStorage.setItem(STORAGE_KEY, String(next));
    return `FV-SW-${String(next).padStart(6, '0')}`;
  }
}
