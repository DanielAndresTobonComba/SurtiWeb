// Screenshots of every screen of the app, signed in as an administrator, for
// the wireframe document. Runs only on the emulators, with sample data, and
// only when asked: `npm run capturas` (the regular test commands skip it).
// Images are saved to tests/capturas/.
import { test, expect } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp, FieldValue } from 'firebase-admin/firestore';

test.skip(!process.env.CAPTURAS, 'Solo con "npm run capturas"');

const OUT = new URL('./capturas/', import.meta.url).pathname;
// New random password every run, so no credentials live in the repository.
const PASSWORD = `Pc-${randomBytes(18).toString('base64url')}`;
const ADMIN = { email: 'admin@surtiweb.test', password: PASSWORD, displayName: 'Administrador SurtiWeb' };
const CLIENTS = [
  { email: 'tienda.lospinos@surtiweb.test', displayName: 'Tienda Los Pinos' },
  { email: 'pedidos.elsol@surtiweb.test', displayName: 'Supermercado El Sol' },
  { email: 'minimercado.elprado@surtiweb.test', displayName: 'Minimercado El Prado' },
];
const catalog = JSON.parse(readFileSync(new URL('../data/products.json', import.meta.url), 'utf8'));

function searchTokens(displayName, email) {
  const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const words = [...norm(displayName).split(/[^a-z0-9]+/), norm(email), ...norm(email).split(/[^a-z0-9]+/)].filter(Boolean);
  return [...new Set(words.flatMap((w) => Array.from({ length: Math.min(w.length, 20) }, (_, i) => w.slice(0, i + 1))))];
}

async function seed() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Las capturas solo corren en el emulador: npm run capturas');
  const app = initializeApp({ projectId: 'surtiweb' }, `capturas-${Date.now()}`);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const users = {};
  for (const [u, role] of [[ADMIN, 'admin'], ...CLIENTS.map((c) => [c, 'client'])]) {
    const created = await auth.createUser({ email: u.email, password: PASSWORD, displayName: u.displayName });
    await db.doc(`users/${created.uid}`).set({ email: u.email, displayName: u.displayName, role, searchTokens: searchTokens(u.displayName, u.email) });
    users[u.email] = created.uid;
  }
  // Varied stock so every state shows up: plenty, low, sold out and hidden.
  const stockOf = { 'ALQ-012': 0, 'ALQ-008': 8, 'ALQ-003': 4 };
  for (const p of catalog) {
    await db.doc(`products/${p.id}`).set({
      name: p.name, price: p.price, unit: p.unit,
      stock: stockOf[p.id] ?? 40,
      active: p.id !== 'ALQ-011', // Avena: hidden from sale
    });
  }
  // Two pending orders waiting in the admin queue, reserved the way the app
  // does it: the order says who and when; each product holds its reservation.
  const order = async (client, minutesAgo, lines) => {
    const ref = await db.collection('orders').add({
      uid: users[client.email], customerName: client.displayName, customerEmail: client.email, invoiceId: 'FV-SW-000014',
      status: 'pendiente', createdAt: Timestamp.fromMillis(Date.now() - minutesAgo * 60000),
    });
    for (const [id, q] of lines) {
      const p = catalog.find((x) => x.id === id);
      await db.doc(`products/${id}`).update({
        stock: FieldValue.increment(-q), lastOrderId: ref.id,
        [`reservations.${ref.id}`]: { quantity: q, price: p.price, name: p.name },
      });
    }
  };
  await order(CLIENTS[0], 185, [['ALQ-001', 12], ['ALQ-006', 4]]);
  await order(CLIENTS[1], 25, [['ALQ-004', 20], ['ALQ-007', 3]]);
  return { db };
}

