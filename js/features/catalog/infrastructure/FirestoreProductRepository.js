import {
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db } from '../../../core/firebase.js';
import { ProductRepository } from '../domain/ProductRepository.js';
import { Product } from '../domain/Product.js';

const ERROR_MESSAGES = {
  'permission-denied': 'No tienes permiso para gestionar productos',
  unavailable: 'Sin conexión, revisa tu internet',
};

function toFriendlyError(err, fallback) {
  return new Error(ERROR_MESSAGES[err.code] || fallback);
}

function toProducts(snap) {
  return snap.docs
    .map((d) => new Product({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es'));
}

// Adapter: the catalog lives in the Firestore "products" collection. Only
// products marked active: true are offered for sale. Administrators manage the
// catalog from the "Productos" tab (writes are enforced by firestore.rules).
export class FirestoreProductRepository extends ProductRepository {
  async getAll() {
    try {
      return toProducts(await getDocs(query(collection(db, 'products'), where('active', '==', true))));
    } catch (err) {
      throw toFriendlyError(err, 'No se pudo cargar el catálogo de productos');
    }
  }

  watchAll(onChange, onError) {
    return onSnapshot(
      query(collection(db, 'products'), where('active', '==', true)),
      (snap) => onChange(toProducts(snap)),
      (err) => onError(toFriendlyError(err, 'No se pudo cargar el catálogo de productos'))
    );
  }

  async getAllIncludingInactive() {
    try {
      return toProducts(await getDocs(collection(db, 'products')));
    } catch (err) {
      throw toFriendlyError(err, 'No se pudo cargar el catálogo de productos');
    }
  }

  async save(product) {
    const { name, price, unit, stock, active } = product;
    const data = { name, price, unit, stock, active };
    try {
      if (product.id) {
        // Only the edited fields: the stock reserved by pending orders lives on
        // the product too and must survive the edit.
        await updateDoc(doc(db, 'products', product.id), data);
        return product;
      }
      const ref = await addDoc(collection(db, 'products'), data);
      return new Product({ id: ref.id, ...data });
    } catch (err) {
      throw toFriendlyError(err, 'No se pudo guardar el producto');
    }
  }

  async remove(id) {
    try {
      await deleteDoc(doc(db, 'products', id));
    } catch (err) {
      throw toFriendlyError(err, 'No se pudo eliminar el producto');
    }
  }
}
