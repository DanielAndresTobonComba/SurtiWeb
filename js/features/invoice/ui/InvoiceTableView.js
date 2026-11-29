import { formatCurrency, formatDate, escapeHtml } from '../../../core/formatters.js';

export class InvoiceTableView {
  /**
   * @param {import('../domain/Invoice.js').Invoice} invoice
   * @param {import('../application/UpdateQuantityUseCase.js').UpdateQuantityUseCase} updateQuantityUseCase
   * @param {import('../application/RemoveLineUseCase.js').RemoveLineUseCase} removeLineUseCase
   * @param {(invoice: import('../domain/Invoice.js').Invoice) => void} onChange
   */
  constructor(invoice, updateQuantityUseCase, removeLineUseCase, onChange) {
    this.invoice = invoice;
    this.updateQuantityUseCase = updateQuantityUseCase;
    this.removeLineUseCase = removeLineUseCase;
    this.onChange = onChange;
  }

  /** Swaps in a different invoice (e.g. after clearing or sending) and re-renders. */
  setInvoice(invoice) {
    this.invoice = invoice;
    this.render();
  }

  mount({ idEl, dateEl, bodyEl, subtotalEl, totalEl, emptyEl }) {
    this.idEl = idEl;
    this.dateEl = dateEl;
    this.bodyEl = bodyEl;
    this.subtotalEl = subtotalEl;
    this.totalEl = totalEl;
    this.emptyEl = emptyEl;
    this.render();
  }

  render() {
    this.idEl.textContent = this.invoice.id;
    this.dateEl.textContent = formatDate(this.invoice.date);
    this.emptyEl.hidden = !this.invoice.isEmpty;

    this.bodyEl.innerHTML = this.invoice.lines
      .map((line) => {
        const id = escapeHtml(line.product.id);
        const name = escapeHtml(line.product.name);
        return `
        <tr data-product-id="${id}">
          <td class="cell-name">${name}</td>
          <td class="cell-price">${formatCurrency(line.product.price)}</td>
          <td class="cell-qty">
            <input
              type="number"
              class="qty-input"
              min="1"
              max="${Number(line.product.stock)}"
              step="1"
              inputmode="numeric"
              value="${Number(line.quantity)}"
              data-product-id="${id}"
              aria-label="Cantidad de ${name}"
            />
          </td>
          <td class="cell-subtotal">${formatCurrency(line.subtotal)}</td>
          <td class="cell-remove">
            <button type="button" class="btn-icon-remove" data-product-id="${id}" title="Quitar producto">✕</button>
          </td>
        </tr>`;
      })
      .join('');

    this.bodyEl.querySelectorAll('.qty-input').forEach((input) => {
      input.addEventListener('change', (event) => {
        const productId = event.target.dataset.productId;
        const quantity = parseInt(event.target.value, 10);
        try {
          this.updateQuantityUseCase.execute(this.invoice, productId, quantity);
        } catch {
          // Revert invalid input by re-rendering from the last valid state.
        }
        this.render();
        this.onChange(this.invoice);
      });
    });

    this.bodyEl.querySelectorAll('.btn-icon-remove').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        const productId = event.currentTarget.dataset.productId;
        this.removeLineUseCase.execute(this.invoice, productId);
        this.render();
        this.onChange(this.invoice);
      });
    });

    this.subtotalEl.textContent = formatCurrency(this.invoice.subtotal);
    this.totalEl.textContent = formatCurrency(this.invoice.total);
  }
}
