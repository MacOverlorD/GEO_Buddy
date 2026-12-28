// Run: node test.mjs
import assert from 'node:assert/strict';
import { makeTargets, unlock, randomReveal, openSlots, openedSlots, relock, progress, emailOf, nickOf, hintParts } from './public/game.js';

for (const n of [10, 36, 37, 38]) {
  const t = makeTargets(n);
  const seen = Array(n).fill(0);
  t.forEach((board, i) => {
    assert.equal(board.length, 9);
    assert.equal(new Set(board).size, 9, 'no duplicates in a board');
    assert.ok(!board.includes(i), 'nobody gets themself');
    board.forEach(p => seen[p]++);
  });
  assert.ok(seen.every(c => c === 9), `n=${n}: everyone appears exactly 9 times`);
  for (let k = 0; k < 9; k++) assert.equal(new Set(t.map(b => b[k])).size, n, `n=${n}: cell ${k} never repeats across boards`);
}

assert.deepEqual(hintParts('กก "ข(สีทอง)" คค "ง(สีทอง)" จ'),
  [['กก', false], ['ข', true], ['คค', false], ['ง', true], ['จ', false]]);
assert.deepEqual(hintParts('“ทอง(สีทอง)”'), [['ทอง', true]]);
assert.deepEqual(hintParts('ไม่ได้ "อ้าง" อะไร (ไม่ทอง)'), [['ไม่ได้ "อ้าง" อะไร (ไม่ทอง)', false]], 'plain quotes stay as they are');

let cells = Array.from({ length: 9 }, (_, i) => ({ emoji: String(i), revealed: {} }));
const hint = (i, s) => `h${i}-${s}`;
for (let k = 1; k <= 27; k++) {
  ({ cells } = unlock(cells, hint, 1));
  const counts = cells.map(c => Object.keys(c.revealed).length);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, 'balanced');
  assert.equal(progress(cells), k);
}
cells.forEach((c, i) => [0, 1, 2].forEach(s => assert.equal(c.revealed[s], `h${i}-${s}`, 'hint stays in its slot')));
assert.equal(unlock(cells, hint, 5).done, 0, 'full board opens nothing');

// randomReveal: opens only closed slots, never touches already-open ones, stops at 27
let rc = Array.from({ length: 9 }, (_, i) => ({ emoji: String(i), revealed: i === 0 ? { 0: 'kept', 1: 'kept', 2: 'kept' } : {} }));
for (const step of [5, 10, 30]) {
  const before = progress(rc);
  const r = randomReveal(rc, hint, step);
  assert.equal(r.done, Math.min(step, 27 - before));
  assert.equal(progress(r.cells), before + r.done);
  rc.forEach((c, i) => Object.entries(c.revealed).forEach(([s, v]) => assert.equal(r.cells[i].revealed[s], v, 'open hints untouched')));
  rc = r.cells;
}
assert.deepEqual(rc[0].revealed, { 0: 'kept', 1: 'kept', 2: 'kept' });

// undo: relock(openedSlots) restores exactly the state before a command, even after earlier commands
{
  let cells = Array.from({ length: 9 }, (_, i) => ({ emoji: String(i), revealed: {} }));
  ({ cells } = unlock(cells, hint, 7));
  const before = cells;
  const { cells: after } = randomReveal(before, hint, 6);
  const slots = openedSlots(before, after);
  assert.equal(slots.length, 6);
  assert.ok(slots.every(k => Number.isInteger(k) && k >= 0 && k < 27));
  assert.deepEqual(relock(after, slots), before);
  assert.equal(progress(relock(after, slots)), 7);
}

for (const n of ['มะลิ', 'ส้มโอ', 'ปุ๊กกี้', 'น้ำผึ้ง']) assert.equal(nickOf(emailOf(n)), n, 'nickname round-trips through email');
assert.match(emailOf(' ส้มโอหวาน '), /^[0-9a-f]+@geo-bingo\.app$/);
assert.ok(emailOf('ส้มโอหวาน').split('@')[0].length <= 64, 'email local part fits');
console.log('all tests passed');

// starting hints: every board opens the same chosen hint of a given person, and never touches open ones
{
  const n = 37, t = makeTargets(n), start = [...Array(n)].map((_, p) => p % 3);
  const hintOf = p => (i, s) => `p${t[p][i]}-${s}`;
  const boards = t.map((_, p) => openSlots(Array.from({ length: 9 }, () => ({ revealed: {} })), hintOf(p), i => start[t[p][i]]).cells);
  boards.forEach((cells, p) => cells.forEach((c, i) => assert.deepEqual(c.revealed, { [start[t[p][i]]]: `p${t[p][i]}-${start[t[p][i]]}` })));
  const again = openSlots(boards[0], hintOf(0), i => start[t[0][i]]);
  assert.equal(again.done, 0, 'second press opens nothing');
}
console.log('starting-hint tests passed');
