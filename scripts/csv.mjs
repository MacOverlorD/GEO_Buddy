// CSV helpers shared by the scripts.
import { readFileSync, existsSync } from 'node:fs';

export function parseCSV(s) {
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
export const readCSV = path => parseCSV(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));

// start-hints.csv: nickname, which hint (1-3) every board opens first for that person. Returns {nickname: 0..2}.
export function readStartSlots(path, nicknames) {
  if (!existsSync(path)) return null;
  const out = {};
  for (const r of readCSV(path).slice(1).filter(r => r[0]?.trim())) {
    const nick = r[0].trim().normalize('NFC'), n = +r[1];
    if (!nicknames.includes(nick)) throw new Error(`start-hints.csv: ไม่มีผู้เล่นชื่อ "${nick}"`);
    if (![1, 2, 3].includes(n)) throw new Error(`start-hints.csv: ข้อของ "${nick}" ต้องเป็น 1, 2 หรือ 3 (ได้ "${r[1]}")`);
    out[nick] = n - 1;
  }
  const missing = nicknames.filter(n => !(n in out));
  if (missing.length) throw new Error(`start-hints.csv: ขาด ${missing.join(', ')}`);
  return out;
}
