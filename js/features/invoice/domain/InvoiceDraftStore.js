// Port: persists the in-progress invoice so it survives a page reload until
// it's sent or explicitly cleared.
export class InvoiceDraftStore {
  /** @param {import('./Invoice.js').Invoice} _invoice */
  save(_invoice) {
    throw new Error('InvoiceDraftStore.save() not implemented');
  }

  /** @returns {import('./Invoice.js').Invoice|null} */
  load() {
    throw new Error('InvoiceDraftStore.load() not implemented');
  }

  clear() {
    throw new Error('InvoiceDraftStore.clear() not implemented');
  }
}
