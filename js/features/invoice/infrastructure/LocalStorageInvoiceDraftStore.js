import { InvoiceDraftStore } from '../domain/InvoiceDraftStore.js';
import { Invoice } from '../domain/Invoice.js';
import { Product } from '../../catalog/domain/Product.js';

const KEY_PREFIX = 'surtiweb.invoiceDraft';

// Adapter: keeps the working invoice in localStorage so a page reload doesn't
// lose it. Each user has their own draft, so on a shared phone nobody sees the
// previous user's invoice. Cleared when it's sent, emptied or on logout.
export class LocalStorageInvoiceDraftStore extends InvoiceDraftStore {
  /** @param {string} userId */
  constructor(userId) {
    super();
    this.key = `${KEY_PREFIX}.${userId}`;
    // Drafts saved before they were per user had no owner; drop them.
    localStorage.removeItem(KEY_PREFIX);
  }

  /** Removes every user's draft from this device (on logout). */
  static clearAll() {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(KEY_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  }

  save(invoice) {
    const payload = {
      id: invoice.id,
      date: invoice.date.toISOString(),
      lines: invoice.lines.map((line) => ({
        product: line.product,
        quantity: line.quantity,
      })),
    };
    localStorage.setItem(this.key, JSON.stringify(payload));
  }

  load() {
    const raw = localStorage.getItem(this.key);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      const invoice = new Invoice(parsed.id, new Date(parsed.date));
      parsed.lines.forEach((line) => {
        invoice.addLine(new Product(line.product), line.quantity);
      });
      return invoice;
    } catch {
      return null;
    }
  }

  clear() {
    localStorage.removeItem(this.key);
  }
}
