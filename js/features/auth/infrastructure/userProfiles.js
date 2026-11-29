import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { db } from '../../../core/firebase.js';
import { User } from '../domain/User.js';

// Profile data lives in Firestore at users/{uid}; passwords stay in Firebase Auth.
// Only an administrator creates profiles, so an Auth account without one has no access.

/**
 * @param {import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js').User} firebaseUser
 * @returns {Promise<User|null>} null when the account has no profile
 */
export async function toUser(firebaseUser) {
  const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
  if (!snap.exists()) return null;
  // The profile's email, as typed by the admin: orders must match it exactly.
  const { email, displayName, role } = snap.data();
  return new User(firebaseUser.uid, email, displayName, role);
}
