// Pure functions only (no DOM, no storage). Tested by tests/logic.test.mjs.
export const TYPES = {
  n: { label: 'Working set', short: '' },
  w: { label: 'Warm-up', short: 'W' },
  d: { label: 'Drop set', short: 'D' },
  f: { label: 'To failure', short: 'F' },
};
export const COLORS = ['red', 'blue', 'yellow', 'green', 'steel', 'iron'];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const newSet = (t = 'n') => ({ t, w: null, r: null });

export function setLabels(sets) {
  let n = 0;
  return sets.map(s => { if (s.t !== 'w') n++; return TYPES[s.t].short || String(n); });
}

/* ---------- last time's numbers ---------- */
// The most recent finished session with this exercise. An exercise can appear twice
// in one session, so `nth` picks the matching appearance.
export function lastSets(sessions, ex, nth = 0) {
  let best = null;
  for (const s of sessions) if ((!best || s.start > best.start) && s.items.some(i => i.ex === ex && i.sets.length)) best = s;
  if (!best) return null;
  const hits = best.items.filter(i => i.ex === ex && i.sets.length);
  return { sets: hits[Math.min(nth, hits.length - 1)].sets, start: best.start };
}
// Warm-ups line up with warm-ups, and all other sets line up in order.
export function matchLast(prev, sets) {
  const warm = (prev || []).filter(s => s.t === 'w'), work = (prev || []).filter(s => s.t !== 'w');
  let a = 0, b = 0;
  return sets.map(s => (s.t === 'w' ? warm[a++] : work[b++]) || null);
}

/* ---------- supersets ---------- */
export function tidySupersets(items) {
  const count = {};
  for (const i of items) if (i.ss) count[i.ss] = (count[i.ss] || 0) + 1;
  const out = [], seen = new Set();
  for (const i of items) {
    if (i.ss && count[i.ss] < 2) i.ss = null;
    if (!i.ss) out.push(i);
    else if (!seen.has(i.ss)) { seen.add(i.ss); out.push(...items.filter(x => x.ss === i.ss)); }
  }
  return out;
}
export function setSuperset(items, anchorId, otherIds) {
  const anchor = items.find(i => i.id === anchorId), old = anchor.ss;
  if (old) for (const i of items) if (i.ss === old) i.ss = null;
  if (otherIds.length) {
    const ss = uid();
    for (const i of items) if (i.id === anchorId || otherIds.includes(i.id)) i.ss = ss;
  }
  return tidySupersets(items);
}
export function supersetLetters(items) {
  const m = {}; let n = 0;
  for (const i of items) if (i.ss && !m[i.ss]) m[i.ss] = String.fromCharCode(65 + (n++ % 26));
  return m;
}
// Moves within a superset first; at its edge the whole superset moves as one.
export function moveItem(items, id, dir) {
  const i = items.findIndex(x => x.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= items.length) return items;
  const out = [...items];
  if (items[i].ss && items[i].ss === items[j].ss) { [out[i], out[j]] = [out[j], out[i]]; return out; }
  const blocks = [];
  for (const x of items) {
    const last = blocks[blocks.length - 1];
    if (x.ss && last && last[0].ss === x.ss) last.push(x); else blocks.push([x]);
  }
  const b = blocks.findIndex(k => k.some(x => x.id === id)), c = b + dir;
  if (c < 0 || c >= blocks.length) return items;
  [blocks[b], blocks[c]] = [blocks[c], blocks[b]];
  return blocks.flat();
}
export function nextInSuperset(items, id) {
  const cur = items.find(i => i.id === id);
  if (!cur?.ss) return null;
  const g = items.filter(i => i.ss === cur.ss), at = g.indexOf(cur);
  for (let k = 1; k < g.length; k++) {
    const x = g[(at + k) % g.length];
    if (x.sets.some(s => !s.done)) return x;
  }
  return null;
}

/* ---------- rest timer ---------- */
export function restFromNote(note) {
  const m = /\brest:?\s+(\d+)(?:\s*(?:-|to)\s*\d+)?\s*(s|secs?|seconds?|m|mins?|minutes?)\b/i.exec(note || '');
  return m ? Math.min(+m[1] * (m[2][0].toLowerCase() === 'm' ? 60 : 1), 3600) : null;
}
// Seconds to rest after a set: the exercise's own setting, then a rest time in its note, then the default.
// With only the default to go on, a superset rests after its last exercise, not between them.
export function restFor(items, id, fallback) {
  const it = items.find(i => i.id === id), own = it.rest ?? restFromNote(it.note);
  if (own != null) return own;
  if (it.ss && items.filter(i => i.ss === it.ss).at(-1) !== it) return 0;
  return fallback;
}

