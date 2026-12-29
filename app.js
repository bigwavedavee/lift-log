import { LIBRARY, MUSCLES } from './library.js';
import * as L from './logic.js';
import * as store from './store.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];

let main = { unit: 'lb', days: [], custom: [], exUnits: {}, lastBackup: null, rest: 90, sound: true };
let sessions = [], active = null;
let view = { n: 'home' };

/* ---------- saving ---------- */
const failed = e => { console.error(e); toast("Couldn't save. Your phone may be out of storage."); };
const saveMain = () => store.saveMain(main).catch(failed);
const saveActive = () => store.saveActive(active).catch(failed);

// The three set-table screens share one editor. ctx() says which list is being edited.
function ctx() {
  if (view.n === 'live') return { mode: 'live', doc: active, save: saveActive };
  if (view.n === 'plan') return { mode: 'plan', doc: main.days.find(d => d.id === view.id), save: saveMain };
  if (view.n === 'edit') { const doc = sessions.find(s => s.id === view.id); return { mode: 'edit', doc, save: () => store.saveSession(doc).catch(failed) }; }
}
const findItem = id => ctx().doc.items.find(i => i.id === id);

/* ---------- units ---------- */
const unitOf = ex => L.unitFor(main, ex);
const shown = (ex, w) => L.between(w, main.unit, unitOf(ex));
const setText = (ex, s, unit) => s.w ? `${L.fmt(shown(ex, s.w))}${unit ? ` ${unitOf(ex)}` : ''} × ${s.r}` : `${s.r ?? 0} reps`;
const UNIT = { lb: 'pounds', kg: 'kilograms' };

/* ---------- dates ---------- */
const midnight = t => new Date(t).setHours(0, 0, 0, 0);
const daysAgo = t => Math.round((midnight(Date.now()) - midnight(t)) / 864e5);
const ago = t => { const d = daysAgo(t); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 60 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30)} months ago`; };
const dateLabel = t => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const mins = s => Math.max(1, Math.round((s.end - s.start) / 6e4));
const dur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`;
const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), p = n => String(n).padStart(2, '0'); return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };

/* ---------- small pieces ---------- */
const P = {
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M21.2 12h-3M5.8 12h-3M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1M18.5 18.5l-2.1-2.1M7.6 7.6 5.5 5.5"/>',
  dots: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></g>',
  back: '<path d="m15 5-7 7 7 7"/>', down: '<path d="m5 9 7 7 7-7"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const plate = (color, cls = '') => `<span class="plate c-${color} ${cls}" aria-hidden="true"></span>`;

let toastTimer, undoFn;
function toast(msg, undo) {
  undoFn = undo;
  $('#toast').innerHTML = `<div class="toast"><span>${esc(msg)}</span>${undo ? '<button data-a="undo">Undo</button>' : ''}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').innerHTML = ''; undoFn = null; }, undo ? 6000 : 3500);
}
const dlg = $('#sheet');
function sheet(html, cls = '') { dlg.className = cls; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const closeSheet = () => dlg.open && dlg.close();
dlg.addEventListener('click', e => { if (e.target === dlg) closeSheet(); });
const sheetHead = (t, sub = '') => `<div class="s-head"><div><h2>${esc(t)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div><button class="round" data-a="close" aria-label="Close">${icon('x')}</button></div>`;

/* ---------- home ---------- */
function weekStrip() {
  const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
  return `<ol class="week" aria-label="This week">${WEEK.map((wd, i) => {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i), t = d.getTime();
    const done = sessions.filter(s => midnight(s.start) === t), plan = main.days.find(x => x.week.includes(wd));
    const today = wd === now.getDay();
    const disc = done.length ? plate(done[0].color) : plan && t >= midnight(now) ? plate(plan.color, 'ring') : '<span class="plate none"></span>';
    const say = done.length ? `did ${done.map(s => s.name).join(', ')}` : plan ? `${plan.name || 'Untitled'} planned` : 'nothing planned';
    return `<li class="${today ? 'today' : ''}" aria-label="${esc(`${DAYS[wd]}: ${say}`)}"><span>${DAYS[wd][0]}</span>${disc}</li>`;
  }).join('')}</ol>`;
}
const lastDone = d => sessions.reduce((m, s) => s.dayId === d.id && s.start > m ? s.start : m, 0);
function dayCard(d) {
  const last = lastDone(d), week = WEEK.filter(w => d.week.includes(w)).map(w => DAYS[w].slice(0, 3)).join(', ');
  return `<article class="card day c-${d.color}">
    <div class="day-top">${plate(d.color, 'big')}<button class="grow plain" data-a="editDay" data-id="${esc(d.id)}"><h3>${esc(d.name || 'Untitled')}</h3>
      <p class="meta">${[week, last ? `Last done ${ago(last)}` : 'Not done yet'].filter(Boolean).join(' · ')}</p></button>
      <button class="round" data-a="dayMenu" data-id="${esc(d.id)}" aria-label="Options for ${esc(d.name || 'Untitled')}">${icon('dots')}</button></div>
    <p class="exlist">${d.items.length ? d.items.map(i => esc(i.name)).join(', ') : 'No exercises yet.'}</p>
    ${d.items.length ? `<button class="btn go" data-a="start" data-id="${esc(d.id)}">Start</button>` : `<button class="btn soft" data-a="editDay" data-id="${esc(d.id)}">Add exercises</button>`}
  </article>`;
}
function home() {
  const wd = new Date().getDay(), today = main.days.filter(d => d.week.includes(wd)), rest = main.days.filter(d => !today.includes(d));
  const head = `<header class="top"><h1>Workouts</h1><button class="round" data-a="settings" aria-label="Settings">${icon('gear')}</button></header>`;
  if (!main.days.length) return `${head}<main>${sessions.length ? weekStrip() : ''}
    <section class="empty"><div class="stack">${plate('red', 'huge')}${plate('blue', 'huge')}${plate('yellow', 'huge')}</div>
    <h2>Make your first workout</h2><p>Name it, add your exercises, and it will be here whenever you're ready to train.</p>
    <button class="btn go" data-a="newDay">New workout</button><button class="btn quiet" data-a="start">Start without a plan</button></section></main>`;
  return `${head}<main>${weekStrip()}
    ${today.length ? `<h2 class="sec">Today</h2>${today.map(dayCard).join('')}${rest.length ? '<h2 class="sec">Other workouts</h2>' : ''}` : ''}
    ${rest.map(dayCard).join('')}
    <button class="btn soft" data-a="newDay">New workout</button><button class="btn quiet" data-a="start">Start without a plan</button></main>`;
}

/* ---------- history ---------- */
const best = i => i.sets.filter(s => s.t !== 'w').concat(i.sets).reduce((m, s) => !m || (s.t !== 'w' && ((s.w || 0) > (m.w || 0) || ((s.w || 0) === (m.w || 0) && s.r > m.r))) ? s : m, null);
function history() {
  const list = [...sessions].sort((a, b) => b.start - a.start);
  let month = '';
  return `<header class="top"><h1>History</h1></header><main>${list.length ? list.map(s => {
    const m = new Date(s.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const h = m !== month ? `<h2 class="sec">${month = m}</h2>` : '';
    return `${h}<button class="card hist" data-a="openSession" data-id="${esc(s.id)}">
      <span class="day-top">${plate(s.color)}<span class="grow"><b class="h3">${esc(s.name)}</b><span class="meta">${dateLabel(s.start)} · ${dur(mins(s))}</span></span></span>
      <span class="lines">${s.items.map(i => { const b = best(i); return `<span><span>${plural(i.sets.length, 'set')} ${esc(i.name)}</span><span class="num">${b ? setText(i.ex, b, true) : ''}</span></span>`; }).join('')}</span></button>`;
  }).join('') : `<section class="empty"><h2>No workouts yet</h2><p>Finished workouts show up here with every set you logged.</p></section>`}</main>`;
}
function session() {
  const s = sessions.find(x => x.id === view.id), letters = L.supersetLetters(s.items);
  return `<header class="bar"><button class="round" data-a="nav" data-to="history" aria-label="Back to history">${icon('back')}</button><div class="grow"><b>${esc(s.name)}</b><span>${dateLabel(s.start)} · ${dur(mins(s))}</span></div><button class="pill" data-a="editSession" data-id="${esc(s.id)}">Edit</button></header>
  <main>${s.items.map(i => { const lab = L.setLabels(i.sets); return `<section class="card">${i.ss ? `<p class="ss-tag">Superset ${letters[i.ss]}</p>` : ''}<h3>${esc(i.name)}</h3>${i.note ? `<p class="meta">${esc(i.note)}</p>` : ''}
    <ol class="done-sets">${i.sets.map((x, k) => `<li><span class="tag t-${x.t}" aria-label="${L.TYPES[x.t].label}">${lab[k]}</span><span class="num">${setText(i.ex, x, true)}</span></li>`).join('')}</ol></section>`; }).join('')}
    <button class="btn danger" data-a="delSession" data-id="${esc(s.id)}">Delete this workout</button></main>`;
}

/* ---------- set tables (live workout, planning, editing a past workout) ---------- */
function hints(doc, item, n) {
  if (view.n !== 'live') return item.sets.map(() => ({}));
  const last = L.lastSets(sessions, item.ex, n);
  return L.matchLast(last?.sets, item.sets).map((l, k) => ({ last: l, w: l ? l.w : item.sets[k].pw, r: l?.r || item.sets[k].pr }));
}
function itemCard(doc, item, letters, nth) {
  const mode = view.n, live = mode === 'live', lab = L.setLabels(item.sets), hs = hints(doc, item, nth), I = esc(item.id);
  const at = doc.items.indexOf(item), first = item.ss && doc.items[at - 1]?.ss !== item.ss, last = item.ss && doc.items[at + 1]?.ss !== item.ss;
  return `<section class="card ex ${item.ss ? 'ss' : ''} ${first ? 'ss-first' : ''} ${last ? 'ss-last' : ''}" id="ex-${I}" data-item="${I}">
    ${first ? `<p class="ss-tag">Superset ${letters[item.ss]}</p>` : ''}
    <div class="ex-top"><h3>${esc(item.name)}</h3><button class="round" data-a="exMenu" aria-label="Options for ${esc(item.name)}">${icon('dots')}</button></div>
    ${item.note || view.note === item.id ? `<textarea class="note" data-f="note" rows="1" aria-label="Note for ${esc(item.name)}" placeholder="Seat height, grip, cues…">${esc(item.note)}</textarea>` : ''}
    <div class="sets ${mode}"><div class="row hd" aria-hidden="true"><span>Set</span>${live ? '<span>Last time</span>' : ''}<span>${unitOf(item.ex)}</span><span>Reps</span><span></span></div>
    ${item.sets.map((s, k) => { const h = hs[k], nm = `${item.name}, set ${k + 1}`; return `<div class="row ${s.done ? 'done' : ''}" data-k="${k}">
      <button class="tag t-${s.t}" data-a="setMenu" aria-label="${esc(nm)}: ${L.TYPES[s.t].label}. Change type">${lab[k]}</button>
      ${live ? (h.last ? `<button class="last num" data-a="useLast" aria-label="Use last time: ${esc(setText(item.ex, h.last, true))}">${setText(item.ex, h.last)}</button>` : '<span class="last none">–</span>') : ''}
      <input data-f="w" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-label="${esc(nm)}, weight in ${unitOf(item.ex)}" value="${L.fmt(shown(item.ex, s.w))}" placeholder="${L.fmt(shown(item.ex, h.w)) || '–'}">
      <input data-f="r" inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="${esc(nm)}, reps" value="${L.fmt(s.r)}" placeholder="${L.fmt(h.r) || '–'}">
      ${live ? `<button class="tick" data-a="tick" aria-pressed="${!!s.done}" aria-label="${esc(nm)} done">${icon('check')}</button>` : `<button class="tick rm" data-a="rmSet" aria-label="Remove ${esc(nm)}">${icon('x')}</button>`}</div>`; }).join('')}</div>
    <button class="add" data-a="addSet">Add set</button></section>`;
}
function cards(doc) {
  const letters = L.supersetLetters(doc.items), seen = {};
  return doc.items.map(i => itemCard(doc, i, letters, (seen[i.ex] = (seen[i.ex] ?? -1) + 1))).join('');
}
const progress = () => { const all = active.items.flatMap(i => i.sets); return `${all.filter(s => s.done).length} of ${plural(all.length, 'set')}`; };
function live() {
  return `<header class="bar c-${active.color} live-bar"><button class="round" data-a="nav" data-to="home" aria-label="Minimize workout">${icon('down')}</button>
    <div class="grow"><b>${esc(active.name)}</b><span class="num"><span id="clock">${clock(Date.now() - active.start)}</span> · <span id="prog">${progress()}</span></span></div>
    <button class="pill solid" data-a="finish">Finish</button></header>
  <main>${active.items.length ? cards(active) : '<section class="empty"><h2>Nothing here yet</h2><p>Add your first exercise to start logging.</p></section>'}
    <button class="btn ${active.items.length ? 'soft' : 'go'}" data-a="pick">Add exercises</button><button class="btn danger" data-a="discard">Discard workout</button></main>`;
}
function plan() {
  const d = ctx().doc;
  return `<header class="bar"><button class="round" data-a="doneDay" aria-label="Back to workouts">${icon('back')}</button><div class="grow"><b>${view.fresh ? 'New workout' : 'Edit workout'}</b><span>Saves as you go</span></div><button class="pill solid" data-a="doneDay">Done</button></header>
  <main><section class="card form"><label for="dname">Name</label><input id="dname" class="text" data-f="dname" maxlength="60" placeholder="Push, Leg day, Upper A…" value="${esc(d.name)}" autocomplete="off">
    <p class="lab" id="wl">Days of the week <span>optional</span></p><div class="chips seven" role="group" aria-labelledby="wl">${WEEK.map(w => `<button data-a="wday" data-w="${w}" aria-pressed="${d.week.includes(w)}" aria-label="${DAYS[w]}">${DAYS[w][0]}</button>`).join('')}</div>
    <p class="lab" id="cl">Color</p><div class="colors" role="group" aria-labelledby="cl">${L.COLORS.map(c => `<button data-a="color" data-c="${c}" aria-pressed="${d.color === c}" aria-label="${c}">${plate(c, 'big')}</button>`).join('')}</div></section>
    ${d.items.length ? '<p class="hint">Weight and reps here are optional targets. Tap a set number to change its type.</p>' : ''}
    ${cards(d)}<button class="btn ${d.items.length ? 'soft' : 'go'}" data-a="pick">Add exercises</button></main>`;
}
function edit() {
  const s = ctx().doc;
  return `<header class="bar"><button class="round" data-a="doneEdit" aria-label="Back">${icon('back')}</button><div class="grow"><b>${esc(s.name)}</b><span>${dateLabel(s.start)}</span></div><button class="pill solid" data-a="doneEdit">Done</button></header>
  <main>${cards(s)}<button class="btn soft" data-a="pick">Add exercises</button></main>`;
}

/* ---------- render ---------- */
const VIEWS = { home, history, session, live, plan, edit };
let lastKey = '';
function render() {
  const key = view.n + (view.id || ''), y = key === lastKey ? scrollY : 0;
  $('#app').innerHTML = VIEWS[view.n]();
  $('#app').className = 'v-' + view.n;
  const tabs = view.n === 'home' || view.n === 'history';
  document.body.classList.toggle('tabs', tabs);
  document.body.classList.toggle('has-active', tabs && !!active);
  $('#dock').innerHTML = !tabs ? '' : `${active ? `<button class="resume c-${active.color}" data-a="resume">${plate(active.color)}<span class="grow"><b>${esc(active.name)}</b><span class="num" id="clock">${clock(Date.now() - active.start)}</span></span><span class="pill solid">Resume</span></button>` : ''}
    <nav>${[['home', 'Workouts'], ['history', 'History']].map(([n, t]) => `<button data-a="nav" data-to="${n}" ${view.n === n ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav>`;
  document.body.classList.remove('resting'); drawRest();
  document.querySelectorAll('textarea.note').forEach(grow);
  lastKey = key; scrollTo(0, y);
}
const go = v => { view = v; render(); };
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
setInterval(() => { const c = $('#clock'); if (c && active) c.textContent = clock(Date.now() - active.start); }, 1000);

/* ---------- rest timer ---------- */
// The end time is saved with the workout, so the countdown is right after switching apps or reopening.
const restText = s => s ? (s < 60 ? `${s} sec` : clock(s * 1000)) : 'Off';
let audio, lock;
function wakeAudio() {
  if (!main.sound) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // don't pause the user's music
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch { audio = null; }
}
function beep() {
  if (!main.sound || audio?.state !== 'running') return;
  [0, .22, .44].forEach((at, k) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.frequency.value = k === 2 ? 1175 : 880; o.connect(g).connect(audio.destination);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + (k === 2 ? .4 : .16));
    o.start(t); o.stop(t + .45);
  });
}
async function screenOn(on) {
  try {
    if (on && !lock && !document.hidden) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); if (!active?.rest || active.rest.rung) screenOn(false); }
    else if (!on && lock) { const l = lock; lock = null; await l.release(); }
  } catch { lock = null; }
}
function startRest(id) {
  const s = L.restFor(active.items, id, main.rest), left = active.items.some(i => i.sets.some(x => !x.done));
  active.rest = s && left ? { id, end: Date.now() + s * 1000, total: s, rung: false } : null;
  wakeAudio(); screenOn(!!active.rest); drawRest();
}
function stopRest() { if (!active?.rest) return; active.rest = null; saveActive(); screenOn(false); drawRest(); }
function drawRest() {
  if (view.n !== 'live') return;
  const r = active?.rest;
  document.body.classList.toggle('resting', !!r);
  $('#dock').innerHTML = !r ? '' : r.rung
    ? `<div class="rest over"><b class="grow" role="status">Rest is over</b><button class="pill" data-a="restSkip">OK</button></div>`
    : `<div class="rest"><i id="rfill"></i><button class="pill" data-a="restLess" aria-label="15 seconds less">−15</button><div class="grow" role="timer" aria-label="Rest"><b class="num" id="rnum"></b><span>Rest</span></div><button class="pill" data-a="restMore" aria-label="15 seconds more">+15</button><button class="pill solid" data-a="restSkip">Skip</button></div>`;
  tickRest();
}
function tickRest() {
  const r = active?.rest; if (!r) return;
  const ms = r.end - Date.now();
  if (ms <= 0 && !r.rung) {
    r.rung = true; saveActive(); screenOn(false);
    if (ms > -3000 && !document.hidden) beep();
    if (view.n !== 'live') toast('Rest is over.');
    return drawRest();
  }
  if (r.rung) { if (ms < -15000) stopRest(); return; }
  const n = $('#rnum'); if (!n) return;
  n.textContent = clock(Math.ceil(ms / 1000) * 1000);
  $('#rfill').style.transform = `scaleX(${Math.min(1, ms / (r.total * 1000))})`;
}
setInterval(tickRest, 200);
const REST = [0, 15, 30, 45, 60, 90, 120, 180, 300];
const restChips = (cur, action) => `<div class="chips wrap" role="group" aria-label="Rest time">${[...new Set([...REST, cur])].filter(s => s != null).sort((a, b) => a - b).map(s => `<button data-a="${action}" data-s="${s}" aria-pressed="${s === cur}">${restText(s)}</button>`).join('')}</div>`;

