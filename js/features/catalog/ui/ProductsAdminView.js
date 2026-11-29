import { formatCurrency } from '../../../core/formatters.js';
import { openModal } from '../../../core/modal.js';
import { confirmDialog } from '../../../core/confirmDialog.js';
import { MIN_SEARCH_LENGTH, normalize } from '../../../core/search.js';

/** "4.500", "$ 4500" or "4500" → 4500. Prices in COP have no decimals. */
function parseAmount(text) {
  const digits = String(text || '').replace(/[^\d]/g, '');
  return digits ? parseInt(digits, 10) : NaN;
}

export class ProductsAdminView {
  /**
   * @param {import('../application/ListAllProductsUseCase.js').ListAllProductsUseCase} listAllProductsUseCase
   * @param {import('../application/SaveProductUseCase.js').SaveProductUseCase} saveProductUseCase
   * @param {import('../application/DeleteProductUseCase.js').DeleteProductUseCase} deleteProductUseCase
   */
  constructor(listAllProductsUseCase, saveProductUseCase, deleteProductUseCase) {
    this.listAllProductsUseCase = listAllProductsUseCase;
    this.saveProductUseCase = saveProductUseCase;
    this.deleteProductUseCase = deleteProductUseCase;
    this.products = [];
  }

  mount({ newButtonEl, filterEl, statusEl, listEl, errorEl }) {
    this.filterEl = filterEl;
    this.statusEl = statusEl;
    this.listEl = listEl;
    this.errorEl = errorEl;

    newButtonEl.addEventListener('click', () => this._openForm(null));
    filterEl.addEventListener('input', () => this._render());

    listEl.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-action]');
      if (!btn) return;
      const product = this.products.find((p) => p.id === btn.dataset.id);
      if (!product) return;
      if (btn.dataset.action === 'edit') this._openForm(product);
      if (btn.dataset.action === 'delete') this._delete(product, btn);
    });

    return this.refresh();
  }

  async refresh() {
    this.errorEl.hidden = true;
    try {
      this.products = await this.listAllProductsUseCase.execute();
    } catch (err) {
      this.errorEl.textContent = err.message;
      this.errorEl.hidden = false;
      return;
    }
    this._render();
  }

  // Nothing is listed until the admin searches, like the accounts tab.
  _render() {
    const typed = this.filterEl.value.trim();
    const words = normalize(typed).split(/\s+/).filter(Boolean);
    const visible =
      typed.length >= MIN_SEARCH_LENGTH
        ? this.products.filter((p) => words.every((w) => normalize(p.name).includes(w)))
        : [];
    this.listEl.replaceChildren(...visible.map((p) => this._renderRow(p)));
    this.listEl.hidden = visible.length === 0;

    let status = '';
    if (!this.products.length) status = 'Aún no hay productos. Crea el primero con "Nuevo producto".';
    else if (typed.length < MIN_SEARCH_LENGTH) status = `Escribe al menos ${MIN_SEARCH_LENGTH} letras del nombre del producto`;
    else if (!visible.length) status = `No hay productos que coincidan con "${typed}"`;
    this.statusEl.textContent = status;
    this.statusEl.hidden = !status;
  }

  _renderRow(product) {
    const li = document.createElement('li');
    li.className = 'product-row';

    const info = document.createElement('div');
    info.className = 'product-info';
    const name = document.createElement('span');
    name.className = 'product-name';
    // Documents created by hand in the console may lack the expected fields.
    name.textContent = product.name || 'Sin nombre';
    const meta = document.createElement('span');
    meta.className = 'product-meta';
    meta.textContent = `${formatCurrency(product.price || 0)} · ${product.stock ?? 0} disponibles`;
    info.append(name, meta);
    li.append(info);

    if (!product.active || product.isOutOfStock) {
      const badge = document.createElement('span');
      badge.className = 'status-badge';
      badge.textContent = !product.active ? 'Oculto' : 'Agotado';
      li.append(badge);
    }

    const actions = document.createElement('div');
    actions.className = 'product-actions';
    for (const [action, label, cls] of [
      ['edit', 'Editar', 'btn btn-ghost btn-small'],
      ['delete', 'Eliminar', 'btn btn-danger-ghost btn-small'],
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = cls;
      btn.dataset.action = action;
      btn.dataset.id = product.id;
      btn.textContent = label;
      actions.append(btn);
    }
    li.append(actions);
    return li;
  }

  async _delete(product, btn) {
    const confirmed = await confirmDialog({
      title: 'Eliminar producto',
      message: `¿Seguro que quieres eliminar "${product.name || 'Sin nombre'}"?`,
      detail: 'Dejará de aparecer para la venta. Si solo quieres ocultarlo por un tiempo, edítalo y desmarca "Disponible para la venta".',
      confirmText: 'Eliminar',
      danger: true,
    });
    if (!confirmed) return;
    btn.disabled = true;
    try {
      await this.deleteProductUseCase.execute(product);
      await this.refresh();
    } catch (err) {
      this.errorEl.textContent = err.message;
      this.errorEl.hidden = false;
      btn.disabled = false;
    }
  }

  /** @param {import('../domain/Product.js').Product|null} product null to create a new one */
  _openForm(product) {
    const form = document.createElement('form');
    form.className = 'login-form product-form';
    form.noValidate = true;
    form.innerHTML = `
      <h2 class="confirm-title"></h2>
      <label for="pf-name">Nombre</label>
      <input type="text" id="pf-name" name="name" autocomplete="off" required />
      <label for="pf-price">Precio (COP)</label>
      <input type="text" id="pf-price" name="price" inputmode="numeric" placeholder="4500" autocomplete="off" required />
      <label for="pf-stock">Cantidad disponible hoy</label>
      <input type="number" id="pf-stock" name="stock" inputmode="numeric" min="0" step="1" placeholder="0" required />
      <label class="checkbox-row"><input type="checkbox" name="active" /> Disponible para la venta</label>
      <p class="form-error" hidden></p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-ghost" data-cancel>Cancelar</button>
        <button type="submit" class="btn btn-primary"></button>
      </div>`;
    form.querySelector('.confirm-title').textContent = product ? 'Editar producto' : 'Nuevo producto';
    form.querySelector('button[type="submit"]').textContent = product ? 'Guardar cambios' : 'Crear producto';
    form.elements.name.value = product?.name ?? '';
    form.elements.price.value = product ? String(product.price) : '';
    form.elements.stock.value = product ? String(product.stock) : '';
    form.elements.active.checked = product?.active ?? true;

    const { close } = openModal(form);
    form.querySelector('[data-cancel]').addEventListener('click', close);
    form.elements.name.focus();

    const errorEl = form.querySelector('.form-error');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorEl.hidden = true;
      const submitBtn = form.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      try {
        const saved = await this.saveProductUseCase.execute({
          id: product?.id,
          unit: product?.unit,
          name: form.elements.name.value.trim(),
          price: parseAmount(form.elements.price.value),
          stock: Number(form.elements.stock.value === '' ? NaN : form.elements.stock.value),
          active: form.elements.active.checked,
        });
        close();
        // Show the product just saved so the admin sees the result.
        this.filterEl.value = saved.name;
        await this.refresh();
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.hidden = false;
        submitBtn.disabled = false;
      }
    });
  }
}
