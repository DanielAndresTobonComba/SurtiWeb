// Security regression suite: replays every attack from the security review
// against the real firestore.rules and the real order code, on the emulator.
// Each attack must stay blocked and every legitimate flow must keep working.
// Run with: npm run test:seguridad
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc, setDoc, getDoc, getDocs, updateDoc, collection, writeBatch, serverTimestamp, increment, query, where,
} from 'firebase/firestore';

const ROOT = new URL('../', import.meta.url);
const TMP = new URL('./.tmp/', import.meta.url);

// The app loads Firebase from Google's CDN; Node uses the npm package instead.
// This copies the real order code with only those import lines rewired.
function loadOrderCode() {
  mkdirSync(TMP, { recursive: true });
  const src = (path) => readFileSync(new URL(path, ROOT), 'utf8');
  const copy = (from, to) => writeFileSync(new URL(to, TMP), src(from).replace(/'\.\/(\w+)\.js'/g, "'./$1.mjs'"));
  for (const name of ['Order', 'StockShortageError', 'OrderRepository']) copy(`js/features/orders/domain/${name}.js`, `${name}.mjs`);
  copy('js/features/invoice/domain/Invoice.js', 'Invoice.mjs');
  copy('js/features/invoice/domain/InvoiceLine.js', 'InvoiceLine.mjs');
  copy('js/features/catalog/domain/Product.js', 'Product.mjs');
  const repo = src('js/features/orders/infrastructure/FirestoreOrderRepository.js')
    .replace('https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js', 'firebase/firestore')
    .replace("import { db } from '../../../core/firebase.js';", 'let db; export function useDb(d) { db = d; }')
    .replace(/'\.\.\/domain\/(\w+)\.js'/g, "'./$1.mjs'");
  writeFileSync(new URL('FirestoreOrderRepository.mjs', TMP), repo);
}

let env;
let StockShortageError;
let Invoice;
let Product;
const repos = {};

async function repoFor(uid) {
  // A separate module instance per user, each bound to that user's database.
  const mod = await import(new URL(`FirestoreOrderRepository.mjs?u=${uid}`, TMP));
  mod.useDb(env.authenticatedContext(uid).firestore());
  return new mod.FirestoreOrderRepository();
}

const CUSTOMER = { uid: 'mallory', displayName: 'Mallory', email: 'mallory@x.co' };
const header = (extra = {}) => ({
  uid: 'mallory', customerName: 'Mallory', customerEmail: 'mallory@x.co', invoiceId: 'FV-1',
  status: 'pendiente', createdAt: serverTimestamp(), ...extra,
});
const product = (name, price, stock, active = true) => ({ name, price, unit: 'Unidad', stock, active });

async function asAdmin(fn) {
  let out;
  await env.withSecurityRulesDisabled(async (ctx) => { out = await fn(ctx.firestore()); });
  return out;
}
const stockOf = (id) => asAdmin(async (db) => (await getDoc(doc(db, `products/${id}`))).data().stock);
const productData = (id) => asAdmin(async (db) => (await getDoc(doc(db, `products/${id}`))).data());

function invoiceOf(lines) {
  const inv = new Invoice('FV-TEST');
  for (const [id, qty, price, name] of lines) inv.addLine(new Product({ id, name, price, unit: 'Unidad', stock: 999 }), qty);
  return inv;
}

/** A hand-made order + reservation batch, as an attacker would send it. */
function reservationBatch(db, { qty = 2, stockDrop = qty, price = 4500, name = 'Leche', productId = 'p1', orderHeader = header() } = {}) {
  const ref = doc(collection(db, 'orders'));
  const b = writeBatch(db);
  b.set(ref, orderHeader);
  b.update(doc(db, `products/${productId}`), {
    stock: increment(-stockDrop), lastOrderId: ref.id,
    [`reservations.${ref.id}`]: { quantity: qty, price, name },
  });
  return { ref, batch: b };
}

