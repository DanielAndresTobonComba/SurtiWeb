// Privacy check: uses the app like a person would (login, order, password
// reset, account creation) while recording every URL the browser requests,
// then looks for personal data or secrets inside them. URLs end up in browser
// history, proxy and server logs, so nothing sensitive should travel there.
// Runs only on the emulators: `npm run test:urls`.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

test.skip(!process.env.URLS, 'Solo con "npm run test:urls"');

const ADMIN = { email: 'admin.urls@surtiweb.test', password: 'Admin-Urls-Secreta-91', displayName: 'Administrador Urls' };
const CLIENT = { email: 'cliente.urls@surtiweb.test', password: 'Cliente-Urls-Secreta-47', displayName: 'Tienda Privada Urls' };
const NEW_ACCOUNT = { email: 'nueva.cuenta.urls@surtiweb.test', displayName: 'Negocio Nuevo Urls' };
const catalog = JSON.parse(readFileSync(new URL('../data/products.json', import.meta.url), 'utf8'));

async function seed() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Solo corre en el emulador: npm run test:urls');
  const app = initializeApp({ projectId: 'surtiweb' }, `urls-${Date.now()}`);
  const auth = getAuth(app);
  const db = getFirestore(app);
  for (const [u, role] of [[ADMIN, 'admin'], [CLIENT, 'client']]) {
    const created = await auth.createUser({ email: u.email, password: u.password, displayName: u.displayName });
    await db.doc(`users/${created.uid}`).set({ email: u.email, displayName: u.displayName, role, searchTokens: ['negocio', 'tienda'] });
  }
  for (const p of catalog) await db.doc(`products/${p.id}`).set({ name: p.name, price: p.price, unit: p.unit, stock: 40, active: true });
}

