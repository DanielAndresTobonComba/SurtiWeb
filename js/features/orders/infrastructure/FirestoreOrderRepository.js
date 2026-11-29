import {
  collection,
  doc,
  query,
  where,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  increment,
  deleteField,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db } from '../../../core/firebase.js';
import { OrderRepository } from '../domain/OrderRepository.js';
import { StockShortageError } from '../domain/StockShortageError.js';
import { Order, ORDER_STATUS } from '../domain/Order.js';

const MAX_ATTEMPTS = 12;
// Errors that only mean "other orders got there first, try again with fresh
// data": a stale write rejected by the rules (stock would go below 0), or the
// transaction aborted because many customers wrote the same product at once.
const RETRYABLE = new Set(['permission-denied', 'aborted', 'failed-precondition', 'resource-exhausted']);
const NOT_PENDING = 'Este pedido ya no está pendiente';
const PRICES_CHANGED = 'Los precios cambiaron mientras enviabas. Revisa la factura y vuelve a enviarla.';

const reservationField = (orderId) => `reservations.${orderId}`;

// Adapter. Stock is reserved product by product: each product lowers its own
// stock and records the reservation (quantity, price, name) under the order id.
// firestore.rules check every reservation against the product itself, so an
// order can hold any number of products and nobody can fake its contents. The
// order document only says who ordered and when.
//
// A Firestore transaction acts as the order queue: simultaneous customers are
// run one after another against the same stock, so it is never sold twice.
export class FirestoreOrderRepository extends OrderRepository {
  async placeOrder(invoice, customer) {
    // When many customers order the same product at once, Firestore lets one
    // write through and rejects or aborts the rest. Each retry re-reads the
    // fresh stock, so it either succeeds or turns into a StockShortageError.
    for (let attempt = 1; ; attempt++) {
      try {
        return await this._placeOrderOnce(invoice, customer);
      } catch (err) {
        if (err instanceof StockShortageError || err.message === PRICES_CHANGED) throw err;
        if (RETRYABLE.has(err.code) && attempt < MAX_ATTEMPTS) {
          // Random pause that grows (capped) so simultaneous customers spread out.
          const pause = Math.min(attempt * 300, 2000) + Math.random() * 700;
          await new Promise((resolve) => setTimeout(resolve, pause));
          continue;
        }
        if (err.code === 'unavailable') throw new Error('Sin conexión, revisa tu internet e intenta de nuevo');
        if (RETRYABLE.has(err.code)) {
          throw new Error('Hay muchos pedidos en este momento. Espera unos segundos y vuelve a enviar tu factura.');
        }
        throw new Error('No se pudo registrar el pedido, intenta de nuevo');
      }
    }
  }

  async _placeOrderOnce(invoice, customer) {
    const orderRef = doc(collection(db, 'orders'));
    await runTransaction(db, async (tx) => {
      const productRefs = invoice.lines.map((line) => doc(db, 'products', line.product.id));
      // Transactions must do every read before any write. A product hidden or
      // deleted meanwhile can't be read by customers: it counts as sold out.
      const reads = await Promise.allSettled(productRefs.map((ref) => tx.get(ref)));
      const current = reads.map((r) => (r.status === 'fulfilled' && r.value.exists() ? r.value.data() : null));

      const shortages = [];
      invoice.lines.forEach((line, i) => {
        const data = current[i];
        const available = data && data.active ? data.stock : 0;
        if (available < line.quantity) {
          shortages.push({ productId: line.product.id, name: line.product.name, requested: line.quantity, available });
        }
      });
      if (shortages.length) throw new StockShortageError(shortages);
      // The reservation records the product's current price and name; if they
      // changed since the invoice was filled in, the customer must see them first.
      if (invoice.lines.some((line, i) => current[i].price !== line.product.price || current[i].name !== line.product.name)) {
        throw new Error(PRICES_CHANGED);
      }

      tx.set(orderRef, {
        uid: customer.uid,
        customerName: customer.displayName,
        customerEmail: customer.email,
        invoiceId: invoice.id,
        status: ORDER_STATUS.pending,
        createdAt: serverTimestamp(),
      });
      // The database subtracts from its current value; sending a computed
      // number could be stale if another order committed meanwhile.
      invoice.lines.forEach((line, i) => {
        tx.update(productRefs[i], {
          stock: increment(-line.quantity),
          lastOrderId: orderRef.id,
          [reservationField(orderRef.id)]: { quantity: line.quantity, price: current[i].price, name: current[i].name },
        });
      });
    });
    return orderRef.id;
  }

  /** Pending orders, each with the lines reserved on the products. */
  watchPending(onChange, onError) {
    let orders = null;
    let products = null;
    const emit = () => {
      if (!orders || !products) return;
      onChange(
        orders.map((o) => {
          const lines = products
            .filter((p) => p.reservations?.[o.id])
            .map((p) => ({ productId: p.id, ...p.reservations[o.id] }));
          return new Order({ ...o, lines, total: lines.reduce((sum, l) => sum + l.price * l.quantity, 0) });
        })
      );
    };
    const fail = () => onError(new Error('No se pudieron cargar los pedidos'));
    const stopOrders = onSnapshot(
      query(collection(db, 'orders'), where('status', '==', ORDER_STATUS.pending)),
      (snap) => {
        orders = snap.docs.map((d) => {
          const data = d.data({ serverTimestamps: 'estimate' });
          return { id: d.id, ...data, createdAt: data.createdAt?.toDate() ?? null };
        });
        emit();
      },
      fail
    );
    const stopProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        products = snap.docs.map((d) => ({ id: d.id, reservations: d.data().reservations }));
        emit();
      },
      fail
    );
    return () => {
      stopOrders();
      stopProducts();
    };
  }

  /** Marks it as received on WhatsApp; the units stay sold. */
  async confirm(orderId) {
    await this._close(orderId, ORDER_STATUS.confirmed, 'No se pudo confirmar el pedido, intenta de nuevo');
  }

  /** Marks it as never received and gives its reserved units back to the stock. */
  async cancel(orderId) {
    await this._close(orderId, ORDER_STATUS.cancelled, 'No se pudo cancelar el pedido, intenta de nuevo');
  }

  async _close(orderId, status, failMessage) {
    try {
      // Transactions can't run queries, so find the products first and
      // re-check each reservation inside the transaction.
      const withReservation = await getDocs(
        query(collection(db, 'products'), where(`${reservationField(orderId)}.quantity`, '>', 0))
      );
      await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'orders', orderId);
        const orderSnap = await tx.get(orderRef);
        // Someone else may have closed it meanwhile; never give stock back twice.
        if (!orderSnap.exists() || orderSnap.data().status !== ORDER_STATUS.pending) throw new Error(NOT_PENDING);
        const snaps = await Promise.all(withReservation.docs.map((d) => tx.get(d.ref)));

        tx.update(orderRef, { status, closedAt: serverTimestamp() });
        for (const snap of snaps) {
          const reservation = snap.exists() ? snap.data().reservations?.[orderId] : null;
          if (!reservation) continue;
          tx.update(snap.ref, {
            [reservationField(orderId)]: deleteField(),
            ...(status === ORDER_STATUS.cancelled ? { stock: increment(reservation.quantity) } : {}),
          });
        }
      });
    } catch (err) {
      if (err.message === NOT_PENDING) throw err;
      throw new Error(failMessage);
    }
  }
}