before(async () => {
  loadOrderCode();
  ({ StockShortageError } = await import(new URL('StockShortageError.mjs', TMP)));
  ({ Invoice } = await import(new URL('Invoice.mjs', TMP)));
  ({ Product } = await import(new URL('Product.mjs', TMP)));
  env = await initializeTestEnvironment({
    projectId: 'demo-seguridad',
    firestore: { rules: readFileSync(new URL('firestore.rules', ROOT), 'utf8') },
  });
  for (const uid of ['admin', 'mallory', 'victima']) repos[uid] = await repoFor(uid);
});

beforeEach(async () => {
  await env.clearFirestore();
  await asAdmin(async (db) => {
    await setDoc(doc(db, 'users/admin'), { email: 'admin@x.co', displayName: 'Admin', role: 'admin', searchTokens: [] });
    await setDoc(doc(db, 'users/mallory'), { email: 'mallory@x.co', displayName: 'Mallory', role: 'client', searchTokens: [] });
    await setDoc(doc(db, 'users/victima'), { email: 'victima@x.co', displayName: 'Victima', role: 'client', searchTokens: [] });
    await setDoc(doc(db, 'products/p1'), product('Leche', 4500, 10));
    await setDoc(doc(db, 'products/p2'), product('Kumis', 6200, 10));
    await setDoc(doc(db, 'products/oculto'), product('Oculto', 9999, 5, false));
    await setDoc(doc(db, 'orders/ajeno'), { uid: 'victima', customerName: 'Victima', customerEmail: 'victima@x.co', invoiceId: 'x', status: 'pendiente', createdAt: new Date() });
  });
});

after(async () => {
  await env?.cleanup();
});

const db = (uid) => env.authenticatedContext(uid).firestore();

// ---------- Legitimate flows keep working ----------

test('un pedido normal reserva stock, precio y nombre en cada producto', async () => {
  const id = await repos.mallory.placeOrder(invoiceOf([['p1', 3, 4500, 'Leche'], ['p2', 2, 6200, 'Kumis']]), CUSTOMER);
  assert.equal(await stockOf('p1'), 7);
  assert.equal(await stockOf('p2'), 8);
  assert.deepEqual((await productData('p1')).reservations[id], { quantity: 3, price: 4500, name: 'Leche' });
});

test('un pedido con 40 productos distintos funciona (sin límite de productos)', async () => {
  await asAdmin(async (adb) => { for (let i = 0; i < 40; i++) await setDoc(doc(adb, `products/m${i}`), product(`Producto ${i}`, 1000 + i, 5)); });
  const lines = Array.from({ length: 40 }, (_, i) => [`m${i}`, 1, 1000 + i, `Producto ${i}`]);
  await repos.mallory.placeOrder(invoiceOf(lines), CUSTOMER);
  assert.equal(await stockOf('m39'), 4);
});

test('el admin ve el pedido con líneas y total calculados desde las reservas', async () => {
  const id = await repos.mallory.placeOrder(invoiceOf([['p1', 2, 4500, 'Leche'], ['p2', 1, 6200, 'Kumis']]), CUSTOMER);
  const orders = await new Promise((resolve, reject) => {
    const stop = repos.admin.watchPending((list) => { if (list.find((o) => o.id === id)?.lines.length === 2) { stop(); resolve(list); } }, reject);
  });
  const order = orders.find((o) => o.id === id);
  assert.equal(order.total, 2 * 4500 + 6200);
  assert.equal(order.customerName, 'Mallory');
});

test('cancelar devuelve exactamente lo reservado y no se puede cancelar dos veces', async () => {
  const id = await repos.mallory.placeOrder(invoiceOf([['p1', 4, 4500, 'Leche']]), CUSTOMER);
  await repos.admin.cancel(id);
  assert.equal(await stockOf('p1'), 10);
  assert.equal((await productData('p1')).reservations[id], undefined);
  await assert.rejects(repos.admin.cancel(id), /ya no está pendiente/);
  assert.equal(await stockOf('p1'), 10);
});