test('las URLs no llevan datos personales ni secretos', async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  await seed();

  // With JavaScript off, the login form must never be usable: a plain HTML
  // submit would put the email and password in the URL.
  const noJs = await browser.newContext({ baseURL: testInfo.project.use.baseURL, javaScriptEnabled: false });
  const noJsPage = await noJs.newPage();
  await noJsPage.goto('/');
  const loginVisibleWithoutJs = await noJsPage.locator('#login-form').isVisible();
  await noJs.close();

  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: { width: 393, height: 852 } });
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
  // Safety net: nothing may reach the real Firebase from this test.
  await context.route(/^https:\/\/(identitytoolkit|securetoken)\.googleapis\.com\//, async (route) => {
    const u = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `http://127.0.0.1:9099/${u.host}${u.pathname}${u.search}` }) });
  });
  await context.route(/^https:\/\/firestore\.googleapis\.com\//, (route) => route.abort());
  await context.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => route.fulfill({ contentType: 'text/html', body: 'ok' }));

  const urls = [];
  context.on('request', (req) => urls.push(req.url()));

  const page = await context.newPage();
  const login = async (u) => {
    await page.goto('/');
    await page.fill('#email', u.email);
    await page.fill('#password', u.password);
    await page.click('#login-form button[type="submit"]');
    await expect(page.locator('#app-screen')).toBeVisible();
  };

  // Login attempt limit: 5 wrong passwords lock that email for a while,
  // even if the 6th one is right; other emails are unaffected.
  await page.goto('/');
  const lockMessages = [];
  for (let i = 1; i <= 6; i++) {
    await page.fill('#email', CLIENT.email);
    await page.fill('#password', i === 6 ? CLIENT.password : `equivocada-${i}`);
    await page.click('#login-form button[type="submit"]');
    await expect(page.locator('#login-error')).toBeVisible();
    lockMessages.push(await page.locator('#login-error').textContent());
  }
  const lockedAfterFive = /Demasiados intentos/.test(lockMessages[4]) && /Demasiados intentos/.test(lockMessages[5]);
  const warnedBefore = /Te quedan 2 intentos/.test(lockMessages[2]);
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('surtiweb.loginFailures')).forEach((k) => localStorage.removeItem(k)));

  // Customer: login, order, logout.
  await login(CLIENT);
  await page.locator('#product-select .picker-input').fill('leche entera');
  await page.locator('.picker-option').first().click();
  await page.click('#add-product-btn');
  await page.click('#send-whatsapp-btn');
  const popup = context.waitForEvent('page');
  await page.locator('dialog.confirm-dialog').getByRole('button', { name: 'Enviar', exact: true }).click();
  await (await popup).waitForLoadState();
  await page.click('#logout-btn');

  // Password reset.
  await page.locator('#login-screen').waitFor();
  await page.click('#show-reset-link');
  await page.fill('#reset-email', CLIENT.email);
  await page.click('#reset-form button[type="submit"]');
  await expect(page.locator('#reset-success')).toBeVisible();

  // Admin: create an account and search accounts.
  await login(ADMIN);
  await page.click('[data-tab="accounts-section"]');
  await page.fill('#account-name', NEW_ACCOUNT.displayName);
  await page.fill('#account-email', NEW_ACCOUNT.email);
  await page.click('#account-form button[type="submit"]');
  await expect(page.locator('#account-form-success')).toBeVisible({ timeout: 30_000 });
  await page.fill('#accounts-search', 'tienda');
  await page.waitForTimeout(1500);
  await context.close();

  // ---- Look for sensitive values inside every recorded URL ----
  const decoded = urls.map((u) => {
    try { return decodeURIComponent(decodeURIComponent(u)); } catch { return u; }
  });
  const checks = {
    'Contraseña del cliente': CLIENT.password,
    'Contraseña del admin': ADMIN.password,
    'Correo del cliente': CLIENT.email,
    'Correo del admin': ADMIN.email,
    'Correo de la cuenta nueva': NEW_ACCOUNT.email,
    'Nombre del cliente': CLIENT.displayName,
    'Nombre de la cuenta nueva': NEW_ACCOUNT.displayName,
    'Token de sesión (JWT)': /eyJ[\w-]{10,}\.[\w-]{10,}\./,
  };
  const findings = Object.entries(checks).map(([label, needle]) => {
    const hits = decoded.filter((u) => (needle instanceof RegExp ? needle.test(u) : u.includes(needle)));
    const hosts = [...new Set(hits.map((u) => { try { return new URL(u).host; } catch { return '?'; } }))];
    return { label, count: hits.length, hosts };
  });
  const hostsSeen = [...new Set(urls.map((u) => { try { return new URL(u).host; } catch { return '?'; } }))].sort();

  const report = [
    `URLs registradas: ${urls.length}`,
    `Formulario de login usable sin JavaScript: ${loginVisibleWithoutJs ? 'SÍ (riesgo)' : 'no'}`,
    `Aviso al quedar 2 intentos: ${warnedBefore ? 'sí' : 'NO'} · Bloqueo tras 5 fallos (aun con la contraseña correcta): ${lockedAfterFive ? 'sí' : 'NO'}`,
    '',
    '| Dato buscado | URLs que lo contienen | Destinos |',
    '|---|---|---|',
    ...findings.map((f) => `| ${f.label} | ${f.count} | ${f.hosts.join(', ') || '—'} |`),
    '',
    `Destinos contactados: ${hostsSeen.join(', ')}`,
  ].join('\n');
  console.log('\n' + report + '\n');
  await testInfo.attach('urls.md', { body: report, contentType: 'text/markdown' });

  expect(loginVisibleWithoutJs, 'el login no debe poder enviarse sin JavaScript').toBe(false);
  expect(warnedBefore, 'avisa cuando quedan pocos intentos').toBe(true);
  expect(lockedAfterFive, 'bloquea el correo tras 5 intentos fallidos').toBe(true);
  for (const key of ['Contraseña del cliente', 'Contraseña del admin']) {
    expect(findings.find((f) => f.label === key).count, `${key} nunca debe ir en una URL`).toBe(0);
  }
});
