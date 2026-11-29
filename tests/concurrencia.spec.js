// Concurrency + performance test. N customers each fill an invoice with a
// random basket of several products and all confirm at the same moment (or
// spread over ESCALONADO_MS). It checks that the database never sells more than
// it has, that every order matches its basket, and measures how long each step
// takes for a customer: page load, login, search, add and send.
//
// Settings (environment variables, all optional):
//   USUARIOS=30            customers
//   STOCK=15               initial units of every product
//   PRODUCTOS_MIN=2        products per basket, at least
//   PRODUCTOS_MAX=4        products per basket, at most
//   CANTIDAD_MAX=3         units of each product, at most (at least 1)
//   SEMILLA=2026           same seed = same baskets, so runs are comparable
//   ESCALONADO_MS=0        0 = everyone sends at once; e.g. 10000 = spread over 10 s
import { test, expect } from '@playwright/test';
import { setup, readOutcome, teardown, CATALOG } from './fixtures.js';

const USERS = Number(process.env.USUARIOS || 30);
const STOCK = Number(process.env.STOCK || 15);
const MIN_ITEMS = Number(process.env.PRODUCTOS_MIN || 2);
const MAX_ITEMS = Math.min(Number(process.env.PRODUCTOS_MAX || 4), CATALOG.length);
const MAX_QTY = Math.min(Number(process.env.CANTIDAD_MAX || 3), STOCK);
const SEED = Number(process.env.SEMILLA || 2026);
const SPREAD_MS = Number(process.env.ESCALONADO_MS || 0);
const EMULATOR = process.env.TARGET !== 'prod';

/** Small seeded random generator (mulberry32): same seed, same sequence. */
function randomGenerator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distinct products with a quantity each, never above the product's stock. */
function randomBasket(random) {
  const size = MIN_ITEMS + Math.floor(random() * (MAX_ITEMS - MIN_ITEMS + 1));
  const pool = [...CATALOG];
  const basket = [];
  for (let i = 0; i < size; i++) {
    const [product] = pool.splice(Math.floor(random() * pool.length), 1);
    basket.push({ product, qty: 1 + Math.floor(random() * MAX_QTY) });
  }
  return basket;
}

const money = (n) => n.toLocaleString('es-CO');

