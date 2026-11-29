import { formatCurrency } from '../../../core/formatters.js';
import { MIN_SEARCH_LENGTH, normalize } from '../../../core/search.js';

/** Every typed word must appear in the name: "leche des" finds "Leche Deslactosada". */
function matches(product, term) {
  const name = normalize(product.name);
  return normalize(term).split(/\s+/).filter(Boolean).every((word) => name.includes(word));
}

// Search box instead of a dropdown to scroll through: type part of the name
// and pick from the matches. Filters the catalog already loaded (and kept live)
// on this page, so results are instant and cost no extra database reads.
export class ProductSelectorView {
  /** @param {import('../domain/Product.js').Product[]} products */
  constructor(products) {
    this.products = products;
    this.selected = null;
    this.results = [];
  }

  mount({ containerEl }) {
    this.containerEl = containerEl;
    containerEl.classList.add('picker');

    this.inputEl = document.createElement('input');
    this.inputEl.type = 'search';
    this.inputEl.className = 'picker-input';
    this.inputEl.placeholder = 'Buscar producto por nombre';
    this.inputEl.autocomplete = 'off';
    this.inputEl.setAttribute('role', 'combobox');
    this.inputEl.setAttribute('aria-expanded', 'false');
    this.inputEl.setAttribute('aria-label', 'Buscar producto por nombre');

    this.panelEl = document.createElement('div');
    this.panelEl.className = 'picker-panel';
    this.panelEl.hidden = true;
    this.headEl = document.createElement('div');
    this.headEl.className = 'picker-head';
    this.headEl.innerHTML = '<span>Producto</span><span>Precio</span>';
    this.listEl = document.createElement('ul');
    this.listEl.className = 'picker-list';
    this.listEl.setAttribute('role', 'listbox');
    this.statusEl = document.createElement('p');
    this.statusEl.className = 'picker-status';
    this.panelEl.append(this.headEl, this.listEl, this.statusEl);

    containerEl.replaceChildren(this.inputEl, this.panelEl);

    this.inputEl.addEventListener('input', () => {
      // Typing again means looking for something else.
      this.selected = null;
      this._search();
    });
    this.inputEl.addEventListener('focus', () => {
      if (!this.selected && this.inputEl.value.trim().length >= MIN_SEARCH_LENGTH) this._search();
    });
    this.inputEl.addEventListener('keydown', (event) => this._onKeydown(event));
    this.listEl.addEventListener('click', (event) => {
      const optionEl = event.target.closest('.picker-option');
      if (optionEl) this._choose(optionEl.dataset.id);
    });
    document.addEventListener('click', (event) => {
      if (!containerEl.contains(event.target)) this.close();
    });
  }

  getSelectedProduct() {
    return this.selected;
  }

  /** Empties the search, ready for the next product (e.g. after adding one). */
  clear() {
    this.selected = null;
    this.inputEl.value = '';
    this.close();
  }

  focus() {
    this.inputEl.focus();
  }

  /** Swaps in a fresh catalog (live stock/price changes), keeping the selection when possible. */
  setProducts(products) {
    this.products = products;
    if (this.selected) {
      const fresh = products.find((p) => p.id === this.selected.id);
      this.selected = fresh && !fresh.isOutOfStock ? fresh : null;
      if (!this.selected) this.inputEl.value = '';
    }
    if (!this.panelEl.hidden) this._search();
  }

  close() {
    this.panelEl.hidden = true;
    this.inputEl.setAttribute('aria-expanded', 'false');
  }

  _search() {
    const term = this.inputEl.value.trim();
    if (term.length < MIN_SEARCH_LENGTH) {
      this.results = [];
      this.close();
      return;
    }
    this.results = this.products.filter((p) => matches(p, term));
    this.listEl.replaceChildren(...this.results.map((p) => this._renderOption(p)));
    this.headEl.hidden = this.listEl.hidden = this.results.length === 0;
    this.statusEl.textContent = `No hay productos que coincidan con "${term}"`;
    this.statusEl.hidden = this.results.length > 0;
    this.panelEl.hidden = false;
    this.inputEl.setAttribute('aria-expanded', 'true');
    this._highlight(this._enabledOptions()[0]);
  }

  _renderOption(product) {
    const li = document.createElement('li');
    li.className = 'picker-option';
    li.dataset.id = product.id;
    li.setAttribute('role', 'option');
    if (product.isOutOfStock) li.setAttribute('aria-disabled', 'true');

    const nameEl = document.createElement('span');
    nameEl.className = 'picker-name';
    nameEl.textContent = product.name;
    const priceEl = document.createElement('span');
    priceEl.className = 'picker-price';
    priceEl.textContent = product.isOutOfStock ? 'Agotado' : formatCurrency(product.price);
    li.append(nameEl, priceEl);
    return li;
  }

  _choose(productId) {
    const product = this.products.find((p) => p.id === productId);
    if (!product || product.isOutOfStock) return;
    this.selected = product;
    this.inputEl.value = product.name;
    this.close();
  }

  _enabledOptions() {
    return [...this.listEl.querySelectorAll('.picker-option:not([aria-disabled="true"])')];
  }

  _highlight(optionEl) {
    this.listEl.querySelector('.is-active')?.classList.remove('is-active');
    if (!optionEl) return;
    optionEl.classList.add('is-active');
    optionEl.scrollIntoView({ block: 'nearest' });
  }

  _onKeydown(event) {
    if (this.panelEl.hidden) return;
    const options = this._enabledOptions();
    const index = options.indexOf(this.listEl.querySelector('.is-active'));
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this._highlight(options[Math.min(index + 1, options.length - 1)]);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this._highlight(options[Math.max(index - 1, 0)]);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (options[index]) this._choose(options[index].dataset.id);
    } else if (event.key === 'Escape') {
      this.close();
    }
  }
}