test('confirmar deja el stock vendido y quita la reserva', async () => {
  const id = await repos.mallory.placeOrder(invoiceOf([['p1', 4, 4500, 'Leche']]), CUSTOMER);
  await repos.admin.confirm(id);
  assert.equal(await stockOf('p1'), 6);
  assert.equal((await productData('p1')).reservations[id], undefined);
  await assert.rejects(repos.admin.cancel(id), /ya no está pendiente/);
});

test('un producto ocultado en plena compra se informa como faltante', async () => {
  await asAdmin((adb) => updateDoc(doc(adb, 'products/p2'), { active: false }));
  await assert.rejects(repos.mallory.placeOrder(invoiceOf([['p1', 1, 4500, 'Leche'], ['p2', 1, 6200, 'Kumis']]), CUSTOMER), (err) => err instanceof StockShortageError && err.shortages[0].productId === 'p2');
});

test('si el precio cambió antes de enviar, el pedido se detiene y avisa', async () => {
  await asAdmin((adb) => updateDoc(doc(adb, 'products/p1'), { price: 4800 }));
  await assert.rejects(repos.mallory.placeOrder(invoiceOf([['p1', 1, 4500, 'Leche']]), CUSTOMER), /precios cambiaron/);
  assert.equal(await stockOf('p1'), 10);
});

test('el admin puede editar un producto sin borrar las reservas pendientes', async () => {
  const id = await repos.mallory.placeOrder(invoiceOf([['p1', 2, 4500, 'Leche']]), CUSTOMER);
  await assertSucceeds(updateDoc(doc(db('admin'), 'products/p1'), { name: 'Leche', price: 4600, unit: 'Unidad', stock: 30, active: true }));
  assert.equal((await productData('p1')).reservations[id].quantity, 2);
});

// ---------- Order integrity attacks ----------

test('ataque: un pedido fantasma queda vacío y cancelarlo no infla el stock', async () => {
  await assertSucceeds(setDoc(doc(db('mallory'), 'orders/fantasma'), header()));
  await repos.admin.cancel('fantasma');
  assert.equal(await stockOf('p1'), 10);
});

test('ataque: el formato viejo de pedido (items, lines, total) es rechazado', async () => {
  await assertFails(setDoc(doc(db('mallory'), 'orders/viejo'), { ...header(), items: { p1: 50 }, lines: [], total: 0 }));
});

test('ataque: precio falso en la reserva', async () => {
  await assertFails(reservationBatch(db('mallory'), { price: 1 }).batch.commit());
});

test('ataque: nombre de producto inventado', async () => {
  await assertFails(reservationBatch(db('mallory'), { name: 'Regalo gratis' }).batch.commit());
});

test('ataque: reservar 5 unidades descontando solo 1', async () => {
  await assertFails(reservationBatch(db('mallory'), { qty: 5, stockDrop: 1 }).batch.commit());
});

test('ataque: firmar el pedido como otro negocio', async () => {
  await assertFails(setDoc(doc(db('mallory'), 'orders/suplantado'), header({ customerName: 'Tienda Los Pinos' })));
  await assertFails(setDoc(doc(db('mallory'), 'orders/suplantado2'), header({ customerEmail: 'otro@x.co' })));
  await assertFails(setDoc(doc(db('mallory'), 'orders/suplantado3'), header({ uid: 'victima' })));
});

test('ataque: cambiar o borrar reservas de otro pedido', async () => {
  const id = await repos.victima.placeOrder(invoiceOf([['p1', 1, 4500, 'Leche']]), { uid: 'victima', displayName: 'Victima', email: 'victima@x.co' });
  const m = db('mallory');
  const { batch } = reservationBatch(m, { qty: 1 });
  batch.update(doc(m, 'products/p1'), { [`reservations.${id}`]: { quantity: 1, price: 1, name: 'x' } });
  await assertFails(batch.commit());
  // Deleting it outright is just as blocked.
  const { deleteField } = await import('firebase/firestore');
  await assertFails(updateDoc(doc(m, 'products/p1'), { [`reservations.${id}`]: deleteField() }));
  assert.equal((await productData('p1')).reservations[id].quantity, 1);
});

