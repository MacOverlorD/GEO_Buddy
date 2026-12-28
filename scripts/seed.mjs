// Build the game from the Google Form CSV. WIPES all players/boards/accounts and recreates them,
// then writes the answer sheet map.csv next to the CSV.
//   Dry run (no Firebase):  node scripts/seed.mjs "<file.csv>" --dry
//   Login sheet:            node scripts/seed.mjs "<file.csv>" --logins   (writes logins.csv next to the CSV)
//   Real:  set GOOGLE_APPLICATION_CREDENTIALS=<service-account.json> and ADMIN_PASSWORD=<6+ chars>, then
//          node scripts/seed.mjs "<file.csv>"
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { makeTargets, shuffle, emailOf, passOf, ADMIN_EMAIL } from '../public/game.js';

// Excel turned some student IDs into 1.25E+12; the real IDs go here.
// Left out: 🐷 🐱 🐼 🐧 🐔, because some hints mention those animals.
const ANIMALS = '🐶 🐭 🐹 🐰 🦊 🐻 🐨 🐯 🦁 🐮 🐸 🐵 🐦 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐢 🐍 🦎 🐙 🦑 🦐 🦀 🐡 🐠 🐬 🐳 🦈 🐊 🦒 🦓 🦘 🦔 🦥 🦦 🦩 🦚 🦜 🐘 🦛'.split(' ');

function parseCSV(s) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') f += c; else if (s[i + 1] === '"') { f += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

const [csvPath, flag] = process.argv.slice(2);
if (!csvPath) throw new Error('usage: node scripts/seed.mjs <file.csv> [--dry]');
// student-ID fixes (personal data, gitignored): {"nickname": "full student ID"} next to the CSV
const fixPath = join(dirname(csvPath), 'id-fix.json');
const ID_FIX = existsSync(fixPath) ? JSON.parse(readFileSync(fixPath, 'utf8')) : {};
const players = parseCSV(readFileSync(csvPath, 'utf8').replace(/^﻿/, '')).slice(1)
  .filter(r => r[3]?.trim())
  .map(r => {
    const nickname = r[3].trim().normalize('NFC');
    const pin = (ID_FIX[nickname] ?? r[4].trim()).slice(-4);
    if (!/^\d{4}$/.test(pin)) throw new Error(`รหัสของ "${nickname}" ใช้ไม่ได้: ${r[4]} (เพิ่มใน docs/id-fix.json)`);
    return { nickname, pin, hints: [r[6], r[7], r[8]].map(h => h.trim()) };
  });

const dup = players.map(p => p.nickname).filter((n, i, a) => a.indexOf(n) !== i);
if (dup.length) throw new Error(`ชื่อเล่นซ้ำ: ${dup.join(', ')}`);
if (players.length > ANIMALS.length) throw new Error('สัตว์ไม่พอ เพิ่มใน ANIMALS');

const animals = shuffle(ANIMALS);
players.forEach((p, i) => (p.emoji = animals[i]));
const targets = makeTargets(players.length);
// refuse to seed a layout where one cell position repeats a person across boards
for (let k = 0; k < 9; k++) if (new Set(targets.map(t => t[k])).size !== players.length) throw new Error(`cell ${k} repeats`);

console.log(`${players.length} players`);
if (flag === '--logins') {
  // BOM so Excel reads Thai; ="0096" so Excel keeps the leading zeros
  const rows = players.map(p => `${p.nickname},="${p.pin}"`).sort((a, b) => a.localeCompare(b, 'th'));
  const out = join(dirname(csvPath), 'logins.csv');
  writeFileSync(out, '﻿Username,Password\n' + rows.join('\n') + '\n');
  console.log('wrote ' + out);
  process.exit(0);
}
if (flag === '--dry') {
  players.forEach((p, i) => console.log(p.emoji, p.nickname, '→', targets[i].map(t => players[t].emoji).join('')));
  process.exit(0);
}

const adminPassword = process.env.ADMIN_PASSWORD;
if (!adminPassword || adminPassword.length < 6) throw new Error('set ADMIN_PASSWORD (6+ chars)');

const { initializeApp, applicationDefault } = await import('firebase-admin/app');
const { getAuth } = await import('firebase-admin/auth');
const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
initializeApp({ credential: applicationDefault() });
const auth = getAuth(), db = getFirestore();

console.log('wiping old data...');
for (let page; (page = await auth.listUsers(1000)).users.length;) await auth.deleteUsers(page.users.map(u => u.uid));
for (const c of ['players', 'boards', 'history']) await db.recursiveDelete(db.collection(c));

console.log('creating accounts...');
for (const p of players) p.uid = (await auth.createUser({ email: emailOf(p.nickname), password: passOf(p.pin) })).uid;
const admin = await auth.createUser({ email: ADMIN_EMAIL, password: adminPassword });
await auth.setCustomUserClaims(admin.uid, { admin: true });

const batch = db.batch();
players.forEach((p, i) => {
  // targets live only in the admin-only players doc, so boards never reveal who is who
  batch.set(db.doc(`players/${p.uid}`), { nickname: p.nickname, emoji: p.emoji, hints: p.hints, targets: targets[i].map(t => players[t].uid) });
  batch.set(db.doc(`boards/${p.uid}`), {
    me: p.emoji,
    cells: targets[i].map(t => ({ emoji: players[t].emoji, revealed: {} })),
    updatedAt: FieldValue.serverTimestamp(),
  });
});
batch.set(db.doc('meta/public'), { nicknames: players.map(p => p.nickname).sort((a, b) => a.localeCompare(b, 'th')) });
await batch.commit();

// answer sheet (gitignored): every board's 9 cells by name; กลางบน is the end-of-camp guess
const POS = ['ซ้ายบน', 'กลางบน (เดาตอนจบ)', 'ขวาบน', 'ซ้ายกลาง', 'ตรงกลาง', 'ขวากลาง', 'ซ้ายล่าง', 'กลางล่าง', 'ขวาล่าง'];
const who = t => `${players[t].nickname} ${players[t].emoji}`;
const map = players.map((p, i) => [`${p.nickname} ${p.emoji}`, ...targets[i].map(who)].join(','))
  .sort((a, b) => a.localeCompare(b, 'th'));
const mapPath = join(dirname(csvPath), 'map.csv');
writeFileSync(mapPath, '\uFEFF' + ['ผู้เล่น', ...POS].join(',') + '\n' + map.join('\n') + '\n');
console.log('wrote ' + mapPath);
console.log('done');
