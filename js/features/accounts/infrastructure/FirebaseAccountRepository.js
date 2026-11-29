import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
  initializeAuth,
  inMemoryPersistence,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
  collection,
  getDocs,
  query,
  where,
  limit,
  doc,
  setDoc,
  deleteDoc,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { auth, db, firebaseConfig } from '../../../core/firebase.js';
import { AccountRepository } from '../domain/AccountRepository.js';
import { Account } from '../domain/Account.js';
import { buildSearchTokens } from '../domain/searchTokens.js';

const MAX_RESULTS = 20;

const ERROR_MESSAGES = {
  'auth/email-already-in-use':
    'Ese correo ya tiene (o tuvo) una cuenta. Si fue eliminada, bórrala también en Firebase → Authentication → Usuarios',
  'auth/invalid-email': 'El correo no es válido',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres',
  'auth/network-request-failed': 'Sin conexión, revisa tu internet',
  'permission-denied': 'No tienes permiso para gestionar cuentas',
};

function toFriendlyError(err) {
  return new Error(ERROR_MESSAGES[err.code] || 'Ocurrió un error, intenta de nuevo');
}

/** 24 random characters from the browser's secure generator. */
function randomPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%*?';
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** Emails the "set your password" link; the account works even if this fails. */
async function sendInvitation(email) {
  try {
    await sendPasswordResetEmail(auth, email, { url: location.origin }).catch((err) => {
      // The link back to the app needs an authorized domain (127.0.0.1 from Live
      // Server isn't one); without it the email still works.
      if (err.code === 'auth/unauthorized-continue-uri') return sendPasswordResetEmail(auth, email);
      throw err;
    });
    return true;
  } catch {
    return false;
  }
}

// Adapter: the login lives in Firebase Auth, the access (profile + role) in
// Firestore users/{uid}. Works on the free Spark plan, which has no Admin SDK
// in the browser, so:
// - create: signs the new user up on a throwaway secondary app, so the
//   administrator's own session is not replaced, then writes the profile.
// - remove: deletes the profile, which revokes all access (see firestore.rules).
//   The Auth login itself can only be deleted from the Firebase console.
export class FirebaseAccountRepository extends AccountRepository {
  async searchByToken(token) {
    try {
      const snap = await getDocs(
        query(collection(db, 'users'), where('searchTokens', 'array-contains', token), limit(MAX_RESULTS))
      );
      return snap.docs.map((d) => {
        const { email, displayName, role } = d.data();
        return new Account({ uid: d.id, email, displayName, role });
      });
    } catch (err) {
      throw toFriendlyError(err);
    }
  }

  async create({ displayName, email, role }) {
    const secondaryApp = initializeApp(firebaseConfig, `account-creator-${Date.now()}`);
    let account;
    try {
      const secondaryAuth = initializeAuth(secondaryApp, { persistence: inMemoryPersistence });
      // Nobody ever sees this password: the user sets their own from the email below.
      const cred = await createUserWithEmailAndPassword(secondaryAuth, email, randomPassword());
      account = new Account({ uid: cred.user.uid, email, displayName, role });
      const searchTokens = buildSearchTokens({ displayName, email });
      await setDoc(doc(db, 'users', account.uid), { email, displayName, role, searchTokens });
    } catch (err) {
      throw toFriendlyError(err);
    } finally {
      await deleteApp(secondaryApp);
    }
    return { account, invitationSent: await sendInvitation(email) };
  }

  async remove(uid) {
    try {
      await deleteDoc(doc(db, 'users', uid));
    } catch (err) {
      throw toFriendlyError(err);
    }
  }
}