test('ataque: reusar un pedido existente para reservar más', async () => {
  const m = db('mallory');
  const b = writeBatch(m);
  b.update(doc(m, 'products/p1'), { stock: increment(-1), lastOrderId: 'ajeno', 'reservations.ajeno': { quantity: 1, price: 4500, name: 'Leche' } });
  await assertFails(b.commit());
});

test('ataque: dejar el stock negativo', async () => {
  await assertFails(reservationBatch(db('mallory'), { qty: 999 }).batch.commit());
});

test('ataque: reservar un producto oculto', async () => {
  await assertFails(reservationBatch(db('mallory'), { productId: 'oculto', price: 9999, name: 'Oculto', qty: 1 }).batch.commit());
});

// ---------- Confidentiality ----------

test('ataque: un cliente lee un producto oculto (y sí lee los activos)', async () => {
  await assertFails(getDoc(doc(db('mallory'), 'products/oculto')));
  await assertSucceeds(getDoc(doc(db('mallory'), 'products/p1')));
  await assertSucceeds(getDocs(query(collection(db('mallory'), 'products'), where('active', '==', true))));
});

test('ataque: un cliente lee pedidos o perfiles ajenos', async () => {
  await assertFails(getDoc(doc(db('mallory'), 'orders/ajeno')));
  await assertFails(getDoc(doc(db('mallory'), 'users/victima')));
  await assertFails(getDocs(collection(db('mallory'), 'users')));
});

test('ataque: una cuenta sin perfil no lee nada', async () => {
  await assertFails(getDoc(doc(db('intruso'), 'products/p1')));
  await assertFails(setDoc(doc(db('intruso'), 'orders/x'), { ...header(), uid: 'intruso' }));
});

// ---------- Privilege escalation ----------

test('ataque: un cliente se vuelve admin o crea un perfil admin', async () => {
  await assertFails(updateDoc(doc(db('mallory'), 'users/mallory'), { role: 'admin' }));
  await assertFails(setDoc(doc(db('nuevo'), 'users/nuevo'), { email: 'n@x.co', displayName: 'N', role: 'admin', searchTokens: [] }));
});

test('ataque: un cliente cambia precios o cierra su propio pedido', async () => {
  await assertFails(updateDoc(doc(db('mallory'), 'products/p1'), { price: 1 }));
  await setDoc(doc(db('mallory'), 'orders/propio'), header());
  await assertFails(updateDoc(doc(db('mallory'), 'orders/propio'), { status: 'cancelado', closedAt: serverTimestamp() }));
});

test('el admin no puede quitarse su propio rol, pero sí gestionar el de otros', async () => {
  await assertFails(updateDoc(doc(db('admin'), 'users/admin'), { role: 'client' }));
  await assertSucceeds(updateDoc(doc(db('admin'), 'users/victima'), { role: 'admin' }));
  await assertFails(updateDoc(doc(db('admin'), 'users/admin'), { role: 'client' }));
});

// ---------- Stored content (XSS and size) ----------

test('ataque: guardar HTML o textos gigantes en productos y perfiles', async () => {
  const adb = db('admin');
  await assertFails(setDoc(doc(adb, 'products/xss'), product('<img src=x onerror=alert(1)>', 1, 1)));
  await assertFails(setDoc(doc(adb, 'products/largo'), product('x'.repeat(101), 1, 1)));
  await assertFails(setDoc(doc(adb, 'users/xss'), { email: 'x@x.co', displayName: '<script>alert(1)</script>', role: 'client', searchTokens: [] }));
  await assertSucceeds(setDoc(doc(adb, 'products/normal'), product('Yogurt Alquería Melocotón 200g', 2600, 24)));
});

// ---------- Direct API attacks (skipping the app, with a valid client account) ----------
// Everything below is what someone could send straight to the Firestore API
// with the public key and their own login. Only firestore.rules stand in the way.

test('API: tipos cambiados en la reserva (decimal, texto, negativo, cero)', async () => {
  const m = db('mallory');
  for (const bad of [{ qty: 1.5, stockDrop: 1.5 }, { qty: -3, stockDrop: -3 }, { qty: 0, stockDrop: 0 }]) {
    await assertFails(reservationBatch(m, bad).batch.commit());
  }
  await assertFails(reservationBatch(m, { price: '4500' }).batch.commit());
  assert.equal(await stockOf('p1'), 10);
});

