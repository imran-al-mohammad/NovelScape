'use strict';
/*
 * NovelScape: store.js
 * Every file is written to this device first (IndexedDB), then copied to Google Drive.
 * So the app works offline, and an expired sign-in never loses anything.
 *
 * Drive layout (scope drive.file: the app sees only files it made itself)
 *   NovelScape/
 *     library.json                   index and reading positions
 *     novels/<Title> (<id>)/
 *       source.<ext>  novel.json  state.json (corrections, picture list)
 *       characters/   panels/
 */
const Store = (() => {
  /* ---------- device ---------- */
  let db;
  const open = () => db || (db = new Promise((ok, no) => { const r = indexedDB.open('novelscape-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(new Error('This browser is blocking storage for this site. Private windows often do.')); }));
  const tx = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(new Error(/quota/i.test(String(t.error)) ? 'This device is out of storage space.' : 'This device could not save the change.')); }); };
  const kv = { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)), keys: p => tx('readonly', s => s.getAllKeys(IDBKeyRange.bound(p, p + '\uffff'))) };
  // One writer at a time, so read-change-write steps cannot interleave.
  let chain = Promise.resolve(); const locked = fn => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

  const LIB = 'library.json', emptyLib = () => ({ v: 2, novels: [], gone: {} });
  const library = async () => (await kv.get('f:' + LIB)) || emptyLib();
  const mutate = fn => locked(async () => { const l = await library(), r = fn(l); await kv.set('f:' + LIB, l); await mark(LIB, 'put'); return r; });
  const mark = async (path, what) => { const d = (await kv.get('dirty')) || {}; d[path] = { what, n: Math.random() }; await kv.set('dirty', d); later(); };
  const write = (path, v) => locked(async () => { await kv.set('f:' + path, v); await mark(path, 'put'); });
  async function read(path) { // device, then Drive
    const v = await kv.get('f:' + path); if (v !== undefined) return v;
    if (!token()) { if (linked()) throw new Error('This is in Google Drive but not on this device yet. Connect Drive to open it.'); return undefined; }
    const b = await driveGet(path); if (!b) return undefined;
    const r = /\.json$/.test(path) ? JSON.parse(await b.text()) : b; await kv.set('f:' + path, r); return r;
  }

  /* ---------- Google sign-in ---------- */
  const SCOPE = 'https://www.googleapis.com/auth/drive.file', ls = { get: k => { try { return JSON.parse(localStorage.getItem('ns.' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('ns.' + k, JSON.stringify(v)); } catch { /* blocked */ } } };
  let tok = null; try { tok = JSON.parse(sessionStorage.getItem('ns.tok')); } catch { /* none */ }
  const token = () => (tok && tok.until > Date.now() ? tok.t : null), linked = () => !!ls.get('linked'), clientId = () => (window.NS_CONFIG && NS_CONFIG.clientId || ls.get('clientId') || '').trim();
  const dropToken = () => { tok = null; try { sessionStorage.removeItem('ns.tok'); } catch { /* same */ } status(); };
  let gis; const loadGis = () => gis || (gis = loadScript_('https://accounts.google.com/gsi/client').catch(e => { gis = null; throw new Error('Google sign-in could not be loaded. Check your connection or ad blocker.'); }));
  /** Must be called from a click: the browser blocks the Google window otherwise. */
  async function connect() {
    if (!clientId()) throw new Error('Add your Google client ID first.');
    await loadGis();
    const r = await new Promise((ok, no) => google.accounts.oauth2.initTokenClient({ client_id: clientId(), scope: SCOPE, callback: ok, error_callback: e => no(new Error(e && e.type === 'popup_failed_to_open' ? 'The browser blocked the Google window. Allow pop-ups for this site and try again.' : 'Google sign-in was closed before it finished.')) }).requestAccessToken({ prompt: '' }));
    if (r.error) throw new Error(r.error === 'access_denied' ? 'Drive access was not granted.' : 'Google refused the sign-in: ' + (r.error_description || r.error));
    if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) throw new Error('Tick the Google Drive box on the Google screen so your books can be saved.');
    tok = { t: r.access_token, until: Date.now() + (r.expires_in - 90) * 1000 }; try { sessionStorage.setItem('ns.tok', JSON.stringify(tok)); } catch { /* memory only */ }
    if (!linked()) { ls.set('linked', 1); await locked(async () => { for (const k of await kv.keys('f:')) await mark(k.slice(2), 'put'); }); }
    status(); await sync();
  }
  function disconnect() { const t = token(); if (t && window.google) google.accounts.oauth2.revoke(t, () => {}); ls.set('linked', 0); folders.clear(); kv.keys('d:').then(ks => ks.forEach(k => kv.del(k))); dropToken(); }

  /* ---------- Drive ---------- */
  class NeedSignIn extends Error {}
  const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files', FOLDER = 'application/vnd.google-apps.folder';
  async function g(url, o = {}) {
    for (let i = 0; ; i++) {
      const t = token(); if (!t) throw new NeedSignIn('Sign in to Google Drive again.');
      let r; try { r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + t } }); } catch { const e = new Error('Google Drive could not be reached.'); e.offline = true; throw e; }
      if (r.ok) return r;
      if (r.status === 401) { dropToken(); throw new NeedSignIn('Sign in to Google Drive again.'); }
      const j = await r.json().catch(() => ({})), why = JSON.stringify(j);
      if (i < 4 && (r.status === 429 || r.status >= 500 || /rateLimitExceeded/i.test(why))) { await new Promise(f => setTimeout(f, 600 * 2 ** i)); continue; }
      const e = new Error(/storageQuotaExceeded/.test(why) ? 'Your Google Drive is full.' : /accessNotConfigured|SERVICE_DISABLED/.test(why) ? 'The Google Drive API is not switched on for your Google Cloud project.' : 'Google Drive: ' + ((j.error && j.error.message) || r.status)); e.status = r.status; throw e;
    }
  }
  const J = { 'Content-Type': 'application/json' }, q1 = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const find = async q => (await (await g(API + '?' + new URLSearchParams({ q: q + ' and trashed=false', fields: 'files(id,name)', orderBy: 'createdTime', pageSize: 10 }))).json()).files[0];
  const folders = new Map();
  function folder(key, q, meta) { if (!folders.has(key)) { const p = (async () => { const f = await find(`mimeType='${FOLDER}' and ${q}`); return (f || await (await g(API + '?fields=id', { method: 'POST', headers: J, body: JSON.stringify({ mimeType: FOLDER, ...meta }) })).json()).id; })(); p.catch(() => folders.delete(key)); folders.set(key, p); } return folders.get(key); }
  const prop = v => `appProperties has { key='ns' and value=${q1(v)} }`;
  const root = () => folder('root', prop('root'), { name: 'NovelScape', appProperties: { ns: 'root' } });
  const sub = async (key, name, parent) => folder(key, `name=${q1(name)} and ${q1(parent)} in parents`, { name, parents: [parent] });
  async function place(path) { // path on the device -> folder id and file name on Drive
    const a = path.split('/'); if (a.length === 1) return [await root(), path];
    const e = (await library()).novels.find(n => n.id === a[0]), book = await folder(a[0], prop('book-' + a[0]), { name: ((e && e.title) || 'Novel').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80) + ' (' + a[0] + ')', appProperties: { ns: 'book-' + a[0] }, parents: [await sub('novels', 'novels', await root())] });
    return a.length === 2 ? [book, a[1]] : [await sub(a[0] + '/' + a[1], a[1], book), a[2]];
  }
  async function driveId(path) { const k = 'd:' + path, id = await kv.get(k); if (id) return id; const [p, n] = await place(path), f = await find(`name=${q1(n)} and ${q1(p)} in parents`); if (f) await kv.set(k, f.id); return f && f.id; }
  async function driveGet(path) { const id = await driveId(path); if (!id) return null; try { return await (await g(API + '/' + id + '?alt=media')).blob(); } catch (e) { if (e.status === 404) { await kv.del('d:' + path); return null; } throw e; } }
  async function drivePut(path, v) {
    const blob = v instanceof Blob ? v : new Blob([JSON.stringify(v)], { type: 'application/json' }); let id = await driveId(path);
    const start = async () => { const [p, n] = await place(path); return g(UP + (id ? '/' + id : '') + '?uploadType=resumable&fields=id', { method: id ? 'PATCH' : 'POST', headers: { ...J, 'X-Upload-Content-Type': blob.type || 'application/octet-stream' }, body: JSON.stringify(id ? {} : { name: n, parents: [p] }) }); };
    let r; try { r = await start(); } catch (e) { if (e.status !== 404 || !id) throw e; id = null; await kv.del('d:' + path); folders.clear(); r = await start(); }
    const to = r.headers.get('Location'); const f = await (await g(to, { method: 'PUT', body: blob })).json(); await kv.set('d:' + path, f.id);
  }
  async function driveTrash(path) { // a file, or a whole book when the path is just its id
    if (/^[\da-f]{8}$/.test(path)) { const f = await find(`mimeType='${FOLDER}' and ${prop('book-' + path)}`); if (f) await g(API + '/' + f.id, { method: 'PATCH', headers: J, body: '{"trashed":true}' }); for (const k of await kv.keys('d:' + path + '/')) await kv.del(k); return; }
    const id = await driveId(path); if (id) { try { await g(API + '/' + id, { method: 'PATCH', headers: J, body: '{"trashed":true}' }); } catch (e) { if (e.status !== 404) throw e; } await kv.del('d:' + path); }
  }
  /** Old .doc files and scans: Drive turns them into a Google Doc, we take its text and bin the copy. */
  async function convert(file) {
    if (!token()) throw new Error('This file needs Google Drive to read it (it is a scan or an old Word file). Connect Drive and try again.');
    const r = await g(UP + '?uploadType=resumable&fields=id&ocrLanguage=en', { method: 'POST', headers: { ...J, 'X-Upload-Content-Type': file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : 'application/msword') }, body: JSON.stringify({ name: 'NovelScape temporary', mimeType: 'application/vnd.google-apps.document', parents: [await root()] }) });
    const f = await (await g(r.headers.get('Location'), { method: 'PUT', body: file })).json();
    try { return await (await g(API + '/' + f.id + '/export?mimeType=text/plain')).text(); } finally { g(API + '/' + f.id, { method: 'DELETE' }).catch(() => {}); }
  }

  /* ---------- sync ---------- */
  const COUNTS = ['nat', 'words', 'chapters', 'characters', 'panels', 'files', 'series']; // these change when chapters are added
  function mergeLib(a, b) { // newest of each wins; removals always win
    const out = emptyLib(), m = {}; out.gone = { ...a.gone, ...b.gone };
    for (const n of [...a.novels, ...b.novels]) { if (out.gone[n.id]) continue; const o = m[n.id]; if (!o) { m[n.id] = { ...n }; continue; } if (n.progress && (!o.progress || n.progress.at > o.progress.at)) o.progress = n.progress; o.sat = Math.max(o.sat || 0, n.sat || 0); if ((n.nat || 0) > (o.nat || 0)) for (const k of COUNTS) o[k] = n[k]; }
    out.novels = Object.values(m).sort((x, y) => y.created - x.created); return out;
  }
  let busy = null, again = false, timer, problem = '';
  const later = () => { clearTimeout(timer); if (token()) timer = setTimeout(() => sync().catch(() => {}), 1500); status(); };
  function sync() { if (busy) { again = true; return busy; } busy = (async () => { problem = ''; status(); try { do { again = false; await pass(); } while (again); } catch (e) { if (!(e instanceof NeedSignIn)) problem = e.message; throw e; } finally { busy = null; status(); } })(); return busy; }
  async function pass() {
    if (!token()) throw new NeedSignIn('Sign in to Google Drive again.');
    const b = await driveGet(LIB);
    if (b) { let r; try { r = JSON.parse(await b.text()); } catch { throw new Error('library.json in your NovelScape folder is damaged. Restore an earlier version in Drive.'); }
      await locked(async () => { const mine = await library(), m = mergeLib(mine, r); if (JSON.stringify(m) !== JSON.stringify(mine)) { await kv.set('f:' + LIB, m); for (const id of Object.keys(m.gone)) for (const k of await kv.keys('f:' + id + '/')) await kv.del(k); on.library(); } if (JSON.stringify(m) !== JSON.stringify(r)) await mark(LIB, 'put'); }); }
    for (;;) {
      const d = (await kv.get('dirty')) || {}, ks = Object.keys(d).sort((x, y) => (x === LIB) - (y === LIB)); if (!ks.length) break; // the index goes last
      const p = ks[0], job = d[p]; if (job.what === 'del') await driveTrash(p); else { const v = await kv.get('f:' + p); if (v !== undefined) await drivePut(p, v); }
      await locked(async () => { const now = (await kv.get('dirty')) || {}; if (now[p] && now[p].n === job.n) { delete now[p]; await kv.set('dirty', now); } }); status();
    }
  }
  const on = { library() {}, status() {} };
  async function status() { const n = Object.keys((await kv.get('dirty').catch(() => 0)) || {}).length; on.status({ linked: linked(), online: !!token(), busy: !!busy, waiting: n, problem }); }
  addEventListener('online', () => token() && sync().catch(() => {}));
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && token()) sync().catch(() => {}); else status(); });

  /* ---------- books ---------- */
  return {
    on, status, connect, disconnect, linked, token, clientId, convert, preload: () => { if (linked() && clientId()) loadGis().catch(() => {}); },
    sync: () => sync().catch(() => {}), setClientId: v => ls.set('clientId', v),
    list: async () => (await library()).novels,
    async add(file, ext, novel, fileName) {
      const id = [...crypto.getRandomValues(new Uint8Array(4))].map(x => x.toString(16).padStart(2, '0')).join(''), m = novel.meta;
      const e = { id, title: m.title, author: m.author, format: ext, fileName, words: m.words, chapters: novel.chapters.length, characters: novel.characters.length, panels: novel.stats.panels, created: Date.now(), progress: null, sat: 0 };
      await write(id + '/novel.json', novel); await write(id + '/source.' + ext, new Blob([file], { type: file.type || 'application/octet-stream' })); await mutate(l => { l.novels.unshift(e); }); return e;
    },
    async addSeries(items, novel) {
      const id = [...crypto.getRandomValues(new Uint8Array(4))].map(x => x.toString(16).padStart(2, '0')).join(''), m = novel.meta, at = Date.now(); novel.at = at;
      const e = { id, title: m.title, author: m.author, format: items[0].ext, fileName: items[0].file.name, series: items.map(x => x.file.name.replace(/\.[^.]+$/, '')), files: items.length, words: m.words, chapters: novel.chapters.length, characters: novel.characters.length, panels: novel.stats.panels, created: at, progress: null, sat: at, nat: at };
      await locked(async () => {
        const l = await library(); l.novels.unshift(e); const d = (await kv.get('dirty')) || {}, puts = { [id + '/novel.json']: novel, [LIB]: l };
        items.forEach((x, i) => { const path = id + (i ? '/source-' + (i + 1) : '/source') + '.' + x.ext; puts[path] = new Blob([x.file], { type: x.file.type || 'application/octet-stream' }); });
        for (const p in puts) d[p] = { what: 'put', n: Math.random() };
        await tx('readwrite', o => { for (const p in puts) o.put(puts[p], 'f:' + p); return o.put(d, 'dirty'); });
      }); later(); return e;
    },
    async novel(id) { // chapters may have been added on another device
      const e = (await library()).novels.find(n => n.id === id) || {}, path = id + '/novel.json', v = await kv.get('f:' + path);
      if (v && (e.nat || 0) > (v.at || 0) && token()) { const b = await driveGet(path).catch(() => null), n = b && JSON.parse(await b.text()); if (n && (n.at || 0) > (v.at || 0)) { await kv.set('f:' + path, n); return n; } }
      return v || read(path);
    },
    async saveNovel(id, novel) {
      const at = Date.now(); novel.at = at;
      await locked(async () => {
        const l = await library(), e = l.novels.find(n => n.id === id);
        if (!e) throw new Error('This novel is no longer in the library.');
        e.nat = at;
        const d = (await kv.get('dirty')) || {};
        d[id + '/novel.json'] = { what: 'put', n: Math.random() };
        d[LIB] = { what: 'put', n: Math.random() };
        await tx('readwrite', o => { o.put(novel, 'f:' + id + '/novel.json'); o.put(l, 'f:' + LIB); return o.put(d, 'dirty'); });
      });
      later();
    },
    /** Saves a book that has been given more chapters, with everything that points into it, in one step. */
    async grow(id, file, ext, novel, st, pos) {
      const at = Date.now(), e = (await library()).novels.find(n => n.id === id), k = ((e && e.files) || 1) + 1, src = id + '/source-' + k + '.' + ext, s = JSON.parse(JSON.stringify({ ...st, at })); novel.at = at;
      if (!e) throw new Error('This novel is no longer in the library.');
      await locked(async () => {
        const l = await library(), n = l.novels.find(x => x.id === id); if (!n) throw new Error('This novel is no longer in the library.');
        Object.assign(n, { nat: at, sat: at, files: k, words: novel.meta.words, chapters: novel.chapters.length, characters: novel.characters.length, panels: novel.stats.panels }); if (n.series) n.series.push(file.name.replace(/\.[^.]+$/, '')); if (pos) n.progress = pos;
        const d = (await kv.get('dirty')) || {}, puts = { [id + '/novel.json']: novel, [id + '/state.json']: s, [src]: new Blob([file], { type: file.type || 'application/octet-stream' }), [LIB]: l };
        for (const p in puts) d[p] = { what: 'put', n: Math.random() };
        await tx('readwrite', o => { for (const p in puts) o.put(puts[p], 'f:' + p); return o.put(d, 'dirty'); });
      }); later();
    },
    async state(id) { // a newer copy from another device replaces ours
      const e = (await library()).novels.find(n => n.id === id) || {}; let s = await kv.get('f:' + id + '/state.json');
      if ((e.sat || 0) > ((s && s.at) || 0)) { if (token()) { const b = await driveGet(id + '/state.json').catch(() => null); if (b) { s = JSON.parse(await b.text()); await kv.set('f:' + id + '/state.json', s); } } }
      return s || { at: 0, edits: {}, art: {} };
    },
    async saveState(id, s) { s.at = Date.now(); await write(id + '/state.json', JSON.parse(JSON.stringify(s))); await mutate(l => { const e = l.novels.find(n => n.id === id); if (e) e.sat = s.at; }); },
    progress: (id, p) => mutate(l => { const e = l.novels.find(n => n.id === id); if (e) e.progress = p; }),
    putPicture: (id, path, blob) => write(id + '/' + path, blob),
    picture: (id, path) => read(id + '/' + path).catch(() => undefined),
    dropPicture: (id, path) => locked(async () => { await kv.del('f:' + id + '/' + path); await mark(id + '/' + path, 'del'); }),
    async remove(id) { await mutate(l => { l.novels = l.novels.filter(n => n.id !== id); l.gone[id] = Date.now(); }); await locked(async () => { for (const k of await kv.keys('f:' + id + '/')) await kv.del(k); const d = (await kv.get('dirty')) || {}; for (const k in d) if (k.startsWith(id + '/')) delete d[k]; await kv.set('dirty', d); await mark(id, 'del'); }); }
  };
})();
