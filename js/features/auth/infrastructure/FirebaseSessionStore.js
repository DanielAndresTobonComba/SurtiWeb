import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { auth } from '../../../core/firebase.js';
import { SessionStore } from '../domain/SessionStore.js';
import { toUser } from './userProfiles.js';

// Adapter: Firebase Auth already persists the session in the browser, so save()
// is a no-op and load() just waits for Firebase to restore it.
export class FirebaseSessionStore extends SessionStore {
  save(_user) {}

  load() {
    return new Promise((resolve, reject) => {
      const unsubscribe = onAuthStateChanged(
        auth,
        async (firebaseUser) => {
          unsubscribe();
          const user = firebaseUser ? await toUser(firebaseUser).catch(() => null) : null;
          if (firebaseUser && !user) await signOut(auth);
          resolve(user);
        },
        reject
      );
    });
  }

  clear() {
    return signOut(auth);
  }
}