test('API: campos extra en el pedido o en el producto (asignación masiva)', async () => {
  const m = db('mallory');
  await assertFails(setDoc(doc(m, 'orders/extra1'), header({ status: 'confirmado' })));
  await assertFails(setDoc(doc(m, 'orders/extra2'), { ...header(), total: 1, role: 'admin' }));
  await assertFails(setDoc(doc(m, 'orders/extra3'), header({ createdAt: new Date('2020-01-01') })));
  // A real reservation that also tries to sneak in a price or visibility change.
  const { batch, ref } = reservationBatch(m, { qty: 1 });
  batch.update(doc(m, 'products/p1'), { price: 1, active: true, [`reservations.${ref.id}`]: { quantity: 1, price: 4500, name: 'Leche' } });
  await assertFails(batch.commit());
  assert.equal((await productData('p1')).price, 4500);
});

test('API: rutas manipuladas en el id del pedido (path traversal)', async () => {
  const m = db('mallory');
  for (const evil of ['ajeno/../fantasma', '../users/mallory', 'a/b', '']) {
    const b = writeBatch(m);
    b.update(doc(m, 'products/p1'), { stock: increment(-1), lastOrderId: evil, [`reservations.${evil.replace(/[./]/g, '_') || 'x'}`]: { quantity: 1, price: 4500, name: 'Leche' } });
    await assertFails(b.commit());
  }
  assert.equal(await stockOf('p1'), 10);
});

test('API: cadenas de "inyección" en textos y búsquedas no tienen efecto', async () => {
  const m = db('mallory');
  // There is no query language to inject into: these are stored as plain,
  // inert text and change nothing else.
  for (const [i, evil] of ["' OR 1=1 --", '{"$gt": ""}', '"; DROP TABLE orders; --'].entries()) {
    await assertSucceeds(setDoc(doc(m, `orders/inj${i}`), header({ invoiceId: evil })));
    assert.equal((await asAdmin(async (adb) => (await getDoc(doc(adb, `orders/inj${i}`))).data())).invoiceId, evil);
  }
  assert.equal(await stockOf('p1'), 10);
  // HTML and oversized text are refused outright.
  await assertFails(setDoc(doc(m, 'orders/inj-html'), header({ invoiceId: '<script>alert(1)</script>' })));
  await assertFails(setDoc(doc(m, 'orders/inj-long'), header({ invoiceId: 'x'.repeat(41) })));
  // The admin account search is a parameterised query: odd input just finds nothing.
  const found = await getDocs(query(collection(db('admin'), 'users'), where('searchTokens', 'array-contains', "' OR 1=1 --")));
  assert.equal(found.size, 0);
});

test('API: consultas sin filtro, colecciones desconocidas y borrados', async () => {
  const m = db('mallory');
  await assertFails(getDocs(collection(m, 'products'))); // must ask only for active ones
  await assertFails(getDocs(collection(m, 'orders'))); // must ask only for their own
  await assertSucceeds(getDocs(query(collection(m, 'orders'), where('uid', '==', 'mallory'))));
  await assertFails(setDoc(doc(m, 'secretos/x'), { a: 1 }));
  await assertFails(getDoc(doc(m, 'secretos/x')));
  const { deleteDoc } = await import('firebase/firestore');
  await assertFails(deleteDoc(doc(m, 'products/p1')));
  await setDoc(doc(m, 'orders/mio'), header());
  await assertFails(deleteDoc(doc(m, 'orders/mio')));
  await assertFails(deleteDoc(doc(m, 'users/mallory')));
});

test('API: un cliente no cambia su propio nombre o correo de perfil', async () => {
  const m = db('mallory');
  await assertFails(updateDoc(doc(m, 'users/mallory'), { displayName: 'Tienda Los Pinos' }));
  await assertFails(updateDoc(doc(m, 'users/mallory'), { email: 'otro@x.co' }));
});
