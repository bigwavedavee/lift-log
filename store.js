// Everything lives in IndexedDB on this device. Nothing is sent anywhere.
let conn = null;
const open = () => conn ||= new Promise((ok, no) => {
  const q = indexedDB.open('lift-log', 1);
  q.onupgradeneeded = () => { q.result.createObjectStore('kv'); q.result.createObjectStore('sessions', { keyPath: 'id' }); };
  q.onsuccess = () => { q.result.onclose = () => { conn = null; }; ok(q.result); };
  q.onerror = () => { conn = null; no(q.error); };
});
// iOS can drop the connection while the app is in the background, so retry once on a fresh one.
async function tx(mode, fn, again = true) {
  try {
    const db = await open();
    return await new Promise((ok, no) => {
      const t = db.transaction(['kv', 'sessions'], mode);
      const out = fn(t.objectStore('kv'), t.objectStore('sessions'));
      t.oncomplete = () => ok(out);
      t.onerror = t.onabort = () => no(t.error);
    });
  } catch (e) {
    conn = null;
    if (again) return tx(mode, fn, false);
    throw e;
  }
}
export async function load() {
  const r = await tx('readonly', (kv, s) => ({ main: kv.get('main'), active: kv.get('active'), sessions: s.getAll() }));
  return { main: r.main.result, active: r.active.result || null, sessions: r.sessions.result };
}
export const saveMain = v => tx('readwrite', kv => { kv.put(v, 'main'); });
export const saveActive = v => tx('readwrite', kv => { v ? kv.put(v, 'active') : kv.delete('active'); });
export const saveSession = v => tx('readwrite', (kv, s) => { s.put(v); });
export const deleteSession = id => tx('readwrite', (kv, s) => { s.delete(id); });
// One transaction: either all of it is saved or none of it is.
export const saveFinish = (main, session) => tx('readwrite', (kv, s) => { kv.put(main, 'main'); s.put(session); kv.delete('active'); });
export const replaceAll = (main, sessions, active = null) => tx('readwrite', (kv, s) => {
  kv.put(main, 'main'); active ? kv.put(active, 'active') : kv.delete('active');
  s.clear(); for (const x of sessions) s.put(x);
});
