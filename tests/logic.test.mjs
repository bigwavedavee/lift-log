import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { LIBRARY } from '../library.js';
const it = (id, ss = null, sets = [L.newSet()]) => ({ id, ex: id, name: id, ss, note: '', sets });
const ids = a => a.map(x => x.id).join('');

test('library ids are unique', () => assert.equal(new Set(LIBRARY.map(e => e.id)).size, LIBRARY.length));
test('set labels', () => assert.deepEqual(L.setLabels(['w', 'n', 'n', 'd', 'f', 'n'].map(L.newSet)), ['W', '1', '2', 'D', 'F', '5']));
test('last sets use the newest session, and line up by warm-up / working', () => {
  const s = (start, sets) => ({ start, items: [{ ex: 'a', sets }] });
  const p = L.lastSets([s(5, [{ t: 'w', w: 45, r: 10 }, { t: 'n', w: 135, r: 8 }]), s(2, [{ t: 'n', w: 1, r: 1 }])], 'a');
  assert.equal(p.start, 5);
  assert.deepEqual(L.matchLast(p.sets, [L.newSet('n'), L.newSet('n')]).map(x => x?.w), [135, undefined]);
  assert.deepEqual(L.matchLast(p.sets, [L.newSet('w'), L.newSet('f')]).map(x => x?.w), [45, 135]);
  assert.equal(L.lastSets([], 'a'), null);
});
test('supersets pull together, dissolve, and move as a block', () => {
  let a = L.setSuperset([it('a'), it('b'), it('c'), it('d')], 'a', ['c']);
  assert.equal(ids(a), 'acbd'); assert.equal(a[0].ss, a[1].ss);
  assert.equal(ids(L.moveItem(a, 'c', 1)), 'bacd');
  assert.equal(ids(L.moveItem(a, 'a', 1)), 'cabd');
  assert.equal(ids(L.moveItem(a, 'b', -1)), 'bacd');
  assert.equal(ids(L.moveItem(a, 'a', -1)), 'acbd');
  a = L.setSuperset(a, 'a', []); assert.ok(a.every(x => !x.ss));
  assert.equal(L.tidySupersets([it('a', 'x'), it('b')])[0].ss, null);
});
test('superset rotation', () => {
  const a = [it('a', 'x', [{ done: true }, { done: false }]), it('b', 'x', [{ done: false }]), it('c')];
  assert.equal(L.nextInSuperset(a, 'a').id, 'b');
  a[1].sets[0].done = true;
  assert.equal(L.nextInSuperset(a, 'b').id, 'a');
  assert.equal(L.nextInSuperset(a, 'c'), null);
});
test('start, change and finish a session', () => {
  const day = { id: 'd', name: 'Push', color: 'red', items: [it('a', null, [{ t: 'n', w: 100, r: 5 }, L.newSet()]), it('b')] };
  const s = L.startSession(day, 1);
  assert.equal(L.planChanged(day, s), false);
  Object.assign(s.items[0].sets[0], { w: 105, r: 5, done: true });
  assert.equal(L.planChanged(day, s), false);
  const f = L.finished(s, 9);
  assert.deepEqual(f.items.map(i => i.sets), [[{ t: 'n', w: 105, r: 5 }]]);
  s.items[1].sets.push({ t: 'd', w: null, r: null, done: false });
  assert.equal(L.planChanged(day, s), true);
  const p = L.planFrom(s.items);
  assert.equal(p[0].id, 'a'); assert.equal(p[0].sets[0].w, 100); assert.equal(p[1].sets.length, 2);
});
test('unit round trips give back every quarter step', () => {
  for (let w = 0; w <= 1000; w += 0.25) {
    assert.equal(L.fmt(L.convert(L.convert(w, 'kg'), 'lb')), String(w));
    assert.equal(L.fmt(L.convert(L.convert(w, 'lb'), 'kg')), String(w));
  }
});
test('one exercise in kg while the app is in lb', () => {
  const main = { unit: 'lb', exUnits: { kb: 'kg' } };
  assert.equal(L.unitFor(main, 'kb'), 'kg'); assert.equal(L.unitFor(main, 'bench'), 'lb'); assert.equal(L.unitFor({ unit: 'lb' }, 'constructor'), 'lb');
  for (let k = 0; k <= 200; k += 0.25) assert.equal(L.fmt(L.between(L.between(k, 'kg', 'lb'), 'lb', 'kg')), String(k));
  const items = [{ ex: 'kb', sets: [{ w: 24, r: 10, pw: 20 }, { w: null, r: 5 }] }, { ex: 'bench', sets: [{ w: 135, r: 5 }] }];
  L.relabel(items, 'kb', 'lb', 'kg', 'lb');
  assert.equal(L.fmt(L.between(items[0].sets[0].w, 'lb', 'kg')), '24'); assert.equal(L.fmt(L.between(items[0].sets[0].pw, 'lb', 'kg')), '20');
  assert.equal(items[0].sets[1].w, null); assert.equal(items[1].sets[0].w, 135);
  const b = L.readBackup({ app: 'lift-log', days: [], sessions: [], exUnits: { kb: 'kg', x: 'stone' } });
  assert.deepEqual(b.main.exUnits, { kb: 'kg' });
  assert.deepEqual(L.readBackup({ app: 'lift-log', days: [], sessions: [] }).main.exUnits, {});
});
test('adding a file keeps what is there and is safe to repeat', () => {
  const day = (id, w) => ({ id, name: id, color: 'red', week: [], items: [{ id: 'i' + id, ex: 'kb', name: 'KB', ss: null, note: '', sets: [{ t: 'n', w, r: 5 }] }] });
  const main = { unit: 'kg', days: [day('mine', 20)], custom: [], exUnits: {}, lastBackup: 7 }, sessions = [{ ...day('s', 20), start: 1, end: 2 }];
  const file = L.readBackup({ app: 'lift-log', unit: 'lb', exUnits: { kb: 'lb' }, custom: [{ id: 'kb', name: 'KB', muscle: 'Legs' }], days: [day('mine', 1), day('new', 100)], sessions: [] });
  const a = L.addBackup(main, sessions, file);
  assert.deepEqual(a.main.days.map(d => d.id), ['mine', 'new']); assert.equal(a.main.days[0].items[0].sets[0].w, 20);
  assert.equal(L.fmt(a.main.days[1].items[0].sets[0].w), '45.36'); assert.equal(a.main.exUnits.kb, 'lb');
  assert.equal(a.sessions.length, 1); assert.equal(a.main.lastBackup, 7); assert.equal(main.days.length, 1);
  const b = L.addBackup(a.main, a.sessions, file); assert.equal(b.days + b.added, 0); assert.deepEqual(b.main, a.main);
});
test('rest times', () => {
  const n = L.restFromNote;
  assert.deepEqual(['8 to 10 reps, rest 15 sec. Swap: x.', 'Rest: 2 min', 'rest 60-90 seconds', 'rest 1 to 2 minutes', 'Rest 45s'].map(n), [15, 120, 60, 60, 45]);
  assert.deepEqual(['', undefined, 'rest day', 'Forest 20 sec', 'rest your 2 minds', 'plank, 30-40 seconds'].map(n), [null, null, null, null, null, null]);
  const items = [{ ...it('a', 'x') }, { ...it('b', 'x') }, { ...it('c'), rest: 0 }, { ...it('d'), note: 'rest 45 sec', rest: 30 }, { ...it('e', 'y'), note: 'rest 15 sec' }, it('f', 'y')];
  assert.deepEqual(items.map(i => L.restFor(items, i.id, 90)), [0, 90, 0, 30, 15, 90]);
  const s = L.startSession({ items }, 1); assert.equal(s.items[3].rest, 30); assert.equal(L.planFrom(s.items)[2].rest, 0);
  const b = L.readBackup({ app: 'lift-log', days: [{ items: [{ rest: 45.4 }, { rest: 'x' }] }], sessions: [] });
  assert.deepEqual(b.main.days[0].items.map(i => i.rest), [45, null]); assert.equal(b.main.rest, 90); assert.equal(b.main.sound, true);
});
test('number parsing', () => {
  assert.equal(L.parseNum('102,5'), 102.5); assert.equal(L.parseNum('135.'), 135); assert.equal(L.parseNum(''), null);
  assert.equal(L.parseNum('.5'), 0.5); assert.equal(L.parseNum('8.5', true), 8); assert.equal(L.parseNum('abc'), null);
});
test('backups: rejects junk, cleans bad values', () => {
  assert.throws(() => L.readBackup({})); assert.throws(() => L.readBackup(null));
  const b = L.readBackup({ app: 'lift-log', days: [{ name: 'P', color: 'zzz', week: [1, 9], items: [{ ex: 'a', sets: [{ t: 'constructor', w: 'x', r: 5 }] }] }], sessions: [{ start: 5 }, {}] });
  assert.equal(b.main.days[0].color, 'steel'); assert.deepEqual(b.main.days[0].week, [1]);
  assert.deepEqual(b.main.days[0].items[0].sets[0], { t: 'n', w: null, r: 5 }); assert.equal(b.sessions.length, 1);
});
