// Test data managed with the Admin SDK: N customer accounts and a catalog.
// - Emulator: the real catalog from data/products.json (only exists locally).
// - Production: copies marked "PRUEBA" (ids PRUEBA-…), so real stock is never touched.
// Everything created is recognizable and teardown() deletes only that.
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const PROD = process.env.TARGET === 'prod';
const EMAIL_PREFIX = 'prueba-concurrencia-';
const EMAIL_DOMAIN = '@surtiweb.test';
// New random password every run: if a run is interrupted, the leftover test
// accounts can't be used by anyone (teardown deletes them on the next run).
const PASSWORD = `Pc-${randomBytes(18).toString('base64url')}`;

const realCatalog = JSON.parse(readFileSync(new URL('../data/products.json', import.meta.url), 'utf8'));

/** The products the test sells: { id, name, price, unit }. */
export const CATALOG = realCatalog.map((p) =>
  PROD ? { id: `PRUEBA-${p.id}`, name: `PRUEBA ${p.name}`, price: p.price, unit: p.unit } : { id: p.id, name: p.name, price: p.price, unit: p.unit }
);

let app;
function admin() {
  if (!app) {
    if (PROD) {
      // Kept outside the project (see scripts/seed-products.js).
      const keyPath = process.env.SURTIWEB_SERVICE_KEY || join(homedir(), '.config/surtiweb/serviceAccountKey.json');
      const key = JSON.parse(readFileSync(keyPath, 'utf8'));
      app = initializeApp({ credential: cert(key) });
    } else {
      // `firebase emulators:exec` sets FIRESTORE_EMULATOR_HOST and
      // FIREBASE_AUTH_EMULATOR_HOST, so the Admin SDK talks to the emulators.
      if (!process.env.FIRESTORE_EMULATOR_HOST) {
        throw new Error('Corre la prueba local con "npm run test:emulador" (inicia los emuladores).');
      }
      app = initializeApp({ projectId: 'surtiweb' });
    }
  }
  return { auth: getAuth(app), db: getFirestore(app) };
}

/** Same tokens the app stores, so the test accounts behave like real ones. */
function searchTokens(displayName, email) {
  const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const words = [...norm(displayName).split(/[^a-z0-9]+/), norm(email), ...norm(email).split(/[^a-z0-9]+/)].filter(Boolean);
  return [...new Set(words.flatMap((w) => Array.from({ length: Math.min(w.length, 20) }, (_, i) => w.slice(0, i + 1))))];
}

async function testUsers() {
  const { users } = await admin().auth.listUsers(1000);
  return users.filter((u) => u.email?.startsWith(EMAIL_PREFIX) && u.email.endsWith(EMAIL_DOMAIN));
}

/** @returns {Promise<{ email: string, password: string, displayName: string, uid: string }[]>} */
export async function setup({ users, stock }) {
  await teardown(); // leftovers from an interrupted run
  const { auth, db } = admin();
  const accounts = [];
  for (let i = 1; i <= users; i++) {
    const email = `${EMAIL_PREFIX}${String(i).padStart(2, '0')}${EMAIL_DOMAIN}`;
    const displayName = `Cliente Prueba ${String(i).padStart(2, '0')}`;
    const user = await auth.createUser({ email, password: PASSWORD, displayName });
    await db.doc(`users/${user.uid}`).set({ email, displayName, role: 'client', searchTokens: searchTokens(displayName, email) });
    accounts.push({ email, password: PASSWORD, displayName, uid: user.uid });
  }
  const batch = db.batch();
  for (const p of CATALOG) batch.set(db.doc(`products/${p.id}`), { name: p.name, price: p.price, unit: p.unit, stock, active: true });
  await batch.commit();
  return accounts;
}

/** What actually ended up in the database. */
export async function readOutcome(uids) {
  const { db } = admin();
  const snaps = await db.getAll(...CATALOG.map((p) => db.doc(`products/${p.id}`)));
  const stockById = Object.fromEntries(snaps.map((s) => [s.id, s.data().stock]));
  // An order's contents are the reservations recorded on each product.
  const itemsByOrder = {};
  const linesByOrder = {};
  for (const s of snaps) {
    for (const [orderId, r] of Object.entries(s.data().reservations || {})) {
      (itemsByOrder[orderId] ??= {})[s.id] = r.quantity;
      (linesByOrder[orderId] ??= []).push({ productId: s.id, ...r });
    }
  }
  const orders = [];
  for (const uid of uids) {
    const snap = await db.collection('orders').where('uid', '==', uid).get();
    snap.docs.forEach((d) => orders.push({ id: d.id, ...d.data(), items: itemsByOrder[d.id] || {}, lines: linesByOrder[d.id] || [] }));
  }
  return { stockById, orders };
}

export async function teardown() {
  const { auth, db } = admin();
  const users = await testUsers();
  for (const u of users) {
    const orders = await db.collection('orders').where('uid', '==', u.uid).get();
    await Promise.all(orders.docs.map((d) => d.ref.delete()));
    await db.doc(`users/${u.uid}`).delete();
  }
  if (users.length) await auth.deleteUsers(users.map((u) => u.uid));
  await Promise.all(CATALOG.map((p) => db.doc(`products/${p.id}`).delete()));
}
