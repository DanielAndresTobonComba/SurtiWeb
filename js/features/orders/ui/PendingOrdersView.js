import { formatCurrency, formatDate } from '../../../core/formatters.js';
import { confirmDialog } from '../../../core/confirmDialog.js';

// Pending orders older than this are offered for bulk cancellation: by then
// the WhatsApp message almost certainly never came.
const EXPIRES_AFTER_HOURS = 24;

/** "hace 5 min", "hace 3 h", "hace 2 días": how long the units have been held. */
function timeAgo(date) {
  if (!date) return 'justo ahora';
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'justo ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  return `hace ${days} ${days === 1 ? 'día' : 'días'}`;
}

// Queue of orders whose stock is reserved but that the admin hasn't checked
// against WhatsApp yet. Confirm = it arrived (stock stays reserved; inventory
// is then adjusted by hand in Productos). Cancel = it never arrived (the units
// go back to the stock).
export class PendingOrdersView {
  /**
   * @param {import('../application/WatchPendingOrdersUseCase.js').WatchPendingOrdersUseCase} watchPendingOrdersUseCase
   * @param {import('../application/ConfirmOrderUseCase.js').ConfirmOrderUseCase} confirmOrderUseCase
   * @param {import('../application/CancelOrderUseCase.js').CancelOrderUseCase} cancelOrderUseCase
   * @param {(count: number) => void} [onCountChange] e.g. to show the count on the tab
   */
  constructor(watchPendingOrdersUseCase, confirmOrderUseCase, cancelOrderUseCase, onCountChange) {
    this.watchPendingOrdersUseCase = watchPendingOrdersUseCase;
    this.confirmOrderUseCase = confirmOrderUseCase;
    this.cancelOrderUseCase = cancelOrderUseCase;
    this.onCountChange = onCountChange || (() => {});
    this.orders = [];
  }

