// Pure game logic, shared by the browser pages and scripts/seed.mjs.

export const ADMIN_EMAIL = 'admin@geo-bingo.app';
// Firebase emails must be ASCII, so the Thai nickname is hex-encoded.
export const emailOf = nick =>
  [...new TextEncoder().encode(nick.trim().normalize('NFC'))].map(b => b.toString(16).padStart(2, '0')).join('') + '@geo-bingo.app';
// Reverse of emailOf: the player's nickname, read back from their login email.
export const nickOf = email =>
  new TextDecoder().decode(new Uint8Array((email.split('@')[0].match(/../g) ?? []).map(h => parseInt(h, 16))));
// Firebase needs passwords of 6+ chars; players only type the 4-digit PIN.
export const passOf = pin => `geo-${pin.trim()}`;

export const shuffle = (a, rand = Math.random) => {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const pick = (a, rand) => a[Math.floor(rand() * a.length)];

// Cell k of every board holds "the player d_k seats after me" around a randomly ordered circle,
// so in any one cell position nobody appears on two boards, nobody gets themself,
// and every player appears in exactly 9 boards. Cell 1 (top middle) is the end-of-camp guess.
export function makeTargets(n, rand = Math.random) {
  if (n < 10) throw new Error('ต้องมีผู้เล่นอย่างน้อย 10 คน');
  const offs = shuffle([...Array(n - 1)].map((_, k) => k + 1), rand).slice(0, 9);
  const circle = shuffle([...Array(n).keys()], rand), seat = [];
  circle.forEach((p, s) => (seat[p] = s));
  return [...Array(n)].map((_, i) => offs.map(d => circle[(seat[i] + d) % n]));
}

// "ว(สีทอง)" in a hint = that text in gold. Returns [[text, isGold], ...]; spaces around a gold part are markup only.
export const hintParts = text =>
  text.split(/\s*["“]([^"”]+?)\(สีทอง\)["”]\s*/).map((t, i) => [t, i % 2 === 1]).filter(([t]) => t);

const count = c => Object.keys(c.revealed).length;

// Reveal up to n hints, always in a cell with the fewest revealed (ties random), so cells fill evenly.
// cells: [{emoji, revealed: {"0": text}}], hintOf(cellIndex, slot) -> text. Returns new cells + how many opened.
export function unlock(cells, hintOf, n, rand = Math.random) {
  const out = cells.map(c => ({ ...c, revealed: { ...c.revealed } }));
  let done = 0;
  for (; done < n; done++) {
    const open = out.map((c, i) => [c, i]).filter(([c]) => count(c) < 3);
    if (!open.length) break;
    const min = Math.min(...open.map(([c]) => count(c)));
    const [c, i] = pick(open.filter(([c]) => count(c) === min), rand);
    const slot = pick([0, 1, 2].filter(s => !(s in c.revealed)), rand);
    c.revealed[slot] = hintOf(i, slot);
  }
  return { cells: out, done };
}

// Reveal up to n hints picked uniformly from all still-closed (cell, slot) pairs, no balancing.
export function randomReveal(cells, hintOf, n, rand = Math.random) {
  const out = cells.map(c => ({ ...c, revealed: { ...c.revealed } }));
  const closed = out.flatMap((c, i) => [0, 1, 2].filter(s => !(s in c.revealed)).map(s => [i, s]));
  const chosen = shuffle(closed, rand).slice(0, n);
  for (const [i, s] of chosen) out[i].revealed[s] = hintOf(i, s);
  return { cells: out, done: chosen.length };
}

// Starting hints: cell i opens slot slotOf(i). Every board shows the same hint of a given person,
// so trading hints at the start reveals nothing new.
export function openSlots(cells, hintOf, slotOf) {
  let done = 0;
  const out = cells.map((c, i) => {
    const s = slotOf(i);
    if (s in c.revealed) return c;
    done++;
    return { ...c, revealed: { ...c.revealed, [s]: hintOf(i, s) } };
  });
  return { cells: out, done };
}

// Slots open in `after` but not in `before`, as cellIndex*3+slot (Firestore can't store nested arrays).
export const openedSlots = (before, after) =>
  after.flatMap((c, i) => Object.keys(c.revealed).filter(s => !(s in before[i].revealed)).map(s => i * 3 + +s));

// Undo: close exactly the slots a command opened, leaving every other hint as it is.
export function relock(cells, slots) {
  const out = cells.map(c => ({ ...c, revealed: { ...c.revealed } }));
  for (const k of slots) delete out[Math.floor(k / 3)].revealed[k % 3];
  return out;
}

export const progress = cells => cells.reduce((s, c) => s + count(c), 0);
