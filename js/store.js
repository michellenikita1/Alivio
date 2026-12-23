/* Alivio: saves everything on this device (IndexedDB). App updates never touch this data. */
(function () {
  'use strict';
  const DB = 'wildly-db', KEEP = 7;
  let dbp;
  const open = () => dbp || (dbp = new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); };
    r.onerror = () => { dbp = null; no(r.error); };
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((ok, no) => { const tx = db.transaction('kv', mode), rq = fn(tx.objectStore('kv')); tx.oncomplete = () => ok(rq && rq.result); tx.onerror = tx.onabort = () => no(tx.error); });
  };
  const get = k => run('readonly', s => s.get(k)), set = (k, v) => run('readwrite', s => s.put(v, k)), del = k => run('readwrite', s => s.delete(k)), keys = () => run('readonly', s => s.getAllKeys());
  const copies = async () => (await keys()).filter(k => String(k).startsWith('copy-')).sort().reverse();
  async function snapshot(state, tag) {
    await set(`copy-${Logic.localDate()}${tag ? '-' + tag + '-' + Date.now() : ''}`, JSON.parse(JSON.stringify(state)));
    for (const k of (await copies()).slice(KEEP)) await del(k);
  }
  window.Store = { load: () => get('state'), save: s => set('state', JSON.parse(JSON.stringify(s))), get, copies, snapshot };
})();