function stats(values) {
  if (!values.length) return { n: 0 };
  const v = [...values].sort((a, b) => a - b);
  const pct = (p) => {
    const k = (v.length - 1) * p;
    const f = Math.floor(k);
    return Math.round(v[f] + (v[Math.min(f + 1, v.length - 1)] - v[f]) * (k - f));
  };
  return { n: v.length, min: v[0], p50: pct(0.5), p90: pct(0.9), max: v[v.length - 1], avg: Math.round(v.reduce((s, x) => s + x, 0) / v.length) };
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

async function openCustomer(browser, account, basket, testInfo) {
  const timings = { search: [], add: [] };
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    viewport: { width: 393, height: 852 },
    recordVideo: { dir: testInfo.outputPath('videos'), size: { width: 393, height: 852 } },
  });

  if (EMULATOR) {
    // Point the unmodified app at the Firebase emulators.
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
  }
  await context.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) =>
    route.fulfill({ contentType: 'text/html', body: whatsAppStub(route.request().url()) })
  );

  const page = await context.newPage();
  let t = Date.now();
  await page.goto('/');
  await expect(page.locator('#login-screen')).toBeVisible({ timeout: 30_000 });
  timings.pageLoad = Date.now() - t;

  await page.fill('#email', account.email);
  await page.fill('#password', account.password);
  t = Date.now();
  await page.click('#login-form button[type="submit"]');
  await expect(page.locator('#app-screen')).toBeVisible({ timeout: 60_000 });
  timings.login = Date.now() - t;

  const search = page.locator('#product-select .picker-input');
  for (const { product, qty } of basket) {
    t = Date.now();
    await search.fill(product.name);
    const option = page.locator('.picker-option').filter({ has: page.locator('.picker-name', { hasText: new RegExp(`^${product.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
    await option.click({ timeout: 30_000 }); // waits until the live catalog has loaded too
    timings.search.push(Date.now() - t);

    await page.fill('#product-qty', String(qty));
    const rowsBefore = await page.locator('#invoice-body tr').count();
    t = Date.now();
    await page.click('#add-product-btn');
    await expect(page.locator('#invoice-body tr')).toHaveCount(rowsBefore + 1);
    timings.add.push(Date.now() - t);
  }

  // Leave the customer one tap away from sending.
  await page.click('#send-whatsapp-btn');
  const confirmDialog = page.locator('dialog.confirm-dialog', { hasText: 'Enviar factura' });
  await expect(confirmDialog).toBeVisible();

  return { account, basket, timings, context, page, sendButton: confirmDialog.getByRole('button', { name: 'Enviar', exact: true }) };
}

/** Resolves with what the customer ends up seeing after tapping "Enviar". */
function waitForOutcome({ context, page }) {
  return new Promise((resolve) => {
    const done = (result) => resolve({ ...result, at: Date.now() });
    context.on('page', async (popup) => {
      await popup.waitForURL(/wa\.me|whatsapp/, { timeout: 120_000 }).catch(() => {});
      done({ kind: 'whatsapp', url: popup.url(), shotPage: popup });
    });
    // If the browser blocks the new window, the app opens WhatsApp in the same tab.
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame() && /wa\.me|whatsapp/.test(frame.url())) done({ kind: 'whatsapp', url: frame.url(), shotPage: page });
    });
    // An error shown under the button (e.g. the order could not be registered).
    page
      .locator('#send-error:not([hidden])')
      .waitFor({ timeout: 120_000 })
      .then(async () => done({ kind: 'error', message: await page.locator('#send-error').textContent(), shotPage: page }))
      .catch(() => {});
    page
      .locator('dialog.confirm-dialog', { hasText: 'Cambió la disponibilidad' })
      .waitFor({ timeout: 120_000 })
      .then(() => done({ kind: 'faltante', shotPage: page }))
      .catch(() => done({ kind: 'sin respuesta', shotPage: page }));
  });
}

test.afterAll(async () => {
  await teardown();
});

test(`${USERS} clientes con canastas al azar (${MIN_ITEMS}-${MAX_ITEMS} productos), stock ${STOCK} por producto`, async ({ browser }, testInfo) => {
  const random = randomGenerator(SEED);
  const baskets = Array.from({ length: USERS }, () => randomBasket(random));
  const accounts = await setup({ users: USERS, stock: STOCK });
  const customers = await Promise.all(accounts.map((a, i) => openCustomer(browser, a, baskets[i], testInfo)));

  // Everyone taps "Enviar" at the same moment, or spread over SPREAD_MS.
  const outcomes = customers.map((c) => waitForOutcome(c));
  const clicks = await Promise.all(
    customers.map(async (c) => {
      if (SPREAD_MS) await new Promise((r) => setTimeout(r, Math.floor(random() * SPREAD_MS)));
      const at = Date.now();
      await c.sendButton.click();
      return at;
    })
  );
  const results = await Promise.all(outcomes);
  const outcome = await readOutcome(accounts.map((a) => a.uid));

  const rows = results.map((r, i) => {
    const c = customers[i];
    const message = r.url ? new URL(r.url).searchParams.get('text') || '' : '';
    return {
      customer: c,
      kind: r.kind,
      result:
        r.kind === 'whatsapp' ? 'Pedido registrado' : r.kind === 'faltante' ? 'Aviso de faltante' : r.kind === 'error' ? `Error: ${r.message}` : 'Sin respuesta',
      code: message.match(/Código de pedido: (\w+)/)?.[1] ?? null,
      message,
      sendMs: r.at - clicks[i],
      shotPage: r.shotPage,
    };
  });

  // ---- Evidence: screenshots, videos and tables ----
  for (const r of rows) {
    await testInfo.attach(`${r.customer.account.displayName} - ${r.kind}.png`, { body: await r.shotPage.screenshot(), contentType: 'image/png' });
  }
  for (const c of customers) {
    const video = c.page.video();
    await c.context.close();
    if (video) await testInfo.attach(`${c.account.displayName} - video.webm`, { path: await video.path(), contentType: 'video/webm' });
  }

  const demandById = {};
  const soldById = {};
  for (const r of rows) for (const { product, qty } of r.customer.basket) demandById[product.id] = (demandById[product.id] || 0) + qty;
  for (const o of outcome.orders) for (const [id, qty] of Object.entries(o.items)) soldById[id] = (soldById[id] || 0) + qty;

  const perf = {
    'Carga de la página': stats(customers.map((c) => c.timings.pageLoad)),
    'Inicio de sesión': stats(customers.map((c) => c.timings.login)),
    'Buscar y elegir un producto': stats(customers.flatMap((c) => c.timings.search)),
    'Agregar a la factura': stats(customers.flatMap((c) => c.timings.add)),
    'Enviar → pedido registrado': stats(rows.filter((r) => r.kind === 'whatsapp').map((r) => r.sendMs)),
    'Enviar → aviso de faltante': stats(rows.filter((r) => r.kind === 'faltante').map((r) => r.sendMs)),
  };
  const fmt = (s) => (s.n ? `${s.n} | ${s.min} | ${s.p50} | ${s.p90} | ${s.max} | ${s.avg}` : '0 | — | — | — | — | —');
  const wins = rows.filter((r) => r.kind === 'whatsapp');
  const report = [
    `## Escenario`,
    `${USERS} clientes · ${CATALOG.length} productos con stock inicial ${STOCK} · canastas de ${MIN_ITEMS} a ${MAX_ITEMS} productos y 1 a ${MAX_QTY} unidades · semilla ${SEED} · ${SPREAD_MS ? `envíos repartidos en ${SPREAD_MS / 1000} s` : 'todos envían al mismo tiempo'}`,
    '',
    `## Rendimiento (milisegundos)`,
    `| Paso | Mediciones | Mín | Mediana | 90% | Máx | Promedio |`,
    `|---|---|---|---|---|---|---|`,
    ...Object.entries(perf).map(([step, s]) => `| ${step} | ${fmt(s)} |`),
    '',
    `## Resultado por cliente`,
    `| Cliente | Productos | Unidades | Total | Resultado | Código | Envío (ms) |`,
    `|---|---|---|---|---|---|---|`,
    ...rows.map((r) => {
      const units = r.customer.basket.reduce((s, b) => s + b.qty, 0);
      const total = r.customer.basket.reduce((s, b) => s + b.qty * b.product.price, 0);
      return `| ${r.customer.account.displayName} | ${r.customer.basket.length} | ${units} | $${money(total)} | ${r.result} | ${r.code ?? '—'} | ${r.sendMs} |`;
    }),
    '',
    `## Stock por producto`,
    `| Producto | Inicial | Pedido por clientes | Vendido | Final |`,
    `|---|---|---|---|---|`,
    ...CATALOG.map((p) => `| ${p.name} | ${STOCK} | ${demandById[p.id] || 0} | ${soldById[p.id] || 0} | ${outcome.stockById[p.id]} |`),
    '',
    `Pedidos registrados: ${wins.length} de ${USERS} · Avisos de faltante: ${rows.filter((r) => r.kind === 'faltante').length} · Errores: ${rows.filter((r) => r.kind === 'error' || r.kind === 'sin respuesta').length}`,
  ].join('\n');
  console.log('\n' + report + '\n');
  await testInfo.attach('resultados.md', { body: report, contentType: 'text/markdown' });

  // ---- Checks ----
  expect(rows.filter((r) => r.kind === 'error' || r.kind === 'sin respuesta').map((r) => `${r.customer.account.displayName}: ${r.result}`), 'todos reciben pedido o aviso de faltante').toEqual([]);

  // Stock: final = initial − sold, never negative, for every product.
  for (const p of CATALOG) {
    expect(outcome.stockById[p.id], `stock final de ${p.name}`).toBe(STOCK - (soldById[p.id] || 0));
    expect(outcome.stockById[p.id], `${p.name} nunca queda negativo`).toBeGreaterThanOrEqual(0);
  }

  // Orders: one per WhatsApp opened, each exactly the customer's basket.
  expect(outcome.orders.length, 'pedidos guardados = WhatsApp abiertos').toBe(wins.length);
  expect(new Set(wins.map((r) => r.code)).size, 'códigos de pedido únicos').toBe(wins.length);
  for (const r of wins) {
    const order = outcome.orders.find((o) => o.uid === r.customer.account.uid);
    const expected = Object.fromEntries(r.customer.basket.map((b) => [b.product.id, b.qty]));
    expect(order?.items, `pedido de ${r.customer.account.displayName} = su canasta`).toEqual(expected);
    expect(r.code, `código del mensaje de ${r.customer.account.displayName}`).toBe(order.id.slice(0, 6).toUpperCase());
    // The WhatsApp message lists every product with its quantity, and the total.
    for (const { product, qty } of r.customer.basket) expect(r.message, `mensaje de ${r.customer.account.displayName}`).toContain(`${product.name} x${qty}`);
    expect(r.message).toContain(money(r.customer.basket.reduce((s, b) => s + b.qty * b.product.price, 0)));
  }

  // A shortage is only shown when some product of the basket really ran out.
  // (Stock only goes down during the test, so the final stock proves it.)
  for (const r of rows.filter((x) => x.kind === 'faltante')) {
    const shortOf = r.customer.basket.filter((b) => outcome.stockById[b.product.id] < b.qty);
    expect(shortOf.length, `el faltante de ${r.customer.account.displayName} está justificado`).toBeGreaterThan(0);
  }
});