/* ---------- workouts <-> sessions ---------- */
export function startSession(day, now) {
  return {
    id: uid(), dayId: day?.id || null, name: day?.name || 'Workout', color: day?.color || 'steel', start: now, end: null,
    items: (day?.items || []).map(i => ({
      id: uid(), src: i.id, ex: i.ex, name: i.name, ss: i.ss, note: i.note, rest: i.rest ?? null,
      sets: i.sets.map(s => ({ t: s.t, w: null, r: null, pw: s.w, pr: s.r, done: false })),
    })),
  };
}
const shape = items => {
  const L = supersetLetters(items);
  return JSON.stringify(items.map(i => [i.ex, i.ss ? L[i.ss] : '', i.sets.map(s => s.t).join('')]));
};
export const planChanged = (day, session) => shape(day.items) !== shape(session.items);
export const planFrom = items => items.map(i => ({
  id: i.src || uid(), ex: i.ex, name: i.name, ss: i.ss, note: i.note, rest: i.rest ?? null,
  sets: i.sets.map(s => ({ t: s.t, w: s.pw ?? null, r: s.pr ?? null })),
}));
// Only checked-off sets are kept.
export function finished(session, end) {
  const items = session.items.map(i => ({
    id: i.id, ex: i.ex, name: i.name, ss: i.ss, note: i.note,
    sets: i.sets.filter(s => s.done && s.r).map(s => ({ t: s.t, w: s.w, r: s.r })),
  })).filter(i => i.sets.length);
  return { id: session.id, dayId: session.dayId, name: session.name, color: session.color, start: session.start, end, items: tidySupersets(items) };
}

/* ---------- numbers ---------- */
export function parseNum(v, whole) {
  const m = String(v).replace(',', '.').match(whole ? /\d+/ : /\d*\.?\d+|\d+/);
  return m ? Math.min(+m[0], 99999) : null;
}
export const fmt = n => n == null ? '' : String(+(+n).toFixed(2));
// Kept at full precision and rounded only for display, so lb -> kg -> lb shows the number you typed.
export const convert = (w, to) => w == null ? w : to === 'kg' ? w * 0.45359237 : w / 0.45359237;
export const between = (w, from, to) => from === to ? w : convert(w, to);
// Weights are always stored in the app's main unit. An exercise with its own unit is converted for display and typing.
export const unitFor = (main, ex) => Object.hasOwn(main.exUnits || {}, ex) ? main.exUnits[ex] : main.unit;
// "These numbers were already kg": the shown number stays, so the stored weight changes.
export function relabel(items, ex, from, to, mainUnit) {
  const fix = w => between(between(w, mainUnit, from), to, mainUnit);
  for (const i of items) if (i.ex === ex) for (const s of i.sets) { s.w = fix(s.w); if ('pw' in s) s.pw = fix(s.pw); }
}
export function convertItems(items, to) {
  for (const i of items) for (const s of i.sets) { s.w = convert(s.w, to); if ('pw' in s) s.pw = convert(s.pw, to); }
}

/* ---------- backups ---------- */
export function readBackup(raw) {
  if (raw?.app !== 'lift-log' || !Array.isArray(raw.days) || !Array.isArray(raw.sessions)) throw new Error('not a backup');
  const str = (v, d = '') => typeof v === 'string' ? v.slice(0, 500) : d;
  const num = v => typeof v === 'number' && isFinite(v) && v >= 0 ? v : null;
  const secs = v => num(v) == null ? null : Math.min(Math.round(v), 3600);
  const arr = v => Array.isArray(v) ? v : [];
  const color = c => COLORS.includes(c) ? c : 'steel';
  const items = v => arr(v).map(i => ({
    id: str(i.id) || uid(), ex: str(i.ex), name: str(i.name, 'Exercise'), ss: str(i.ss) || null, note: str(i.note), rest: secs(i.rest),
    sets: arr(i.sets).map(s => ({ t: Object.hasOwn(TYPES, s.t) ? s.t : 'n', w: num(s.w), r: num(s.r) })),
  }));
  return {
    main: {
      unit: raw.unit === 'kg' ? 'kg' : 'lb', exUnits: Object.fromEntries(Object.entries(raw.exUnits || {}).filter(([, u]) => u === 'kg' || u === 'lb')), lastBackup: num(raw.exported), rest: secs(raw.rest) ?? 90, sound: raw.sound !== false,
      custom: arr(raw.custom).map(c => ({ id: str(c.id) || uid(), name: str(c.name, 'Exercise'), muscle: str(c.muscle, 'Other'), gone: !!c.gone })),
      days: raw.days.map(d => ({ id: str(d.id) || uid(), name: str(d.name), color: color(d.color), week: arr(d.week).filter(n => Number.isInteger(n) && n >= 0 && n < 7), items: items(d.items) })),
    },
    sessions: raw.sessions.filter(s => num(s?.start)).map(s => ({
      id: str(s.id) || uid(), dayId: str(s.dayId) || null, name: str(s.name, 'Workout'), color: color(s.color),
      start: s.start, end: num(s.end) ?? s.start, items: items(s.items),
    })),
  };
}
// Adds a file to what's already here. Anything already in the app wins, so loading a file twice changes nothing.
export function addBackup(main, sessions, file) {
  const m = structuredClone(main), f = structuredClone(file);
  if (f.main.unit !== m.unit) for (const x of [...f.main.days, ...f.sessions]) convertItems(x.items, m.unit);
  const fresh = (have, more) => more.filter(x => !have.some(h => h.id === x.id));
  const days = fresh(m.days, f.main.days), more = fresh(sessions, f.sessions);
  m.days.push(...days);
  m.custom.push(...fresh(m.custom, f.main.custom));
  for (const ex of new Set([...days, ...more].flatMap(x => x.items.map(i => i.ex)))) {
    const u = unitFor(f.main, ex);
    if (Object.hasOwn(f.main.exUnits, ex) && !Object.hasOwn(m.exUnits, ex) && u !== m.unit) m.exUnits[ex] = u;
  }
  return { main: m, sessions: [...sessions, ...more], days: days.length, added: more.length };
}
