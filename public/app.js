// Firebase setup shared by all pages. Config comes from Firebase Hosting's reserved URL, so no keys live in the repo.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, onAuthStateChanged, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

navigator.serviceWorker?.register('/sw.js');

// 👁️ show/hide password
document.addEventListener('click', e => {
  const eye = e.target.closest('.eye');
  if (!eye) return;
  const input = eye.previousElementSibling, show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  eye.setAttribute('aria-pressed', show);
  eye.setAttribute('aria-label', show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน');
});

// The admin page uses its own named app: Firebase keys the saved login by app name,
// so an admin session and a player session can be open side by side in one browser.
const app = initializeApp(await fetch('/__/firebase/init.json').then(r => r.json()),
  location.pathname.startsWith('/admin') ? 'admin' : '[DEFAULT]');
export const auth = getAuth(app);
// Persistent cache = boards stay readable offline, and admin writes queue until back online.
export const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') { // `firebase emulators:start` for local testing
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

export const currentUser = () => new Promise(res => { const stop = onAuthStateChanged(auth, u => { stop(); res(u); }); });
export const $ = id => document.getElementById(id);
