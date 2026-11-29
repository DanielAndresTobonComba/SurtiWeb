import { signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { auth } from '../../../core/firebase.js';
import { UserRepository } from '../domain/UserRepository.js';
import { toUser } from './userProfiles.js';

const INVALID_CREDENTIAL_CODES = new Set([
  'auth/invalid-credential',
  'auth/user-not-found',
  'auth/wrong-password',
  'auth/invalid-email',
]);

const ERROR_MESSAGES = {
  'auth/user-disabled': 'Esta cuenta está deshabilitada, contacta al administrador',
  'auth/too-many-requests': 'Demasiados intentos, espera un momento e intenta de nuevo',
  'auth/network-request-failed': 'Sin conexión, revisa tu internet',
};

// Adapter: accounts live in Firebase Authentication, profiles in Firestore users/{uid}.
export class FirebaseUserRepository extends UserRepository {
  async findByCredentials(email, password) {
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      if (INVALID_CREDENTIAL_CODES.has(err.code)) return null;
      throw new Error(ERROR_MESSAGES[err.code] || 'Ocurrió un error, intenta de nuevo');
    }
    const user = await toUser(cred.user);
    if (!user) {
      await signOut(auth);
      throw new Error('Tu cuenta no tiene acceso, contacta al administrador');
    }
    return user;
  }

  async sendPasswordReset(email) {
    try {
      // After resetting, Firebase's page offers a button back to this app.
      await sendPasswordResetEmail(auth, email, { url: location.origin }).catch((err) => {
        // The return link needs an authorized domain (127.0.0.1 from Live Server
        // isn't one); without it the email still works, just with no button back.
        if (err.code === 'auth/unauthorized-continue-uri') return sendPasswordResetEmail(auth, email);
        throw err;
      });
    } catch (err) {
      // Same outcome whether or not the account exists, so this form can't be
      // used to find out which emails are clients.
      if (err.code === 'auth/user-not-found') return;
      if (err.code === 'auth/invalid-email') throw new Error('El correo no es válido');
      throw new Error(ERROR_MESSAGES[err.code] || 'Ocurrió un error, intenta de nuevo');
    }
  }
}