  mount({ listEl, statusEl, errorEl, expireButtonEl }) {
    this.listEl = listEl;
    this.statusEl = statusEl;
    this.errorEl = errorEl;
    this.expireButtonEl = expireButtonEl;
    expireButtonEl.title = `Cancela los pedidos pendientes de hace más de ${EXPIRES_AFTER_HOURS} horas`;
    expireButtonEl.addEventListener('click', () => this._cancelExpired());

    listEl.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action]');
      if (!btn) return;
      const order = this.orders.find((o) => o.id === btn.dataset.id);
      if (!order) return;
      if (btn.dataset.action === 'confirm') this._confirm(order, btn);
      if (btn.dataset.action === 'cancel') this._cancel(order, btn);
    });

    // Live: new orders appear as customers send them.
    this.watchPendingOrdersUseCase.execute(
      (orders) => {
        this.orders = orders;
        this.onCountChange(orders.length);
        this._render();
      },
      (err) => this._showError(err.message)
    );
    // Keep "hace X min" current without new data.
    setInterval(() => this._render(), 60000);
  }

  _render() {
    this.listEl.replaceChildren(...this.orders.map((o) => this._renderOrder(o)));
    this.listEl.hidden = this.orders.length === 0;
    this.statusEl.hidden = this.orders.length > 0;
    const expired = this._expired().length;
    this.expireButtonEl.disabled = expired === 0;
    this.expireButtonEl.textContent = expired ? `Cancelar vencidos (${expired})` : 'Cancelar vencidos';
  }

  _expired() {
    const limit = Date.now() - EXPIRES_AFTER_HOURS * 3600 * 1000;
    return this.orders.filter((o) => o.createdAt && o.createdAt.getTime() < limit);
  }

  async _cancelExpired() {
    const expired = this._expired();
    if (!expired.length) return;
    const confirmed = await confirmDialog({
      title: 'Cancelar pedidos vencidos',
      message: `¿Cancelar ${expired.length} ${expired.length === 1 ? 'pedido pendiente' : 'pedidos pendientes'} de hace más de ${EXPIRES_AFTER_HOURS} horas?`,
      detail: expired.map((o) => `• ${o.code} — ${o.customerName} (${timeAgo(o.createdAt)})`).join('\n'),
      note: 'Sus unidades vuelven al stock y quedan disponibles para la venta.',
      confirmText: 'Cancelar pedidos',
      cancelText: 'Volver',
      danger: true,
    });
    if (!confirmed) return;
    await this._run(this.expireButtonEl, async () => {
      const failed = [];
      for (const order of expired) {
        // One by one: each cancellation gives back exactly its own reservations.
        await this.cancelOrderUseCase.execute(order).catch(() => failed.push(order.code));
      }
      if (failed.length) throw new Error(`No se pudieron cancelar: ${failed.join(', ')}. Intenta de nuevo.`);
    });
  }

  _renderOrder(order) {
    const li = document.createElement('li');
    li.className = 'order-card';

    const head = document.createElement('div');
    head.className = 'order-head';
    const code = document.createElement('span');
    code.className = 'order-code';
    code.textContent = order.code;
    const age = document.createElement('span');
    age.className = 'order-age';
    age.textContent = timeAgo(order.createdAt);
    if (order.createdAt) age.title = formatDate(order.createdAt);
    head.append(code, age);

    const customer = document.createElement('div');
    customer.className = 'order-customer';
    const name = document.createElement('span');
    name.className = 'account-name';
    name.textContent = order.customerName;
    const email = document.createElement('span');
    email.className = 'account-email';
    email.textContent = order.customerEmail;
    customer.append(name, email);

    const lines = document.createElement('ul');
    lines.className = 'order-lines';
    for (const line of order.lines) {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `${line.name} x${line.quantity}`;
      const amount = document.createElement('span');
      amount.textContent = formatCurrency(line.price * line.quantity);
      item.append(label, amount);
      lines.append(item);
    }

    const total = document.createElement('div');
    total.className = 'order-total';
    total.innerHTML = '<span>Total</span><span></span>';
    total.lastElementChild.textContent = formatCurrency(order.total);

    const actions = document.createElement('div');
    actions.className = 'order-actions';
    for (const [action, text, cls] of [
      ['cancel', 'No llegó: cancelar', 'btn btn-danger-ghost btn-small'],
      ['confirm', 'Llegó: confirmar', 'btn btn-primary btn-small'],
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = cls;
      btn.dataset.action = action;
      btn.dataset.id = order.id;
      btn.textContent = text;
      actions.append(btn);
    }

    li.append(head, customer, lines, total, actions);
    return li;
  }

  async _confirm(order, btn) {
    const confirmed = await confirmDialog({
      title: 'Confirmar pedido',
      message: `¿El pedido ${order.code} de ${order.customerName} llegó por WhatsApp?`,
      detail: 'Saldrá de esta lista. Las unidades siguen descontadas del stock; ajusta el inventario en Productos si hace falta.',
      confirmText: 'Confirmar',
    });
    if (!confirmed) return;
    await this._run(btn, () => this.confirmOrderUseCase.execute(order));
  }

  async _cancel(order, btn) {
    const confirmed = await confirmDialog({
      title: 'Cancelar pedido',
      message: `¿Cancelar el pedido ${order.code} de ${order.customerName}?`,
      detail: order.lines.map((l) => `• ${l.name} x${l.quantity}`).join('\n'),
      note: 'Estas unidades vuelven al stock y quedan disponibles para la venta.',
      confirmText: 'Cancelar pedido',
      cancelText: 'Volver',
      danger: true,
    });
    if (!confirmed) return;
    await this._run(btn, () => this.cancelOrderUseCase.execute(order));
  }

  async _run(btn, action) {
    this.errorEl.hidden = true;
    btn.disabled = true;
    try {
      await action();
      // The live listener removes the order from the list.
    } catch (err) {
      this._showError(err.message);
      btn.disabled = false;
    }
  }

  _showError(message) {
    this.errorEl.textContent = message;
    this.errorEl.hidden = false;
  }
}