/* ---------- exercise picker ---------- */
let pick;
const allEx = () => [...LIBRARY, ...main.custom.filter(c => !c.gone)].sort((a, b) => a.name.localeCompare(b.name));
function openPicker(replace = null, ss = null) {
  pick = { q: '', m: '', sel: [], replace, ss };
  sheet(`${ss ? sheetHead('Superset', `Add what you do back to back with ${findItem(ss).name}.`) : sheetHead(replace ? 'Replace exercise' : 'Add exercises')}<input id="pq" class="text" type="search" placeholder="Search or type a new one" aria-label="Search exercises" autocomplete="off" enterkeyhint="search">
    <div class="chips scroll" id="pm"></div><div id="pl" class="plist"></div><div id="pf"></div>`, 'tall');
  drawPicker();
}
function drawPicker() {
  const words = pick.q.toLowerCase().split(/\s+/).filter(Boolean), all = allEx();
  const list = all.filter(e => (!pick.m || e.muscle === pick.m) && words.every(w => e.name.toLowerCase().includes(w)));
  const q = pick.q.trim(), isNew = q && !all.some(e => e.name.toLowerCase() === q.toLowerCase());
  $('#pm').innerHTML = ['', ...MUSCLES].map(m => `<button data-a="muscle" data-m="${m}" aria-pressed="${pick.m === m}">${m || 'All'}</button>`).join('');
  $('#pl').innerHTML = `${list.map(e => `<button data-a="choose" data-id="${esc(e.id)}" aria-pressed="${pick.sel.includes(e.id)}"><span class="grow"><b>${esc(e.name)}</b><span class="meta">${esc(e.muscle)}</span></span><span class="box">${icon('check')}</span></button>`).join('')}
    ${isNew ? `<button class="create" data-a="create"><span class="grow"><b>Create “${esc(q)}”</b><span class="meta">Saved to your exercises${pick.m ? ` under ${pick.m}` : ''}</span></span>${icon('plus')}</button>` : ''}
    ${!list.length && !isNew ? '<p class="meta pad">No exercises here yet. Type a name to create one.</p>' : ''}`;
  $('#pf').innerHTML = pick.sel.length ? `<button class="btn go" data-a="addPicked">Add ${plural(pick.sel.length, 'exercise')}</button>` : '';
}
function choose(id) {
  if (pick.replace) {
    const c = ctx(), it = findItem(pick.replace), e = allEx().find(x => x.id === id);
    it.ex = e.id; it.name = e.name; it.note = ''; it.rest = null;
    for (const s of it.sets) { s.w = s.r = null; if (c.mode === 'live') { s.pw = s.pr = null; s.done = false; } }
    c.save(); closeSheet(); return render();
  }
  pick.sel = pick.sel.includes(id) ? pick.sel.filter(x => x !== id) : [...pick.sel, id];
  drawPicker();
}
const blankSet = (mode, t = 'n') => mode === 'live' ? { ...L.newSet(t), pw: null, pr: null, done: false } : L.newSet(t);

