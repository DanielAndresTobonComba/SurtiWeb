// Single Firebase app instance shared by every infrastructure adapter.
// The apiKey is public by design; access control lives in firestore.rules.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app-check.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyCpMMlUJZzqW112FUE0hiP4RZwzOtjcnXU',
  authDomain: 'surtiweb.firebaseapp.com',
  projectId: 'surtiweb',
  storageBucket: 'surtiweb.firebasestorage.app',
  messagingSenderId: '962089945482',
  appId: '1:962089945482:web:4ed4edb47dbfb3bcbfe073',
};

// reCAPTCHA (Fraud Defense, formerly reCAPTCHA Enterprise) site key; public by
// design, like the apiKey.
const APP_CHECK_SITE_KEY = '6LdJhi8uAAAAAIm8UOwYu69G23GfcU-d7DCisjKH';
const PRODUCTION_HOSTS = ['surtiweb.web.app', 'surtiweb.firebaseapp.com'];

const app = initializeApp(firebaseConfig);
// App Check proves requests come from this site. It's only turned on for the
// published site: local runs (Live Server, emulator tests) don't need it, and it
// is in monitoring mode in the Firebase console, so it never blocks anyone.
if (PRODUCTION_HOSTS.includes(location.hostname)) {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true });
}
export const auth = getAuth(app);
// Emails sent by Firebase Auth (e.g. password reset) go out in Spanish.
auth.languageCode = 'es';
export const db = getFirestore(app);