// Stand-in for WhatsApp: shows the message the app tried to send.
function whatsAppStub(url) {
  const text = new URL(url).searchParams.get('text') || '';
  const safe = text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <body style="font-family:sans-serif;background:#e5ddd5;margin:0;padding:16px">
    <p style="font-size:12px;color:#555">Simulación de WhatsApp (prueba automática)</p>
    <pre style="white-space:pre-wrap;background:#dcf8c6;padding:12px;border-radius:8px;font:14px sans-serif">${safe}</pre></body>`;
}

test('capturas de todas las secciones (superusuario)', async ({ browser }, testInfo) => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const { db } = await seed();

  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  // The unmodified app, pointed at the emulators.
  await context.route('**/js/core/firebase.js', async (route) => {
    const original = await (await route.fetch()).text();
    await route.fulfill({
      contentType: 'text/javascript',
      body: `${original}
import { connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { connectFirestoreEmulator } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', 8080);`,
    });
  });
  // Safety net: anything that would reach the real Firebase goes to the emulator
  // instead (e.g. the secondary app the Cuentas tab uses to create accounts).
  await context.route(/^https:\/\/(identitytoolkit|securetoken)\.googleapis\.com\//, async (route) => {
    const u = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `http://127.0.0.1:9099/${u.host}${u.pathname}${u.search}` }) });
  });
  await context.route(/^https:\/\/firestore\.googleapis\.com\//, (route) => route.abort());
  await context.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) =>
    route.fulfill({ contentType: 'text/html', body: whatsAppStub(route.request().url()) })
  );

  const page = await context.newPage();
  let n = 0;
  const shot = async (name, target = page, fullPage = false) => {
    await target.waitForTimeout(350); // let popups and live data settle
    await target.screenshot({ path: `${OUT}${String(++n).padStart(2, '0')}-${name}.png`, fullPage, animations: 'disabled' });
  };
  const dialog = (text) => page.locator('dialog.confirm-dialog', { hasText: text });

  // ---------- Inicio de sesión ----------
  await page.goto('/');
  await expect(page.locator('#login-screen')).toBeVisible();
  await shot('inicio-sesion');

  await page.fill('#email', ADMIN.email);
  await page.fill('#password', 'contraseña-equivocada');
  await page.click('#login-form button[type="submit"]');
  await expect(page.locator('#login-error')).toBeVisible();
  await shot('inicio-sesion-error');

  // ---------- Recuperar contraseña ----------
  await page.click('#show-reset-link');
  await expect(page.locator('#reset-view')).toBeVisible();
  await shot('recuperar-contrasena');
  await page.click('#reset-form button[type="submit"]');
  await expect(page.locator('#reset-success')).toBeVisible();
  await shot('recuperar-contrasena-enviado');
  await page.click('#show-login-link');

  await page.fill('#password', ADMIN.password);
  await page.click('#login-form button[type="submit"]');
  await expect(page.locator('#app-screen')).toBeVisible();

  // ---------- Facturación ----------
  await expect(page.locator('#orders-count')).toHaveText('2');
  await shot('facturacion-vacia');

  const search = page.locator('#product-select .picker-input');
  await search.fill('leche');
  await expect(page.locator('.picker-option').first()).toBeVisible();
  await shot('facturacion-buscador');

  const add = async (name, qty) => {
    await search.fill(name);
    await page.locator('.picker-option', { hasText: name }).first().click();
    await page.fill('#product-qty', String(qty));
    await page.click('#add-product-btn');
  };
  await add('Leche Entera Alquería 1L', 6);
  await add('Kumis Alquería 1L', 2);
  await add('Queso Campesino Alquería 250g', 1);
  await expect(page.locator('#invoice-body tr')).toHaveCount(3);
  await shot('facturacion-factura');

  await page.click('#clear-invoice-btn');
  await expect(dialog('Vaciar factura')).toBeVisible();
  await shot('facturacion-popup-vaciar');
  await dialog('Vaciar factura').getByRole('button', { name: 'Cancelar' }).click();

  await page.click('#send-whatsapp-btn');
  await expect(dialog('Enviar factura')).toBeVisible();
  await shot('facturacion-popup-enviar');
  const popupPromise = context.waitForEvent('page');
  await dialog('Enviar factura').getByRole('button', { name: 'Enviar', exact: true }).click();
  const whatsapp = await popupPromise;
  await whatsapp.setViewportSize({ width: 393, height: 852 });
  await whatsapp.waitForURL(/wa\.me/);
  await shot('whatsapp-mensaje', whatsapp);
  await whatsapp.close();
  await expect(page.locator('#orders-count')).toHaveText('3'); // the order just sent joins the queue

  // Someone else buys Arequipe while this invoice is being filled in.
  await add('Arequipe Alquería 250g', 5);
  await add('Leche Deslactosada Alquería 1L', 2);
  await db.doc('products/ALQ-008').update({ stock: 2 });
  await page.click('#send-whatsapp-btn');
  await dialog('Enviar factura').getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(dialog('Cambió la disponibilidad')).toBeVisible({ timeout: 30_000 });
  await shot('facturacion-aviso-faltante');
  await dialog('Cambió la disponibilidad').getByRole('button', { name: 'Revisar factura' }).click();
  await shot('facturacion-factura-ajustada');

  // ---------- Pedidos ----------
  await page.click('[data-tab="orders-section"]');
  await expect(page.locator('.order-card')).toHaveCount(3);
  await shot('pedidos-pendientes', page, true);
  await page.locator('.order-card').first().getByRole('button', { name: 'Llegó: confirmar' }).click();
  await expect(dialog('Confirmar pedido')).toBeVisible();
  await shot('pedidos-popup-confirmar');
  await dialog('Confirmar pedido').getByRole('button', { name: 'Cancelar' }).click();
  await page.locator('.order-card').first().getByRole('button', { name: 'No llegó: cancelar' }).click();
  await expect(dialog('Cancelar pedido')).toBeVisible();
  await shot('pedidos-popup-cancelar');
  await dialog('Cancelar pedido').getByRole('button', { name: 'Volver' }).click();

  // ---------- Productos ----------
  await page.click('[data-tab="products-section"]');
  await expect(page.locator('#products-status')).toBeVisible();
  await shot('productos-buscador');
  await page.fill('#products-filter', 'alquería');
  await expect(page.locator('.product-row').first()).toBeVisible();
  await shot('productos-resultados');

  await page.click('#new-product-btn');
  const form = page.locator('dialog form.product-form');
  await form.locator('[name="name"]').fill('Yogurt Alquería Melocotón 200g');
  await form.locator('[name="price"]').fill('2.600');
  await form.locator('[name="stock"]').fill('24');
  await shot('productos-popup-nuevo');
  await form.getByRole('button', { name: 'Crear producto' }).click();
  await expect(page.locator('.product-row', { hasText: 'Melocotón' })).toBeVisible();
  await shot('productos-creado');

  await page.fill('#products-filter', 'kumis');
  await page.locator('.product-row', { hasText: 'Kumis' }).getByRole('button', { name: 'Editar' }).click();
  await expect(page.locator('dialog form.product-form')).toBeVisible();
  await shot('productos-popup-editar');
  await page.locator('dialog form.product-form').getByRole('button', { name: 'Cancelar' }).click();
  await page.locator('.product-row', { hasText: 'Kumis' }).getByRole('button', { name: 'Eliminar' }).click();
  await expect(dialog('Eliminar producto')).toBeVisible();
  await shot('productos-popup-eliminar');
  await dialog('Eliminar producto').getByRole('button', { name: 'Cancelar' }).click();

  // ---------- Cuentas ----------
  await page.click('[data-tab="accounts-section"]');
  await expect(page.locator('#account-form')).toBeVisible();
  await shot('cuentas', page, true);
  await page.fill('#account-name', 'Autoservicio La Esquina');
  await page.fill('#account-email', 'autoservicio.laesquina@surtiweb.test');
  await page.click('#account-form button[type="submit"]');
  await expect(page.locator('#account-form-success')).toBeVisible({ timeout: 30_000 });
  await shot('cuentas-creada', page, true);

  await page.fill('#accounts-search', 'super');
  await expect(page.locator('.account-row').first()).toBeVisible();
  await shot('cuentas-busqueda', page, true);
  await page.locator('.account-row', { hasText: 'Supermercado El Sol' }).getByRole('button', { name: 'Eliminar' }).click();
  await expect(dialog('Eliminar cuenta')).toBeVisible();
  await shot('cuentas-popup-eliminar');
  await dialog('Eliminar cuenta').getByRole('button', { name: 'Cancelar' }).click();

  await context.close();
});
