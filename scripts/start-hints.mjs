// Save docs/start-hints.csv (which hint every board opens first for each person) into the live game.
// Touches only players/*.startSlot: boards, animals and logins stay as they are.
//   ADMIN_PASSWORD=<admin password> node scripts/start-hints.mjs [docs/start-hints.csv]
import { readStartSlots } from './csv.mjs';
import { ADMIN_EMAIL } from '../public/game.js';

const SITE = 'https://geo-human-bingo-60f2d.web.app';
const PROJECT = 'projects/geo-human-bingo-60f2d/databases/(default)/documents';
const path = process.argv[2] ?? 'docs/start-hints.csv';
if (!process.env.ADMIN_PASSWORD) throw new Error('set ADMIN_PASSWORD');

const { apiKey } = await fetch(SITE + '/__/firebase/init.json').then(r => r.json());
const login = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD, returnSecureToken: true }),
}).then(r => r.json());
if (!login.idToken) throw new Error('admin login failed: ' + login.error?.message);
const headers = { Authorization: 'Bearer ' + login.idToken, 'content-type': 'application/json' };

const docs = (await fetch(`https://firestore.googleapis.com/v1/${PROJECT}/players?pageSize=300`, { headers }).then(r => r.json())).documents;
const players = docs.map(d => ({ name: d.name, nickname: d.fields.nickname.stringValue, hints: d.fields.hints.arrayValue.values.map(v => v.stringValue) }));
const slots = readStartSlots(path, players.map(p => p.nickname));
if (!slots) throw new Error('ไม่พบ ' + path);

const writes = players.map(p => ({
  update: { name: p.name, fields: { startSlot: { integerValue: String(slots[p.nickname]) } } },
  updateMask: { fieldPaths: ['startSlot'] },
  currentDocument: { exists: true },
}));
const r = await fetch(`https://firestore.googleapis.com/v1/${PROJECT}:commit`, { method: 'POST', headers, body: JSON.stringify({ writes }) });
if (!r.ok) throw new Error('save failed: ' + r.status + ' ' + await r.text());
players.sort((a, b) => a.nickname.localeCompare(b.nickname, 'th'))
  .forEach(p => console.log(`${p.nickname}: ข้อ ${slots[p.nickname] + 1} · ${p.hints[slots[p.nickname]]}`));
console.log(`saved starting hints for ${players.length} players`);
