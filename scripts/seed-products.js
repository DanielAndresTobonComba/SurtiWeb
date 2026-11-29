// One-off: uploads data/products.json to the Firestore "products" collection.
// Uses the product code as the document id, so running it again updates
// existing products instead of duplicating them.
//
// Needs the service account key (Firebase console → Project settings → Service
// accounts → Generate new private key), kept outside the project so it can never
// be committed or published: ~/.config/surtiweb/serviceAccountKey.json, or the
// path in SURTIWEB_SERVICE_KEY.

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

const keyPath = process.env.SURTIWEB_SERVICE_KEY || join(homedir(), '.config/surtiweb/serviceAccountKey.json');
initializeApp({ credential: cert(JSON.parse(readFileSync(keyPath, 'utf8'))) });
const db = getFirestore();

// Overwriting a product would also erase the units reserved by pending orders.
const reserved = (await db.collection('products').get()).docs.filter((d) => Object.keys(d.data().reservations || {}).length);
if (reserved.length) {
  console.error(`Hay pedidos pendientes con reservas en ${reserved.length} producto(s). Confírmalos o cancélalos en la pestaña Pedidos antes de correr el seed.`);
  process.exit(1);
}

const products = readJson('../data/products.json');
const batch = db.batch();
for (const { id, ...data } of products) {
  batch.set(db.collection('products').doc(id), data);
}
await batch.commit();
console.log(`${products.length} productos cargados en Firestore`);