/* ---------- actions ---------- */
const changed = c => { c.doc.items = L.tidySupersets(c.doc.items); c.save(); render(); };
function withUndo(msg, fn) {
  const c = ctx(), v = view, before = structuredClone(c.doc.items);
  fn(c); changed(c);
  toast(msg, () => { c.doc.items = before; c.save(); if (view === v) render(); });
}
const confirmSheet = (t, body, yes, action, id = '') => sheet(`${sheetHead(t, body)}<div class="s-body"><button class="btn danger solid" data-a="${action}" data-id="${esc(id)}">${yes}</button><button class="btn soft" data-a="close">Cancel</button></div>`);
const menu = rows => `<div class="menu">${rows.filter(Boolean).map(([a, t, d = '', cls = '']) => `<button class="${cls}" data-a="${a}" ${d}>${t}</button>`).join('')}</div>`;
const cleanDays = () => { main.days = main.days.filter(d => d.name.trim() || d.items.length); };
let cur = {}; // the exercise or set an open sheet is about

function finishSheet() {
  const done = active.items.flatMap(i => i.sets).filter(s => s.done).length, open = active.items.flatMap(i => i.sets).length - done;
  if (!done) return sheet(`${sheetHead('No sets checked off yet', 'Tap the check mark next to a set to log it. Only checked sets are saved.')}<div class="s-body"><button class="btn go" data-a="close">Keep going</button><button class="btn danger" data-a="discard">Discard workout</button></div>`);
  const day = main.days.find(d => d.id === active.dayId), diff = day && L.planChanged(day, active);
  sheet(`${sheetHead('Finish workout', `${plural(done, 'set')} logged${open ? `. ${plural(open, 'unchecked set')} won't be saved.` : '.'}`)}<div class="s-body form">
    ${day ? '' : `<label for="fname">Name</label><input id="fname" class="text" maxlength="60" value="${esc(active.name)}" autocomplete="off">`}
    <label for="fmin">Minutes</label><input id="fmin" class="text num" inputmode="numeric" value="${Math.max(1, Math.round((Date.now() - active.start) / 6e4))}">
    ${diff ? `<label class="switch"><input type="checkbox" id="fupd"><span>Change ${esc(day.name || 'this workout')} to match what I did today</span></label>` : ''}
    ${day ? '' : '<label class="switch"><input type="checkbox" id="fsave"><span>Keep this as a workout I can start again</span></label>'}
    <button class="btn go" data-a="saveFinish">Save workout</button><button class="btn quiet" data-a="close">Keep going</button></div>`);
}
function settings() {
  const mine = main.custom.filter(c => !c.gone);
  sheet(`${sheetHead('Settings')}<div class="s-body form"><p class="lab" id="ul">Weights in</p><div class="chips two" role="group" aria-labelledby="ul">${[['lb', 'Pounds'], ['kg', 'Kilograms']].map(([u, t]) => `<button data-a="unit" data-u="${u}" aria-pressed="${main.unit === u}">${t}</button>`).join('')}</div>
    <p class="meta">To use a different one for a single exercise, tap ••• next to it in a workout.</p>
    <p class="lab">Rest timer</p><p class="meta">Starts when you check off a set. This is the usual rest; an exercise can have its own under •••.</p>${restChips(main.rest, 'restDefault')}
    <label class="switch"><input type="checkbox" data-a="restSound" ${main.sound ? 'checked' : ''}><span>Beep when rest is over</span></label>
    <p class="lab">Backup</p><p class="meta">Your workouts are stored only on this phone. Save a backup file now and then so you can't lose them. ${main.lastBackup ? `Last backup ${ago(main.lastBackup)}.` : 'No backup yet.'}</p>
    <button class="btn soft" data-a="backup">Save a backup</button><button class="btn quiet" data-a="restore">Load a backup or plan</button><input type="file" id="file" accept=".json,application/json" hidden>
    ${mine.length ? `<p class="lab">Exercises you created</p><div class="own">${mine.map(c => `<div><span class="grow">${esc(c.name)}</span><button class="round" data-a="delEx" data-id="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">${icon('x')}</button></div>`).join('')}</div>` : ''}</div>`);
}
async function backup() {
  const now = Date.now(), d = new Date(now), name = `lift-log-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const file = new File([JSON.stringify({ app: 'lift-log', version: 1, exported: now, ...main, sessions })], name, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast("Couldn't make the backup. Try again."); return; }
  } else {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  }
  main.lastBackup = now; saveMain(); closeSheet(); toast('Backup saved.');
}
let pending;

const A = {
  close: closeSheet,
  undo() { const f = undoFn; $('#toast').innerHTML = ''; undoFn = null; f?.(); },
  nav: d => go({ n: d.to }),
  resume: () => go({ n: 'live' }),
  settings,
  start(d) {
    if (active) return sheet(`${sheetHead('You have a workout going', `${active.name} is still open. Finish or discard it first.`)}<div class="s-body"><button class="btn go" data-a="toLive">Go to it</button></div>`);
    active = L.startSession(main.days.find(x => x.id === d.id), Date.now());
    saveActive(); navigator.storage?.persist?.(); go({ n: 'live' });
  },
  toLive() { closeSheet(); go({ n: 'live' }); },

  /* workouts */
  newDay() {
    const used = main.days.map(d => d.color);
    const day = { id: L.uid(), name: '', color: L.COLORS.find(c => !used.includes(c)) || L.COLORS[main.days.length % L.COLORS.length], week: [], items: [] };
    main.days.push(day); go({ n: 'plan', id: day.id, fresh: true });
  },
  editDay: d => go({ n: 'plan', id: d.id }),
  doneDay() { cleanDays(); saveMain(); go({ n: 'home' }); },
  dayMenu(d) {
    const day = main.days.find(x => x.id === d.id), k = main.days.indexOf(day), id = `data-id="${esc(d.id)}"`;
    sheet(sheetHead(day.name || 'Untitled') + menu([['dayEdit', 'Edit', id], ['dayCopy', 'Duplicate', id], k > 0 && ['dayUp', 'Move up', id], k < main.days.length - 1 && ['dayDown', 'Move down', id], ['dayDel', 'Delete', id, 'red']]));
  },
  dayEdit(d) { closeSheet(); A.editDay(d); },
  dayCopy(d) {
    const k = main.days.findIndex(x => x.id === d.id), c = structuredClone(main.days[k]), ss = {};
    c.id = L.uid(); c.name = `${c.name || 'Untitled'} copy`; c.week = [];
    for (const i of c.items) { i.id = L.uid(); if (i.ss) i.ss = ss[i.ss] ||= L.uid(); }
    main.days.splice(k + 1, 0, c); saveMain(); closeSheet(); render();
  },
  dayMove(d, dir) { const k = main.days.findIndex(x => x.id === d.id), [x] = main.days.splice(k, 1); main.days.splice(k + dir, 0, x); saveMain(); closeSheet(); render(); },
  dayUp: d => A.dayMove(d, -1), dayDown: d => A.dayMove(d, 1),
  dayDel(d) {
    const before = main.days, day = before.find(x => x.id === d.id);
    main.days = before.filter(x => x !== day); saveMain(); closeSheet(); render();
    toast(`Deleted ${day.name || 'Untitled'}. Its history is kept.`, () => { main.days = before; saveMain(); if (view.n === 'home') render(); });
  },
  wday(d) { const c = ctx(), w = +d.w; c.doc.week = c.doc.week.includes(w) ? c.doc.week.filter(x => x !== w) : [...c.doc.week, w]; c.save(); render(); },
  color(d) { const c = ctx(); c.doc.color = d.c; c.save(); render(); },

  /* exercises */
  pick: () => openPicker(),
  muscle(d) { pick.m = d.m; drawPicker(); $('#pl').scrollTop = 0; },
  choose(d) { $('#pq').blur(); choose(d.id); },
  create() {
    const e = { id: 'c-' + L.uid(), name: pick.q.trim().slice(0, 80), muscle: pick.m || 'Other' };
    main.custom.push(e); saveMain(); pick.q = $('#pq').value = ''; $('#pq').blur(); choose(e.id);
  },
  addPicked() {
    const c = ctx(), all = allEx(), had = c.doc.items.length;
    for (const id of pick.sel) { const e = all.find(x => x.id === id); c.doc.items.push({ id: L.uid(), ex: e.id, name: e.name, ss: null, note: '', rest: null, sets: Array.from({ length: c.mode === 'edit' ? 1 : 3 }, () => blankSet(c.mode)) }); }
    if (pick.ss) c.doc.items = L.setSuperset(c.doc.items, pick.ss, c.doc.items.slice(had).map(i => i.id));
    closeSheet(); changed(c);
    document.getElementById('ex-' + c.doc.items[had]?.id)?.scrollIntoView({ block: 'center' });
  },
  exMenu(d, el) {
    const id = el.closest('[data-item]').dataset.item, items = ctx().doc.items, it = findItem(id); cur = { id };
    sheet(sheetHead(it.name) + menu([['exNote', it.note ? 'Edit note' : 'Add a note'], ['exSS', it.ss ? 'Change superset' : 'Make a superset'], ['exUnit', `Log in ${UNIT[unitOf(it.ex) === 'kg' ? 'lb' : 'kg']}`],
      view.n !== 'edit' && ['exRest', `Rest timer <span class="meta">${restText(L.restFor(items, id, main.rest))}</span>`],
      L.moveItem(items, id, -1) !== items && ['exUp', 'Move up'], L.moveItem(items, id, 1) !== items && ['exDown', 'Move down'], ['exSwap', 'Replace'], ['exDel', 'Remove', '', 'red']]));
  },
  exNote() { view.note = cur.id; closeSheet(); render(); document.querySelector(`#ex-${CSS.escape(cur.id)} .note`)?.focus(); },
  exMove(dir) { const c = ctx(); c.doc.items = L.moveItem(c.doc.items, cur.id, dir); closeSheet(); changed(c); document.getElementById('ex-' + cur.id)?.scrollIntoView({ block: 'center' }); },
  exUp: () => A.exMove(-1), exDown: () => A.exMove(1),
  exSwap: () => openPicker(cur.id),
  exDel() { closeSheet(); withUndo(`Removed ${findItem(cur.id).name}.`, c => { c.doc.items = c.doc.items.filter(i => i.id !== cur.id); }); },
  exRest() {
    const it = findItem(cur.id), now = L.restFor(ctx().doc.items, cur.id, main.rest);
    sheet(`${sheetHead('Rest timer', `Starts when you check off a set of ${it.name}.`)}<div class="s-body">${restChips(now, 'exRestSet')}</div>`);
  },
  exRestSet(d) { findItem(cur.id).rest = +d.s; ctx().save(); closeSheet(); },
  restDefault(d) { main.rest = +d.s; saveMain(); settings(); },
  restSound() { main.sound = !main.sound; saveMain(); wakeAudio(); if (main.sound) setTimeout(beep, 120); },
  restSkip: stopRest,
  restMore() { const r = active.rest; r.end += 15000; r.total = Math.max(r.total, (r.end - Date.now()) / 1000); saveActive(); tickRest(); },
  restLess() { const r = active.rest; r.end -= 15000; if (r.end <= Date.now()) return stopRest(); saveActive(); tickRest(); },
  exUnit() {
    const { ex, name } = findItem(cur.id), from = unitOf(ex), to = from === 'kg' ? 'lb' : 'kg';
    cur = { ex, name, from, to };
    const lists = [ctx().doc, ...(active ? [active] : []), ...[...sessions].sort((a, b) => b.start - a.start), ...main.days];
    const w = lists.flatMap(d => d.items).filter(i => i.ex === ex).flatMap(i => i.sets).map(s => s.w || s.pw).find(Boolean);
    if (!w) return A.unitConvert();
    const n = L.fmt(shown(ex, w));
    sheet(`${sheetHead(`Log ${name} in ${UNIT[to]}`, `You already have weights saved for it, like ${n} ${from}. What should happen to them?`)}<div class="s-body">
      <button class="btn soft two-line" data-a="unitKeep"><b>They were already ${to}</b><span class="meta">${n} ${from} becomes ${n} ${to}</span></button>
      <button class="btn soft two-line" data-a="unitConvert"><b>Convert them</b><span class="meta">${n} ${from} becomes ${L.fmt(L.between(w, main.unit, to))} ${to}</span></button>
      <button class="btn quiet" data-a="close">Cancel</button></div>`);
  },
  unitKeep() {
    for (const d of [...main.days, ...sessions, ...(active ? [active] : [])]) L.relabel(d.items, cur.ex, cur.from, cur.to, main.unit);
    A.unitConvert();
  },
  unitConvert() {
    if (cur.to === main.unit) delete main.exUnits[cur.ex]; else main.exUnits[cur.ex] = cur.to;
    store.replaceAll(main, sessions, active).catch(failed);
    closeSheet(); render(); toast(`${cur.name} now logs in ${UNIT[cur.to]}.`);
  },
  exSS() { if (ctx().doc.items.length < 2) return openPicker(null, cur.id); const it = findItem(cur.id); cur.ss = it.ss ? ctx().doc.items.filter(i => i.ss === it.ss && i.id !== it.id).map(i => i.id) : []; A.drawSS(); },
  drawSS() {
    const it = findItem(cur.id);
    sheet(`${sheetHead('Superset', `Pick what you do back to back with ${it.name}.`)}<div class="plist">${ctx().doc.items.filter(i => i.id !== cur.id).map(i => `<button data-a="ssPick" data-id="${esc(i.id)}" aria-pressed="${cur.ss.includes(i.id)}"><span class="grow"><b>${esc(i.name)}</b></span><span class="box">${icon('check')}</span></button>`).join('')}</div>
      <div class="s-body"><button class="btn go" data-a="ssSave" ${!cur.ss.length && !it.ss ? 'disabled' : ''}>${!cur.ss.length && it.ss ? 'Remove superset' : 'Save superset'}</button></div>`);
  },
  ssPick(d) { cur.ss = cur.ss.includes(d.id) ? cur.ss.filter(x => x !== d.id) : [...cur.ss, d.id]; A.drawSS(); },
  ssSave() { const c = ctx(); c.doc.items = L.setSuperset(c.doc.items, cur.id, cur.ss); closeSheet(); changed(c); },

  /* sets */
  addSet(d, el) { const c = ctx(), it = findItem(el.closest('[data-item]').dataset.item), t = it.sets.at(-1)?.t; it.sets.push(blankSet(c.mode, t === 'd' ? 'd' : 'n')); changed(c); },
  setMenu(d, el) {
    const id = el.closest('[data-item]').dataset.item, k = +el.closest('[data-k]').dataset.k, s = findItem(id).sets[k]; cur = { id, k };
    sheet(`${sheetHead(`Set ${k + 1}`, findItem(id).name)}<div class="menu">${Object.entries(L.TYPES).map(([t, x]) => `<button data-a="setType" data-t="${t}" aria-pressed="${s.t === t}"><span class="tag t-${t}">${x.short || '1'}</span>${x.label}</button>`).join('')}<button class="red" data-a="setDel">Remove set</button></div>`);
  },
  setType(d) { const c = ctx(); findItem(cur.id).sets[cur.k].t = d.t; closeSheet(); changed(c); },
  setDel() { closeSheet(); withUndo('Removed set.', () => findItem(cur.id).sets.splice(cur.k, 1)); },
  rmSet(d, el) { const id = el.closest('[data-item]').dataset.item, k = +el.closest('[data-k]').dataset.k; withUndo('Removed set.', () => findItem(id).sets.splice(k, 1)); },
  fill(row, w, r) {
    const it = findItem(row.closest('[data-item]').dataset.item), s = it.sets[row.dataset.k];
    s.w = w; s.r = r; row.querySelector('[data-f=w]').value = L.fmt(shown(it.ex, w)); row.querySelector('[data-f=r]').value = L.fmt(r);
  },
  hint(row) {
    const id = row.closest('[data-item]').dataset.item, it = findItem(id), same = active.items.filter(i => i.ex === it.ex);
    return hints(active, it, same.indexOf(it))[row.dataset.k];
  },
  useLast(d, el) { const row = el.closest('.row'), h = A.hint(row).last; A.fill(row, h.w, h.r); saveActive(); },
  tick(d, el) {
    const row = el.closest('.row'), id = row.closest('[data-item]').dataset.item, s = findItem(id).sets[row.dataset.k];
    if (!s.done) {
      const h = A.hint(row);
      if (s.r == null && h.r) A.fill(row, s.w ?? h.w ?? null, h.r); else if (s.w == null && h.w) A.fill(row, h.w, s.r);
      if (!s.r) { row.querySelector('[data-f=r]').focus(); return toast('Enter your reps first.'); }
    }
    s.done = !s.done; paint(row, s);
    if (s.done) startRest(id); else if (active.rest?.id === id) stopRest();
    saveActive();
    const next = s.done && L.nextInSuperset(active.items, id);
    if (next) { document.activeElement?.blur?.(); document.getElementById('ex-' + next.id).scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  },

  /* finishing */
  finish: finishSheet,
  saveFinish() {
    const m = L.parseNum($('#fmin').value, true) || 1, day = main.days.find(d => d.id === active.dayId);
    const name = $('#fname')?.value.trim(); if (name) active.name = name;
    if (day) {
      if ($('#fupd')?.checked) day.items = L.planFrom(active.items);
      else for (const i of active.items) { const t = day.items.find(x => x.id === i.src && x.ex === i.ex); if (t) { t.note = i.note; t.rest = i.rest ?? null; } }
    } else if ($('#fsave')?.checked) {
      const d = { id: L.uid(), name: active.name, color: active.color, week: [], items: L.planFrom(active.items) };
      main.days.push(d); active.dayId = d.id;
    }
    const s = L.finished(active, active.start + m * 6e4);
    sessions.push(s); active = null; screenOn(false);
    store.saveFinish(main, s).catch(failed);
    closeSheet(); go({ n: 'session', id: s.id }); toast('Workout saved.');
  },
  discard: () => confirmSheet('Discard this workout?', "The sets you've logged in it will be gone.", 'Discard workout', 'discardYes'),
  discardYes() { active = null; screenOn(false); saveActive(); closeSheet(); go({ n: 'home' }); },

  /* history */
  openSession: d => go({ n: 'session', id: d.id }),
  editSession: d => go({ n: 'edit', id: d.id }),
  doneEdit() {
    const c = ctx(), s = c.doc;
    for (const i of s.items) i.sets = i.sets.filter(x => x.r);
    s.items = L.tidySupersets(s.items.filter(i => i.sets.length));
    if (!s.items.length) { sessions = sessions.filter(x => x !== s); store.deleteSession(s.id).catch(failed); go({ n: 'history' }); return toast('That workout had no sets left, so it was removed.', () => A.putBack(s)); }
    c.save(); go({ n: 'session', id: s.id });
  },
  delSession(d) {
    const s = sessions.find(x => x.id === d.id); sessions = sessions.filter(x => x !== s); store.deleteSession(s.id).catch(failed);
    go({ n: 'history' }); toast(`Deleted ${s.name}.`, () => A.putBack(s));
  },
  putBack(s) { sessions.push(s); store.saveSession(s).catch(failed); if (view.n === 'history') render(); },

  /* settings */
  unit(d) {
    if (d.u === main.unit) return;
    main.unit = d.u; for (const x of [...main.days, ...sessions, ...(active ? [active] : [])]) L.convertItems(x.items, d.u);
    store.replaceAll(main, sessions, active).catch(failed); render(); settings();
  },
  delEx(d) { main.custom.find(c => c.id === d.id).gone = true; saveMain(); settings(); },
  backup,
  restore: () => $('#file').click(),
  addFile() {
    const r = L.addBackup(main, sessions, pending); main = r.main; sessions = r.sessions; pending = null;
    store.replaceAll(main, sessions, active).catch(failed); closeSheet(); go({ n: 'home' });
    toast(r.days || r.added ? `Added ${[r.days && plural(r.days, 'workout'), r.added && plural(r.added, 'finished session')].filter(Boolean).join(' and ')}.` : 'You already have everything in that file.');
  },
  restoreYes() {
    main = pending.main; sessions = pending.sessions; active = null; pending = null;
    store.replaceAll(main, sessions).catch(failed); closeSheet(); go({ n: 'home' }); toast('Backup restored.');
  },
};
function paint(row, s) { row.classList.toggle('done', !!s.done); row.querySelector('.tick').setAttribute('aria-pressed', !!s.done); $('#prog').textContent = progress(); }

document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && !el.disabled) A[el.dataset.a](el.dataset, el); });
document.addEventListener('input', e => {
  const t = e.target, f = t.dataset.f;
  if (t.id === 'pq') { pick.q = t.value; return drawPicker(); }
  if (!f) return;
  const c = ctx();
  if (f === 'dname') c.doc.name = t.value;
  else if (f === 'note') { findItem(t.closest('[data-item]').dataset.item).note = t.value; grow(t); }
  else {
    const clean = t.value.replace(f === 'w' ? /[^\d.,]/g : /\D/g, ''); if (clean !== t.value) t.value = clean;
    const row = t.closest('.row'), it = findItem(row.closest('[data-item]').dataset.item), s = it.sets[row.dataset.k], n = L.parseNum(t.value, f === 'r');
    s[f] = f === 'w' ? L.between(n, unitOf(it.ex), main.unit) : n;
    if (s.done && !s.r) { s.done = false; paint(row, s); }
  }
  c.save();
});
document.addEventListener('focusin', e => { if (e.target.matches('.row input')) e.target.select(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) e.target.blur(); });
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  try {
    pending = L.readBackup(JSON.parse(await e.target.files[0].text()));
    sheet(`${sheetHead('Load this file?', `It has ${plural(pending.main.days.length, 'workout')} and ${plural(pending.sessions.length, 'finished session')}.`)}<div class="s-body">
      <button class="btn soft two-line" data-a="addFile"><b>Add to what I have</b><span class="meta">Keeps all your workouts and history</span></button>
      <button class="btn soft two-line danger" data-a="restoreYes"><b>Replace everything</b><span class="meta">Deletes what's in the app now</span></button>
      <button class="btn quiet" data-a="close">Cancel</button></div>`);
  } catch { closeSheet(); toast("That file isn't a Lift Log backup."); }
});
// A new day may have started while the app was in the background.
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (view.n === 'home' && !dlg.open) render(); tickRest(); if (active?.rest && !active.rest.rung) screenOn(true); });

/* ---------- go ---------- */
try {
  const d = await store.load();
  main = { ...main, ...d.main }; sessions = d.sessions; active = d.active; cleanDays();
  if (active) view = { n: 'live' };
  render();
} catch (e) {
  console.error(e);
  $('#app').innerHTML = '<main><section class="empty"><h2>Can\'t open your workouts</h2><p>This browser is blocking storage. If you\'re in a private tab, open the app in a normal one.</p></section></main>';
}
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw'))) navigator.serviceWorker.register('sw.js');
