/*
 * NovelScape: app.js
 * Screens: library, processing, reader, cast, credits, settings, export.
 */
(() => {
'use strict';
const PACK = window.NS_PACKAGE || null; // an exported book that carries its own data
const app = document.getElementById('app');

function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const k in props || {}) { const v = props[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') Object.assign(e.style, v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
/* _text_ in the stored prose is emphasis */
function prose(x) { return x.split(/(?<![\p{L}\d])_([^_]+)_(?![\p{L}\d])/u).map((s, i) => i % 2 ? h('em', null, s) : s); }
const local = { get(k, d) { try { const v = localStorage.getItem('ns.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('ns.' + k, JSON.stringify(v)); } catch { /* private mode */ } }, del(k) { try { localStorage.removeItem('ns.' + k); } catch { /* same */ } } };

let toastT; function toast(m) { document.querySelector('.toast')?.remove(); const t = h('div.toast', { role: 'status' }, m); (document.querySelector('dialog[open]') || document.body).append(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 4200); }

/* ---------- preferences ---------- */
const prefs = Object.assign({ mode: 'scroll', size: 17, art: true, webtoon: false }, local.get('prefs', {}));
function applyPrefs() { document.documentElement.style.setProperty('--size', prefs.size + 'px'); local.set('prefs', prefs); }
applyPrefs();

/* ---------- dialogs ---------- */
function sheet(title, body, mid) {
  const back = document.activeElement, d = h(mid ? 'dialog.mid' : 'dialog', { 'aria-label': title }, h('div.top', null, h('h2', null, title), h('button.label', { onclick: () => d.close(), style: { minHeight: '44px' } }, 'Close')), h('div.pad', null, body));
  d.addEventListener('close', () => { d.remove(); back?.focus?.({ preventScroll: true }); }); d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
function confirmBox(title, text, yes, fn) { const d = sheet(title, [h('p', { style: { marginBottom: '20px' } }, text), h('div.row', null, h('button.btn', { onclick: () => { d.close(); fn(); } }, yes), h('button.btn.ghost', { onclick: () => d.close() }, 'Keep it'))], true); }

/* ---------- navigation ---------- */
let leave = () => {};
function go(view, arg, replace) { try { history[replace ? 'replaceState' : 'pushState']({ view, arg }, ''); } catch { /* sandbox */ } show(view, arg); }
addEventListener('popstate', e => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const s = e.state || { view: 'home' }; show(s.view === 'proc' ? 'home' : s.view, s.arg); });
function show(view, arg) { leave(); leave = () => {}; app.replaceChildren(); scrollTo(0, 0); ({ home, read: openBook })[view](arg); }
const bar = (...kids) => h('header.bar', null, h('div.in', null, kids));

/* ---------- library ---------- */
const HEROES = [{ k: 'clash', w: 'sword', e: 'sea', n: 1, r: 'rain', s: 4242 }, { k: 'run', e: 'city', n: 1, r: 'rain', s: 77 }];
const HERO_CAST = [{ gender: 'f', seed: 3, traits: { hair: 'dark', style: 'long', wear: 'coat', scar: 1 } }, { gender: 'm', seed: 9, traits: { beard: 'full', hair: 'grey', wear: 'coat', build: 'broad' } }];
let installEvt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; document.querySelectorAll('.install').forEach(b => b.hidden = false); });
const installBtn = () => h('button.btn.ghost.install', { hidden: !installEvt, onclick: async () => { const e = installEvt; installEvt = null; e?.prompt(); document.querySelectorAll('.install').forEach(b => b.hidden = true); } }, 'Install app');


/* Drive status, shown in the bar. Work is always safe on the device; this says whether Drive has it too. */
let sync = { linked: false }; const syncBtns = new Set();
function syncLabel() { return !sync.linked ? 'Connect Drive' : !sync.online ? (sync.waiting ? 'Reconnect Drive' : 'Drive paused') : sync.problem ? 'Drive problem' : sync.busy || sync.waiting ? 'Saving to Drive' : 'Saved to Drive'; }
function syncButton() { const b = h('button.label.sync', { onclick: () => !sync.linked || !sync.online ? driveConnect() : sync.problem ? toast(sync.problem) : Store.sync() }, syncLabel()); syncBtns.add(b); return b; }
if (!PACK) Store.on.status = s => { sync = s; for (const b of syncBtns) if (b.isConnected) b.textContent = syncLabel(); };
async function driveConnect() {
  if (!Store.clientId()) return clientIdSheet();
  try { await Store.connect(); toast('Connected. Your books are saved in the NovelScape folder in your Drive.'); if (document.querySelector('.shelf-box')) show('home'); } catch (e) { toast(e.message); }
}
function clientIdSheet() {
  const f = h('input', { id: 'g-id', placeholder: '1234-abc.apps.googleusercontent.com', autocomplete: 'off', spellcheck: false }), err = h('p.err', { role: 'alert' });
  const d = sheet('Connect Google Drive', h('form', { onsubmit: e => { e.preventDefault(); const v = f.value.trim(); if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) { err.textContent = 'A client ID ends with .apps.googleusercontent.com.'; return; } Store.setClientId(v); d.close(); toast('Saved. Press Connect Drive to sign in.'); Store.status(); } }, h('p.note', { style: { marginBottom: '20px' } }, 'This site needs a Google client ID once, so Google knows which site is asking. README.md, part 2, shows how to get one. To set it for every device, put it in js/config.js.'), h('div.field', null, h('label.label', { htmlFor: 'g-id' }, 'Google client ID'), f), err, h('button.btn', { type: 'submit' }, 'Save')), true);
}

async function home() {
  const file = h('input', { type: 'file', accept: '.pdf,.txt,.doc,.docx,.epub,.md,.markdown', multiple: true, hidden: true, onchange: () => file.files.length && start([...file.files]) });
  let into = null; const extra = h('input', { type: 'file', accept: file.accept, hidden: true, onchange: () => extra.files[0] && into && addChapters(into, extra.files[0]) });
  const cv = h('canvas', { width: 1680, height: 840, role: 'img', 'aria-label': 'Ink sketch of two figures crossing swords in the rain' });
  const over = h('div.wrap.over'), shelf = h('div.shelf-box'), pick = () => file.click(), start = files => pictureChoice(() => files.length > 1 ? processSeries(files) : process(files[0]));
  const drop = h('div.drop', null, h('h2', null, 'Add a novel or series'), h('p.soft', null, 'Choose one book, or choose several volumes to put them together as one series with a shared cast. PDF, EPUB, DOCX, DOC, TXT or Markdown, up to 50 MB each. Add books you have the right to use. The book is kept on this device and, once you connect it, in your own Google Drive.'), h('button.btn', { onclick: pick }, 'Choose files'));
  for (const t of ['dragover', 'dragenter']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over-it'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over-it')); drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over-it'); if (e.dataTransfer.files.length) start([...e.dataTransfer.files]); });
  app.append(bar(h('span.mark.grow', null, 'NovelScape'), installBtn(), syncButton(), h('button.label', { onclick: settings }, 'Settings')), h('main', null, h('section.hero', null, cv, over), h('div.wrap', null, shelf, h('div.sect', null, drop), file, extra)));
  Sketch.panel(cv, HEROES[0], i => HERO_CAST[i]);
  const paint = list => {
    const cur = list.slice().sort((a, b) => ((b.progress && b.progress.at) || b.created) - ((a.progress && a.progress.at) || a.created))[0];
    over.replaceChildren(...(cur ? [h('h1', null, cur.title), h('p.soft', null, [cur.author, cur.progress ? Math.round(cur.progress.p * 100) + '% read' : 'Not started'].filter(Boolean).join(', ')), h('button.btn', { onclick: () => go('read', cur.id) }, cur.progress ? 'Continue reading' : 'Start reading')]
      : [h('h1', null, 'Read it like you are watching it'), h('p.soft', null, 'Dialogue gets a face and a name. Fights become illustrated panels. The rest stays a novel.'), h('button.btn', { onclick: pick }, 'Add your first novel')]));
    shelf.replaceChildren(...(list.length ? [h('section.sect', null, h('h2', null, 'Library'), h('ul.shelf', null, list.map(n => h('li', null,
      h('button.open', { onclick: () => go('read', n.id) }, h('h2', null, n.title), h('p.soft', null, [n.author, n.series && n.series.length > 1 ? n.series.length + ' books in one series' : null, n.chapters + (n.chapters === 1 ? ' chapter' : ' chapters'), n.characters + ' characters', n.panels ? n.panels + ' panels' : ''].filter(Boolean).join(', '))),
      h('div.row', null, h('button.btn.ghost.small', { 'aria-label': 'Add chapters to ' + n.title, onclick: () => { into = n; extra.value = ''; extra.click(); } }, 'Add chapters'), h('button.btn.ghost.small', { 'aria-label': 'Remove ' + n.title, onclick: () => confirmBox('Remove this novel?', n.title + ' is removed from this device.' + (sync.linked ? ' Its folder moves to your Google Drive bin, where you can restore it.' : ''), 'Remove', async () => { try { await Store.remove(n.id); local.del('pos.' + n.id); show('home'); } catch (e) { toast(e.message); } }) }, 'Remove')),
      n.progress && h('i', { style: { width: n.progress.p * 100 + '%' } })))))] : []));
  };
  const load = async () => { try { paint(await Store.list()); } catch (e) { over.replaceChildren(h('h1', null, 'NovelScape'), h('p', { role: 'alert' }, e.message)); } };
  Store.on.library = load; leave = () => { Store.on.library = () => {}; }; await load(); Store.status();
}

/* ---------- processing ---------- */
function stage(title) {
  const names = ['Read the text', 'Find chapters, dialogue, cast and action', 'Save the book', 'Draw the cast'], li = names.map(n => h('li', null, h('span', null, n), h('b', null, ''))), strip = h('div.cast-strip'), foot = h('div');
  app.replaceChildren(bar(h('button.label', { onclick: () => go('home', null, true) }, 'Library')), h('main.wrap.proc', null, h('div', null, h('h1', null, title), h('p.soft', { style: { marginTop: '20px' } }, 'Keep this page open until the cast is drawn.')), h('ul.steps', { 'aria-live': 'polite' }, li), foot, strip)); scrollTo(0, 0);
  let at = 0; return { strip, foot, set(i, t) { for (; at < i; at++) { li[at].className = 'ok'; li[at].lastChild.textContent = 'Done'; } if (li[i]) { li[i].className = 'on'; li[i].lastChild.textContent = t || 'Working'; } }, fail(e, again) { li[at].className = 'bad'; li[at].lastChild.textContent = 'Stopped'; foot.replaceChildren(h('p', { role: 'alert', style: { marginBottom: '20px' } }, e.message), h('div.row', null, again && h('button.btn', { onclick: again }, 'Try again'), h('button.btn.ghost', { onclick: () => go('home', null, true) }, 'Back to library'))); } };
}
async function readFile(file, s, cast) {
  const ext = ((/\.(\w+)$/.exec(file.name) || [])[1] || '').toLowerCase();
  if (!/^(pdf|txt|docx?|epub|md|markdown)$/.test(ext)) throw new Error('NovelScape reads PDF, EPUB, DOCX, DOC, TXT and Markdown files.');
  if (file.size > 50 * 1048576) throw new Error('This file is over the 50 MB limit.');
  s.set(0, 'Working'); let t = await extractFile(file, ext, p => s.set(0, 'Page ' + Math.round(p * 100) + '%'));
  if (!t) { s.set(0, 'Converting in Drive'); t = { text: await Store.convert(file) }; }
  if (t.text.replace(/\s/g, '').length < 200) throw new Error('No readable text was found in this file.');
  s.set(1); await new Promise(f => setTimeout(f, 40));
  const novel = parseNovel_(t.text, { title: t.title, author: t.author, credits: t.credits, fileName: file.name, cast });
  if (!novel.chapters.length) throw new Error('This file has no reading text after the front matter was removed.');
  return { ext, novel };
}
/* More chapters for a book in the library. The reader's place, corrections and pictures stay with it. */
async function addChapters(entry, file) {
  try { history.pushState({ view: 'proc' }, ''); } catch { /* sandbox */ } leave(); leave = () => {};
  const id = entry.id, s = stage(entry.title), here = () => s.foot.isConnected;
  try {
    if (Store.token()) await Store.sync();
    const old = await Store.novel(id); if (!old) throw new Error('The text of this novel is not on this device or in Drive yet.');
    const st = await Store.state(id), edits = fixEdits(st.edits), hints = old.characters.map((c, i) => ({ ...c, aliases: [...new Set([...(Object.prototype.hasOwnProperty.call(edits.aliases, i) ? edits.aliases[i] : c.aliases || []), ...(edits.names[i] ? [edits.names[i]] : [])])] }));
    const { ext, novel: more } = await readFile(file, s, hints);
    if (entry.series) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'New volume'; let part = base, suffix = 2;
      while (entry.series.indexOf(part) >= 0) part = base + ' (' + suffix++ + ')';
      more.chapters.forEach(ch => { ch.part = [part, ch.part].filter((x, i, a) => x && a.indexOf(x) === i).join(', '); });
    }
    let how = 'both', r = nsAddChapters_(old, more, how);
    if (r.clash.length) {
      how = await clashChoice(s, r.clash); if (!how) return;
      r = nsAddChapters_(old, more, how);
    }
    if (!here()) return; // the reader left while the file was read
    if (!r.added && !r.replaced) { toast('Nothing to add. These chapters are already in the book.'); return go('home', null, true); }
    s.set(2); const cur = (await Store.list()).find(n => n.id === id); if (!cur) throw new Error('This novel is no longer in the library.');
    const art = { p: {}, a: {}, ...st.art }, old_ = [], move = o => { const out = {}; for (const k in o) { const [c, b] = k.split('-'), n = r.map[c]; if (n >= 0) out[n + '-' + b] = o[k]; else if (o[k] && o[k].f) old_.push(o[k].f); } return out; };
    edits.speakers = move(edits.speakers); edits.notes = move(edits.notes); art.a = move(art.a); art.w = move(art.w || {});
    const proof = st.proof && st.proof.pending ? { pending: st.proof.pending.flatMap(x => { const [c, b, q] = x.id.split('/'), n = r.map[c], id_ = n + '/' + b + '/' + q; return n >= 0 && proofTarget(r.novel, id_) ? [{ ...x, id: id_ }] : []; }) } : null;
    const mine = local.get('pos.' + id), last = mine && (!cur.progress || mine.at >= cur.progress.at) ? mine : cur.progress, pos = last && movePos(last, old, r);
    await Store.grow(id, file, ext, r.novel, { edits, art, proof: proof && proof.pending.length ? proof : null }, pos); if (pos) local.set('pos.' + id, pos);
    for (const f of old_) await Store.dropPicture(id, f);
    s.set(4); await setBook(id, r.novel, await Store.state(id), (await Store.list()).find(n => n.id === id));
    const say = (n, w) => n ? n + (n === 1 ? ' chapter ' : ' chapters ') + w : ''; if (!here()) return;
    s.foot.replaceChildren(h('p', { role: 'status', style: { marginBottom: '20px' } }, [say(r.added, 'added'), say(r.replaced, 'replaced'), say(r.same + (how === 'old' ? r.clash.length : 0), 'already there')].filter(Boolean).join(', ') + '. The book now has ' + r.novel.chapters.length + ' chapters.'), h('div.row', null, h('button.btn', { onclick: () => go('read', id, true) }, pos ? 'Continue reading' : 'Start reading'), h('button.btn.ghost', { onclick: () => go('home', null, true) }, 'Library')));
  } catch (e) { s.fail(e, () => addChapters(entry, file)); }
}
/** The same place in the longer book. */
function movePos(pos, old, r) {
  const N = r.novel.chapters, ci = Math.min(pos.c, old.chapters.length - 1), to = r.map[ci]; let c = to, b = pos.b;
  if (to < 0) { const t = nsChapNo_(old.chapters[ci].title), i = N.findIndex(x => { const k = nsChapNo_(x.title); return t ? k && k.n === t.n : x.title === old.chapters[ci].title; }); c = Math.max(0, i); b = 0; }
  const total = N.reduce((a, x) => a + x.chars, 0) || 1, size = x => x.x ? x.x.length : (x.s || []).reduce((a, q) => a + q[1].length, 0);
  const before = N.slice(0, c).reduce((a, x) => a + x.chars, 0) + N[c].blocks.slice(0, b).reduce((a, x) => a + size(x), 0); return { c, b, p: before / total, at: Date.now() };
}
function clashChoice(s, titles) {
  return new Promise(ok => {
    const n = titles.length, some = titles.slice(0, 3).join(', ') + (n > 3 ? ' and ' + (n - 3) + ' more' : ''), pick = (v, t, kind) => h(kind || 'button.btn.ghost', { onclick: () => { s.foot.replaceChildren(); ok(v); } }, t);
    s.foot.replaceChildren(h('p', { role: 'status', style: { marginBottom: '20px' } }, (n === 1 ? 'One chapter is' : n + ' chapters are') + ' already in this book with different text: ' + some + '. Which text should the book use? Replacing also removes your speaker corrections and panel pictures in ' + (n === 1 ? 'that chapter.' : 'those chapters.')),
      h('div.row', null, pick('new', 'Use the new text', 'button.btn'), pick('old', 'Keep the old text'), pick('both', 'Keep both'), h('button.btn.ghost', { onclick: () => { ok(null); go('home', null, true); } }, 'Cancel')));
  });
}
async function process(file) {
  try { history.pushState({ view: 'proc' }, ''); } catch { /* sandbox */ } leave(); leave = () => {};
  const s = stage(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
  try {
    const { ext, novel } = await readFile(file, s);
    s.set(2); const e = await Store.add(file, ext, novel, file.name); s.set(3);
    await setBook(e.id, novel, await Store.state(e.id), e); await drawCast(s);
  } catch (e) { s.fail(e, () => process(file)); }
}
async function processSeries(files) {
  files = files.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  try { history.pushState({ view: 'proc' }, ''); } catch { /* sandbox */ } leave(); leave = () => {};
  const s = stage('Series: ' + files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
  try {
    let novel = null, titleCounts = Object.create(null), sources = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i], parsed = await readFile(file, s, novel ? novel.characters : undefined), more = parsed.novel;
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const label = (more.meta.title || base || 'Volume ' + (i + 1)).trim();
      titleCounts[label] = (titleCounts[label] || 0) + 1;
      const part = titleCounts[label] > 1 ? label + ' (' + titleCounts[label] + ')' : label;
      more.chapters.forEach(ch => { ch.part = [part, ch.part].filter((x, i, a) => x && a.indexOf(x) === i).join(', '); });
      if (!novel) novel = more;
      else novel = nsAddChapters_(novel, more, 'both').novel;
      sources.push({ file, ext: parsed.ext });
    }
    s.set(2); const entry = await Store.addSeries(sources, novel); s.set(3);
    await setBook(entry.id, novel, await Store.state(entry.id), entry); await drawCast(s);
  } catch (e) { s.fail(e, () => processSeries(files)); }
}
const CAST_LIMIT = 12;
async function drawCast(s) {
  const n = B.novel, id = B.id, all = cast(), main = all.filter(p => p.lines > 1 || p.look).slice(0, CAST_LIMIT), gone = () => !s.strip.isConnected;
  s.foot.replaceChildren(h('p', { style: { marginBottom: '20px' } }, `${n.chapters.length} ${n.chapters.length === 1 ? 'chapter' : 'chapters'}, ${n.stats.dialogue} lines of dialogue, ${n.characters.length} characters, ${n.stats.scenes} ${n.stats.scenes === 1 ? 'action scene' : 'action scenes'}.`), h('div.row', null, h('button.btn', { onclick: () => go('read', id, true) }, 'Start reading'), h('button.btn.ghost', { onclick: () => { go('read', id, true); bookReady.then(castSheet); } }, 'Review the cast')));
  s.strip.append(...(main.length ? main : all.slice(0, CAST_LIMIT)).map(p => h('div', null, faceImg(p), h('span', null, p.name))));
  if (!Art.on() || !main.length) { s.set(4); return; }
  let done = 0; s.set(3, '0 of ' + main.length);
  await Promise.all(main.slice().reverse().map(p => drawFace(p).catch(() => {}).then(() => { if (!gone()) s.set(3, ++done + ' of ' + main.length); })));
  if (!gone()) { if (Art.halted()) { s.set(3, 'Stopped'); toast(Art.halted()); } else s.set(4); }
}

/* ---------- choosing how pictures are drawn ---------- */
function pictureChoice(next) { if (Art.get().engine) return next(); pictureSheet(next); }
function pictureSheet(next) {
  const c = Art.get(); let pick = c.engine || 'cloud';
  const key = h('input', { id: 'a-key', type: 'password', value: c.key, autocomplete: 'off', placeholder: 'Paste your key' }), model = h('input', { id: 'a-model', value: c.model, spellcheck: false }), err = h('p.err', { role: 'alert' });
  const url = h('input', { id: 'a-url', value: c.url, inputMode: 'url', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, placeholder: 'novelscape.your-name.workers.dev' }), pass = h('input', { id: 'a-pass', type: 'password', value: c.pass, autocomplete: 'off' }), use = h('button.btn', { type: 'submit' }, 'Use this');
  const share = h('select', { id: 'a-share' }, [[1, '1: most detail'], [2, '2: half the allowance'], [4, '4: a quarter of the allowance']].map(([v, t]) => h('option', { value: String(v), selected: v === c.share }, t)));
  const gem = h('div', { style: { padding: '20px 0 0' } }, h('div.field', null, h('label.label', { htmlFor: 'a-key' }, 'Gemini API key'), key), h('div.field', null, h('label.label', { htmlFor: 'a-model' }, 'Model'), model), h('p.note', null, 'Get a key at ', h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'aistudio.google.com/apikey'), '. Billing must be on. The key stays in this browser.'));
  const cf = h('div', { style: { padding: '20px 0 0' } }, h('div.field', null, h('label.label', { htmlFor: 'a-url' }, 'Worker address'), url), h('div.field', null, h('label.label', { htmlFor: 'a-pass' }, 'Worker password'), pass), h('div.field', null, h('label.label', { htmlFor: 'a-share' }, 'Fight panels per request'), share), h('p.note', null, 'Two or four panels are drawn together and cut apart, which uses a half or about a quarter of the allowance. Four have less detail. New portraits are drawn four at a time unless you choose one.'), h('p.note', null, 'README.md, part 3, shows how to set up the Worker once. Both stay in this browser.'));
  const fit = () => { gem.hidden = pick !== 'gemini'; cf.hidden = pick !== 'cloud'; err.textContent = ''; }; fit();
  const opt = (v, t, d) => h('label.opt', null, h('input', { type: 'radio', name: 'engine', value: v, checked: v === pick, onchange: () => { pick = v; fit(); } }), h('span', null, h('b', null, t), h('span', null, d)));
  const submit = async e => {
    e.preventDefault(); if (use.disabled) return; err.textContent = '';
    if (pick === 'gemini' && !key.value.trim()) { err.textContent = 'Paste a Gemini API key, or choose another option.'; return; }
    const v = { engine: pick, share: +share.value, key: key.value.trim(), model: model.value.trim() || 'gemini-nano-banana-2.1' };
    if (pick === 'cloud') {
      let a = url.value.trim().replace(/\/+$/, ''); const w = pass.value.trim(); if (a && !/^https?:\/\//i.test(a)) a = 'https://' + a;
      if (!a || !w) { err.textContent = 'Enter the Worker address and password, or choose another option.'; return; }
      use.disabled = true; use.textContent = 'Checking'; let bad = ''; try { await Art.test(a, w); } catch (x) { bad = x.message; } use.disabled = false; use.textContent = 'Use this';
      if (!d.open || pick !== 'cloud') return; // closed, or another option chosen, while checking
      if (bad) { err.textContent = bad; return; } v.url = a; v.pass = w;
    }
    if (pick === 'comic' && !Comic.ready()) { use.disabled = true; use.textContent = 'Loading'; const ok = await Comic.load(); use.disabled = false; use.textContent = 'Use this'; if (!d.open || pick !== 'comic') return; if (!ok) { err.textContent = 'The characters could not be loaded. Check your connection and try again.'; return; } }
    Art.set(v); d.close(); next ? next() : (R && repaint());
  };
  const d = sheet('How should pictures be drawn?', h('form', { onsubmit: submit },
    opt('cloud', 'Cloudflare, free every day', 'Your own Cloudflare Worker draws about 90 requests a day at no cost, with up to 4 pictures in each. Follows the description and uses the portraits, so faces stay similar.'), opt('gemini', 'Google Gemini, paid', 'Follows the book closely and keeps faces the same between panels. Google charges your key for each picture, about 3 to 4 US cents.'), opt('comic', 'Comic cast, on this device', 'Everyone gets a ready-drawn cartoon character whose face changes with what they say. Free, unlimited and offline after a 3 MB download. It matches hair, age and glasses roughly, not the exact description.'), opt('sketch', 'Built-in sketches', 'Simple drawings made on this device. They show the kind of action, not the details in the text.'),
    cf, gem, h('p.note', { style: { margin: '20px 0' } }, 'With the first two, descriptions and short passages from the book are sent to that service. Panels are drawn only as you reach them.'), err, use), true);
}

/* ---------- book ---------- */
let B = null, bookReady = Promise.resolve();
const faces = new Map();
const person = id => { if (id == null || !B) return null; let i = id, n = 0; while (B.edits.merge[i] != null && n++ < 20) i = B.edits.merge[i]; const c = B.novel.characters[i]; if (!c) return null; const own = B.edits.looks[i], name = B.edits.names[i] || c.name, aliases = Object.prototype.hasOwnProperty.call(B.edits.aliases, i) ? B.edits.aliases[i] : c.aliases || []; return { ...c, name, aliases: [...new Set([...aliases, ...(B.edits.names[i] ? [B.edits.names[i]] : [])])].filter(a => a !== name), look: own || c.look, traits: own ? nsTraits_(c, [own]) : c.traits, seed: c.seed + (B.edits.seeds[i] || 0) * 7919 }; };
const cast = () => { const t = {}; B.novel.chapters.forEach((c, ci) => c.blocks.forEach((b, bi) => { if (b.t === 'd') { const p = person(speaker(b, ci, bi)); if (p) t[p.id] = (t[p.id] || 0) + 1; } })); return B.novel.characters.filter(c => B.edits.merge[c.id] == null).map(c => ({ ...person(c.id), lines: t[c.id] || 0 })).sort((a, b) => b.lines - a.lines || b.mentions - a.mentions); };
const speaker = (b, ci, bi) => { const k = ci + '-' + bi; return k in B.edits.speakers ? B.edits.speakers[k] : b.c; };
/* Portraits. B.art.p[id] = {f: file, up: true when the reader added it} */
const comic = () => !PACK && Art.get().engine === 'comic' && Comic.ready();
let parts = { key: '', map: {} }; // who plays whom
function role(id) {
  const key = JSON.stringify([B.id, B.novel.characters.length, B.edits.merge, B.edits.seeds, B.edits.looks]);
  if (parts.key !== key) parts = { key, map: Comic.assign(B.novel.characters.filter(c => B.edits.merge[c.id] == null).map(c => ({ ...person(c.id), seed: c.seed })), i => B.edits.seeds[i] || 0) };
  return parts.map[id];
}
const comicPanel = (cv, g) => { const who = i => { const p = person(i); return p ? role(p.id) : null; }; Comic.panel(cv, g, who(g.a), who(g.b)); };
function face(p, mood) {
  if (comic() && !B.art.p[p.id]) { const id = role(p.id), k = 'comic:' + id + ':' + (mood || ''); if (!faces.has(k)) { const cv = h('canvas', { width: 224, height: 224 }); Comic.portrait(cv, id, mood || undefined); faces.set(k, cv.toDataURL('image/png')); } return faces.get(k); }
  const a = B.art.p[p.id], key = a ? a.f : p.id + ':' + p.seed + JSON.stringify(p.traits); if (faces.has(key)) return faces.get(key);
  if (a) { const id = B.id; if (PACK) return PACK.pics[a.f]; Store.picture(id, a.f).then(b => { if (b && B && B.id === id) { faces.set(key, URL.createObjectURL(b)); showFace(p.id); } }); }
  const cv = h('canvas', { width: 336, height: 336 }); Sketch.portrait(cv, p, true); const url = cv.toDataURL('image/png'); if (!a) faces.set(key, url); return url;
}
const showFace = id => { const p = person(id); if (p) document.querySelectorAll(`img[data-p="${id}"]`).forEach(i => i.src = face(p, +i.dataset.m)); };
const faceImg = (p, mood) => h('img', { src: face(p, mood), alt: '', 'data-p': p.id, 'data-m': mood || null });
const picture = p => { const a = B.art.p[p.id], id = B.id; return a ? () => Store.picture(id, a.f) : null; };
async function setFace(id, pid, blob, up) { // also used when the reader has moved on to another book
  const f = 'characters/' + pid + '-' + Date.now().toString(36) + '.jpg'; await Store.putPicture(id, f, blob);
  const same = B && B.id === id, st = same ? null : await Store.state(id), art = same ? B.art : (st.art = { p: {}, a: {}, ...st.art }), old = art.p[pid]; if (old && old.up && !up) return Store.dropPicture(id, f);
  art.p[pid] = { f, up: !!up }; if (old) Store.dropPicture(id, old.f); if (same) { faces.set(f, URL.createObjectURL(blob)); showFace(pid); await saveState(); } else await Store.saveState(id, st);
}
async function drawFace(p) { const id = B.id; await setFace(id, p.id, await Art.want({ type: 'portrait', person: p })); }
async function clearFace(pid) { const a = B.art.p[pid]; if (!a) return; delete B.art.p[pid]; await Store.dropPicture(B.id, a.f); showFace(pid); await saveState(); }
const saveState = () => PACK ? Promise.resolve() : Store.saveState(B.id, { edits: B.edits, art: B.art, proof: B.proof || null }).catch(e => toast(e.message));
const saveEdits = saveState;
const fixEdits = e => ({ names: {}, aliases: {}, merge: {}, speakers: {}, seeds: {}, looks: {}, notes: {}, ...e });
async function setBook(id, novel, st, entry) {
  if (!PACK && Art.get().engine === 'comic') await Comic.load(); // sketches are used if this fails
  for (const u of faces.values()) if (/^blob:/.test(u)) URL.revokeObjectURL(u); faces.clear();
  B = { id, novel, edits: fixEdits(st.edits), art: { p: {}, a: {}, w: {}, ...st.art }, proof: st.proof || null, total: novel.chapters.reduce((a, c) => a + c.chars, 0) || 1 };
  let acc = 0; B.start = novel.chapters.map(c => { const a = acc; acc += c.chars; return a; });
  const here = PACK ? null : local.get('pos.' + id), srv = entry && entry.progress; B.pos = here && (!srv || here.at >= srv.at) ? here : srv || { c: 0, b: 0, p: 0 };
}

function openBook(id) { let ok; bookReady = new Promise(f => ok = f); return loadBook(id).then(ok, e => { app.replaceChildren(bar(h('button.label', { onclick: () => go('home') }, 'Library'), h('span.grow'), syncButton()), h('main.wrap.proc', null, h('p', { role: 'alert' }, e.message))); Store.status(); }); }
async function loadBook(id) {
  if (PACK) await setBook(id, PACK.novel, PACK.state);
  else {
    app.append(h('main.wrap.proc', null, h('p.soft', null, 'Opening the book')));
    const entry = (await Store.list()).find(n => n.id === id); if (!entry) throw new Error('This novel is no longer in the library.');
    const novel = await Store.novel(id); if (!novel) throw new Error('The text of this novel is not on this device or in Drive yet. If you added it on another device, open NovelScape there so it can finish saving.');
    await setBook(id, novel, await Store.state(id), entry);
  }
  reader();
}

/* ---------- reader ---------- */
let R = null;
function reader() {
  const main = h('main.book'), meter = h('div.meter'), now = h('span.now.grow.label.soft.hide-s');
  const b = bar(!PACK && h('button.label', { onclick: () => go('home') }, 'Library'), h('span.mark.hide-s', { style: { fontSize: '20px' } }, B.novel.meta.title.length > 28 ? '' : B.novel.meta.title), now, h('nav.tabs', { style: { marginLeft: 'auto' } }, h('button.label', { onclick: chapterSheet }, 'Chapters'), h('button.label', { onclick: castSheet }, 'Cast'), h('button.label', { onclick: creditSheet }, 'Credits'), h('button.label', { 'aria-pressed': String(prefs.webtoon), onclick: () => { prefs.webtoon = !prefs.webtoon; applyPrefs(); repaint(); } }, prefs.webtoon ? 'Novel' : 'Webtoon'), h('button.label', { onclick: settings }, 'Aa')));
  b.append(meter); app.replaceChildren(b, main); R = { main, meter, now, last: -1, first: 0, quiet: true };
  // Cloudflare draws the next panels of the same scene in one request with the first.
  const ahead = () => !PACK && Art.on() && Art.get().engine === 'cloud' ? Art.get().share : 1;
  const art = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const all = [...e.target.closest('.fight').querySelectorAll('.art')]; for (const box of all.slice(all.indexOf(e.target), all.indexOf(e.target) + ahead())) if (!box.asked) { box.asked = true; art.unobserve(box); drawPanel(box); } } }), { rootMargin: '700px 0px' });
  const more = new IntersectionObserver(es => { if (prefs.mode === 'scroll' && es.some(e => e.isIntersecting)) grow(); }, { rootMargin: '1600px 0px' });
  R.art = art; R.more = more;
  let raf = 0; const onS = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; track(); }); }; addEventListener('scroll', onS, { passive: true });
  leave = () => { track(true); removeEventListener('scroll', onS); art.disconnect(); more.disconnect(); R = null; };
  jump(B.pos.c, B.pos.b);
}
function repaint() { if (R) jump(B.pos.c, B.pos.b); }
function jump(c, b) {
  c = Math.max(0, Math.min(B.novel.chapters.length - 1, c || 0)); R.quiet = true; R.more.disconnect(); R.main.replaceChildren(); R.first = c; R.last = c - 1;
  if (c > 0 && prefs.mode === 'scroll') R.main.append(h('div.chap', null, h('div.next', null, h('button.btn.ghost', { onclick: () => jump(c - 1, 0) }, 'Previous chapter'))));
  grow(); scrollTo(0, 0);
  if (b) { const t = R.main.querySelector(`[data-b="${c}-${b}"]`) || [...R.main.querySelectorAll('[data-b]')].reverse().find(e => +e.dataset.b.split('-')[1] <= b); if (t) scrollTo(0, t.getBoundingClientRect().top + scrollY - 90); }
  requestAnimationFrame(() => { if (R) { R.quiet = false; track(); } });
}
function grow() {
  const N = B.novel.chapters, i = R.last + 1; if (i >= N.length) return; R.last = i; const s = chapterView(i); R.main.append(s);
  if (prefs.mode === 'chapter') s.append(h('div.next', null, i > 0 ? h('button.btn.ghost', { onclick: () => jump(i - 1, 0) }, 'Previous') : h('span'), i < N.length - 1 && h('button.btn', { onclick: () => jump(i + 1, 0) }, 'Next chapter')));
  if (i === N.length - 1) R.main.append(h('div.fin', null, h('h2', null, 'The end'), h('p.soft', { style: { margin: '20px 0' } }, [B.novel.meta.title, B.novel.meta.author && 'by ' + B.novel.meta.author].filter(Boolean).join(' ')), h('div.row', null, h('button.btn', { onclick: creditSheet }, 'Credits and copyright'), !PACK && h('button.btn.ghost', { onclick: () => go('home') }, 'Library'))));
  R.more.disconnect(); if (prefs.mode === 'scroll' && i < N.length - 1) R.more.observe(s.lastElementChild || s);
}
function chapterView(ci) {
  const c = B.novel.chapters[ci], m = /^((?:chapter|chap\.?|book|part|stave|act|canto)\s+[\w-]+(?: [\w-]+)?|prologue|epilogue)\s*[.:—–-]+\s*(.+)$/i.exec(c.title), sec = h('section.chap' + (prefs.webtoon ? '.webtoon' : ''), { 'data-c': ci, 'aria-label': c.title });
  const sceneCount = {}, sceneIndex = {}, sceneClean = {};
  if (prefs.webtoon) c.blocks.forEach(b => { if (b.sc) { sceneCount[b.sc] = (sceneCount[b.sc] || 0) + (b.t === 'a' ? 1 : 0); if (b.t !== 'a') sceneClean[b.sc] = false; else if (sceneClean[b.sc] == null) sceneClean[b.sc] = true; } });
  sec.append(h('header.head', null, h('p.label.soft', null, [c.part, m && m[1]].filter(Boolean).join(', ') || (ci === 0 ? B.novel.meta.author || ' ' : ' ')), h('h2', null, m ? m[2] : c.title)));
  let grid = null, sc = null, alt = 0;
  c.blocks.forEach((b, bi) => {
    const key = ci + '-' + bi; let e;
    if (b.t === 'p') e = h('p.n', { 'data-b': key }, prose(b.x)); else if (b.t === 'd') e = sayView(b, ci, bi); else if (b.t === 'b') e = h('div.brk', { 'data-b': key, role: 'separator' }); else if (b.t === 'h') e = h('h3', { 'data-b': key }, b.x);
    else if (!prefs.art) e = h('p.n', { 'data-b': key }, prose(b.x));
    else {
      const nx = c.blocks[bi + 1], pair = nx && nx.t === 'a' && nx.sc === b.sc;
      if (sc !== b.sc) alt = 0;
      const full = prefs.webtoon || alt === 0 || (alt === 1 && !pair); alt = full ? 1 : alt === 1 ? 2 : 0;
      let wi = null;
      if (prefs.webtoon && b.t === 'a' && b.sc) { wi = sceneIndex[b.sc] || 0; sceneIndex[b.sc] = wi + 1; }
      e = panelView(b, ci, bi, full, wi);
    }
    if (b.sc && prefs.art) { if (sc !== b.sc) { grid = h('div.fight' + (prefs.webtoon && sceneCount[b.sc] === 5 && sceneClean[b.sc] ? '.discovery' : ''), { 'data-scene': b.sc }); sec.append(grid); sc = b.sc; } grid.append(e); if (b.t !== 'a') alt = 0; } else { sc = null; sec.append(e); }
  });
  return sec;
}
function sayView(b, ci, bi) {
  const p = person(speaker(b, ci, bi)), key = ci + '-' + bi, sure = key in B.edits.speakers || b.k >= .75;
  const label = p && !sure ? 'Maybe ' + p.name : p ? p.name : 'Unattributed';
  return h(p ? 'div.say' : 'div.say.none', { 'data-b': key }, p && h('div.face', null, faceImg(p, comic() ? Comic.mood(...[true, false].map(q => b.s.filter(s => (s[0] === 'q') === q).map(s => s[1]).join(' '))) : 0)), h('div', null, h(sure || !p ? 'button.who' : 'button.who.guess', { title: 'Change the speaker', 'aria-label': label + ', change the speaker', onclick: () => pickSpeaker(ci, bi) }, label), h('p.txt', null, b.s.map((s, i) => [i ? ' ' : '', s[0] === 'q' ? prose(s[1]) : h('span.tag', null, prose(s[1]))]))));
}
const ACT = { punch: 'strikes', kick: 'kicks', slash: 'slashes at', clash: 'crosses blades with', thrust: 'lunges at', shoot: 'fires at', arrow: 'looses an arrow at', grapple: 'grapples with', throw: 'throws', dodge: 'dodges', fall: 'falls before', run: 'runs from', explode: 'shields from a blast near', draw: 'raises a weapon against', stand: 'faces', eyes: 'glares at' };
const panelAlt = g => 'Sketch: ' + ((person(g.a) || {}).name || 'a figure') + ' ' + (ACT[g.k] || 'faces') + ' ' + ((person(g.b) || {}).name || 'an opponent');
/* An action panel: the picture for exactly the words printed under it. */
function panelView(b, ci, bi, full, wi) {
  const key = ci + '-' + bi, box = h('div.art', { role: 'img', 'aria-label': panelAlt(b.g) }); box.job = { b, ci, bi, key, full, wi, style: prefs.webtoon ? 'webtoon' : 'default' }; R.art.observe(box);
  return h(full ? 'figure.full' : 'figure', { 'data-b': key, 'data-wi': wi == null ? null : String(wi) }, box, h('figcaption', null, prose(b.x)), !PACK && h('button.redo', { onclick: () => redoSheet(box) }, 'Change picture'));
}
function sketchInto(box) { const { b, full } = box.job, cv = h('canvas', { width: full ? 1680 : 1080, height: full ? 840 : 540 }), w = box.clientWidth || 600; comic() ? comicPanel(cv, b.g) : Sketch.panel(cv, b.g, person, Math.max(1, Math.min(1.8, 760 / w))); box.className = 'art sketched'; box.replaceChildren(cv); }
const imageInto = (box, url) => { box.className = 'art'; box.replaceChildren(h('img', { src: url, alt: '' })); };
async function drawPanel(box) {
  const { key, style } = box.job, id = B.id, artKey = style === 'webtoon' ? 'w' : 'a', a = B.art[artKey][key];
  if (a) { if (PACK) return imageInto(box, PACK.pics[a.f]); const p = await Store.picture(id, a.f); if (p) { const u = URL.createObjectURL(p); faces.set('panel' + key, u); return imageInto(box, u); } }
  if (PACK || !Art.on()) return sketchInto(box);
  makePanel(box);
}
/* Who is in it: everybody the passage names, then the people the parser resolved from "he" and "she". */
function panelJob(box) {
  const { b, ci, bi, key } = box.job, text = B.edits.notes[key] || b.x, ids = [];
  const see = id => { const p = person(id); if (p && !ids.some(q => q.id === p.id)) ids.push(p); };
  for (const c of B.novel.characters) if ([c.name, ...c.aliases].some(n => new RegExp('(?<![\\p{L}])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'u').test(text))) see(c.id);
  see(b.g.a); see(b.g.b);
  const prev = B.novel.chapters[ci].blocks.slice(Math.max(0, bi - 2), bi).map(q => q.x || (q.s || []).map(s => s[1]).join(' ')).join(' ');
  return { type: 'panel', order: ci * 1e5 + bi, style: box.job.style, text, people: ids.slice(0, 4).map(p => ({ ...p, picture: picture(p) })), place: b.g.pl, set: b.g.e, night: !!b.g.n, weather: b.g.r, before: prev.slice(-260).replace(/^\S*\s/, '') };
}
async function makePanel(box, force) {
  const { key, style } = box.job, artKey = style === 'webtoon' ? 'w' : 'a', id = B.id; box.className = 'art'; box.replaceChildren(h('span.label.soft', { role: 'status' }, 'Drawing this moment'));
  try {
    const blob = await Art.want({ ...panelJob(box), solo: !!force, stale: () => !force && !(box.isConnected && Math.abs(box.getBoundingClientRect().top) < Math.max(innerHeight * 3, 4500)) }), f = (artKey === 'w' ? 'webtoon/' : 'panels/') + key + '-' + Date.now().toString(36) + '.jpg';
    await Store.putPicture(id, f, blob); const same = B && B.id === id, st = same ? null : await Store.state(id), art = same ? B.art : (st.art = { p: {}, a: {}, w: {}, ...st.art }), old = art[artKey][key]; art[artKey][key] = { f }; if (old) Store.dropPicture(id, old.f); await (same ? saveState() : Store.saveState(id, st));
    if (box.isConnected) { const u = URL.createObjectURL(blob); faces.set('panel' + key + f, u); imageInto(box, u); }
  } catch (e) { if (!box.isConnected) return; if (e.skipped) { box.replaceChildren(); box.asked = false; if (R) R.art.observe(box); return; } sketchInto(box); warn(e.message); }
}
let warned = ''; function warn(m) { if (m !== warned) { warned = m; toast(m + ' Showing a simple sketch instead.'); } }
function redoSheet(box) {
  const { key, b, style } = box.job, artKey = style === 'webtoon' ? 'w' : 'a', t = h('textarea', { id: 'p-text', value: B.edits.notes[key] || b.x.replace(/_/g, ''), maxLength: 1500 });
  const d = sheet('Change picture', [h('div.field', null, h('label.label', { htmlFor: 'p-text' }, 'What the picture should show'), t), h('p.note', { style: { marginBottom: '20px' } }, 'Edit this if the picture missed something. The book itself does not change.'), h('div.row', null, h('button.btn', { onclick: () => { const v = t.value.trim(); if (v && v !== b.x.replace(/_/g, '')) B.edits.notes[key] = v; else delete B.edits.notes[key]; saveState(); d.close(); if (!Art.on()) return Art.halted() ? toast(Art.halted()) : pictureSheet(() => Art.on() && makePanel(box, true)); makePanel(box, true); } }, 'Draw again'), B.art[artKey][key] && h('button.btn.ghost', { onclick: async () => { const a = B.art[artKey][key]; delete B.art[artKey][key]; d.close(); sketchInto(box); await Store.dropPicture(B.id, a.f); saveState(); } }, 'Use simple sketch'))], true);
}
let posT;
function track(final) {
  if (!R || R.quiet) return; const y = 120, secs = [...R.main.querySelectorAll('.chap[data-c]')]; let s = secs[0]; for (const q of secs) if (q.getBoundingClientRect().top <= y) s = q; if (!s) return;
  const c = +s.dataset.c, r = s.getBoundingClientRect(), f = Math.max(0, Math.min(1, (y - r.top) / Math.max(1, r.height - innerHeight + y))), els = s.querySelectorAll('[data-b]'); let lo = 0, hi = els.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (els[m].getBoundingClientRect().top <= y) lo = m; else hi = m - 1; }
  let p = (B.start[c] + f * B.novel.chapters[c].chars) / B.total; if (c === B.novel.chapters.length - 1 && scrollY + innerHeight > document.documentElement.scrollHeight - 80) p = 1;
  B.pos = { c, b: els[lo] ? +els[lo].dataset.b.split('-')[1] : 0, p, at: Date.now() };
  R.meter.style.transform = `scaleX(${p})`; R.now.textContent = B.novel.chapters[c].title + ', ' + Math.round(p * 100) + '%';
  const push = () => { if (!PACK && B) { local.set('pos.' + B.id, B.pos); Store.progress(B.id, B.pos).catch(() => {}); } }; clearTimeout(posT); if (final) push(); else if (!PACK) { local.set('pos.' + B.id, B.pos); posT = setTimeout(push, 8000); }
}

/* ---------- reader sheets ---------- */
function chapterSheet() {
  let part = ''; const ol = h('ul.toc', null, B.novel.chapters.map((c, i) => { const p = c.part && c.part !== part && c.part !== c.title ? h('li.part.label.soft', null, c.part) : null; part = c.part; return [p, h(i === B.pos.c ? 'li.on' : 'li', null, h('button', { 'aria-current': i === B.pos.c ? 'true' : null, onclick: () => { d.close(); jump(i, 0); } }, h('span', null, c.title), h('span.soft', null, Math.round(B.start[i] / B.total * 100) + '%')))]; }), h('li', null, h('button', { onclick: () => { d.close(); creditSheet(); } }, h('span', null, 'Credits and copyright')))); const d = sheet('Chapters', ol); d.querySelector('.on')?.scrollIntoView({ block: 'center' });
}
function creditSheet() {
  const c = B.novel.credits, m = B.novel.meta, block = (t, a) => a && a.length ? h('section', null, h('h3', null, t), a.map(x => h('p', null, prose(x)))) : null;
  const any = c.copyright.length + c.publication.length + c.license.length;
  sheet('Credits & copyright', h('div.legal', null, h('section', null, h('h3', null, m.title), h('p', null, m.author ? 'Written by ' + m.author : 'No author is named in the source file.')), h('section', null, h('h3', null, 'About this version'), h('p', null, 'This interactive version is a derivative presentation of the original work, made automatically for personal reading. NovelScape does not claim ownership of the original work. All rights stay with the author and the rights holders.'), h('p', null, 'Portraits and panels are generated sketches or pictures added by the reader. They are not part of the original work. Comic cast characters and backdrops, where used: Jim Woodring for Microsoft Comic Chat, © Microsoft Corporation, MIT License.')), block('Copyright notice', c.copyright), !any && h('p.soft', null, 'The source file has no copyright notice. That does not mean the work is free of copyright.'), block('Credits', c.people), block('Publication', c.publication), block('Front matter', c.front), block('License', c.license)));
}
function pickSpeaker(ci, bi) {
  const set = v => { B.edits.speakers[ci + '-' + bi] = v; saveEdits(); const old = R.main.querySelector(`[data-b="${ci}-${bi}"]`); old?.replaceWith(sayView(B.novel.chapters[ci].blocks[bi], ci, bi)); d.close(); };
  const d = sheet('Who is speaking?', h('ul.pick', null, cast().map(p => h('li', null, h('button', { onclick: () => set(p.id) }, faceImg(p), p.name))), h('li', null, h('button', { onclick: () => set(null) }, 'Nobody named'))), true);
}
function castSheet() {
  if (!B) return; const list = h('div'), tools = h('div.row', { style: { marginTop: '16px' } }), d = sheet('Cast', [h('p.note', null, 'Portraits follow the appearance written for each person. Edit it if the book says more, add nicknames so dialogue tags can find the right person, or add your own picture.'), tools, list]);
  let dirty = false; d.addEventListener('close', () => { if (dirty) repaint(); });
  const busy = new Set(), draw = async p => { busy.add(p.id); paint(); try { await drawFace(person(p.id)); } catch (e) { if (!e.skipped) toast(e.message); } busy.delete(p.id); if (d.isConnected) paint(); };
  const paint = () => {
    const all = cast(), todo = all.filter(p => !B.art.p[p.id] && (p.lines > 1 || p.look)).slice(0, CAST_LIMIT);
    tools.replaceChildren(...(!PACK && todo.length ? [h('button.btn', { disabled: busy.size > 0, onclick: () => Art.on() ? todo.slice().reverse().forEach(draw) : pictureSheet(() => Art.on() && todo.slice().reverse().forEach(draw)) }, busy.size ? 'Drawing' : 'Draw ' + todo.length + (todo.length === 1 ? ' portrait' : ' portraits'))] : []));
    list.replaceChildren(...all.map(p => { const a = B.art.p[p.id], f = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => f.files[0] && upload(p, f.files[0]) });
      return h('div.person', null, faceImg(p), h('div', null, h('h3', null, p.name), h('p.soft', null, `${p.lines} ${p.lines === 1 ? 'line' : 'lines'}` + (p.aliases.length ? '. Also ' + p.aliases.slice(0, 4).join(', ') : ''), h('br'), p.look ? p.look.slice(0, 200) + (p.look.length > 200 ? '…' : '') : 'The book gives no clear description. Add one with Edit.'),
        !PACK && h('div.row', null, h('button.btn', { disabled: busy.has(p.id), onclick: () => { if (Art.on()) return draw(p); if (/sketch|comic/.test(Art.get().engine)) { B.edits.seeds[p.id] = (B.edits.seeds[p.id] || 0) + 1; dirty = true; if (a && !a.up) clearFace(p.id).then(paint); else { saveState(); paint(); } return; } Art.halted() ? toast(Art.halted()) : pictureSheet(() => paint()); } }, busy.has(p.id) ? 'Drawing' : a ? 'Draw again' : 'Draw'), h('button.btn.ghost', { onclick: () => f.click() }, 'Add picture'), f, a && h('button.btn.ghost', { onclick: async () => { await clearFace(p.id); dirty = true; paint(); } }, 'Remove'), h('button.btn.ghost', { onclick: () => edit(p) }, 'Edit')))); })); };
  const upload = async (p, file) => { try { const b = await (await fetch(await squarePic(file))).blob(); await setFace(B.id, p.id, b, true); dirty = true; paint(); toast('Picture saved'); } catch (e) { toast(e.message); } };
  const edit = p => {
    const name = h('input', { id: 'ch-name', value: p.name, maxLength: 80 });
    const aliases = h('textarea', { id: 'ch-aliases', value: (p.aliases || []).join('\n'), placeholder: 'One per line, for example: Bob\nBobby' });
    const look = h('textarea', { id: 'ch-look', value: p.look || '', maxLength: 900, placeholder: 'Age, build, face, hair, clothes. For example: a girl of sixteen with freckles and a long braid of red hair, in a patched sailor’s jacket.' });
    const same = h('select', { id: 'ch-same' }, h('option', { value: '' }, 'Nobody else'), cast().filter(q => q.id !== p.id).map(q => h('option', { value: q.id }, q.name)));
    const e = sheet('Edit character', [
      h('div.field', null, h('label.label', { htmlFor: 'ch-name' }, 'Name'), name),
      h('div.field', null, h('label.label', { htmlFor: 'ch-aliases' }, 'Other names and nicknames'), aliases),
      h('p.note', null, 'Use one name per line. A name shared by different people stays ambiguous.'),
      h('div.field', null, h('label.label', { htmlFor: 'ch-look' }, 'Appearance'), look),
      h('div.field', null, h('label.label', { htmlFor: 'ch-same' }, 'Same person as'), same),
      h('div.row', null, h('button.btn', { onclick: () => {
        const v = name.value.trim(), l = look.value.trim(), src = B.novel.characters[p.id], changed = l !== (p.look || ''), seen = new Set(), al = aliases.value.split(/\r?\n/).map(x => x.trim()).filter(x => x && x.toLocaleLowerCase() !== v.toLocaleLowerCase() && !seen.has(x.toLocaleLowerCase()) && seen.add(x.toLocaleLowerCase())), removed = (p.aliases || []).filter(x => !al.some(a => a.toLocaleLowerCase() === x.toLocaleLowerCase()));
        if (v && v !== src.name) { B.edits.names[p.id] = v; if (!al.some(x => x.toLocaleLowerCase() === src.name.toLocaleLowerCase())) al.push(src.name); } else delete B.edits.names[p.id];
        if (l && l !== src.look) B.edits.looks[p.id] = l; else delete B.edits.looks[p.id];
        if (same.value !== '') {
          const target = +same.value, targetChar = B.novel.characters[target], targetAliases = Object.prototype.hasOwnProperty.call(B.edits.aliases, target) ? B.edits.aliases[target] : targetChar.aliases || [];
          B.edits.merge[p.id] = target; B.edits.aliases[target] = [...new Set([...targetAliases, ...al, src.name])]; targetChar.aliases = B.edits.aliases[target].filter(x => x !== targetChar.name);
        } else { B.edits.aliases[p.id] = al; src.aliases = al.filter(x => x !== src.name); }
        const allAliases = { ...B.edits.aliases }; Object.keys(B.edits.names).forEach(i => { allAliases[i] = [...(allAliases[i] || []), B.edits.names[i]]; });
        nsApplyAliases_(B.novel, allAliases, B.edits.merge, removed); dirty = true; saveState(); if (!PACK) Store.saveNovel(B.id, B.novel).catch(x => toast(x.message));
        e.close(); paint(); const a = B.art.p[p.id]; if (changed && Art.on() && !(a && a.up) && same.value === '') draw(p);
      } }, 'Save'))
    ], true);
  };
  paint(); if (Object.keys(B.edits.merge).length) list.after(h('div.set', null, h('button.link', { onclick: ev => { B.edits.merge = {}; dirty = true; saveState(); paint(); ev.target.remove(); } }, 'Undo all merged characters')));
}
async function squarePic(file) { const u = URL.createObjectURL(file); try { const i = await new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(new Error('That picture could not be opened. Use a JPEG, PNG or WebP file.')); m.src = u; }); const s = Math.min(i.naturalWidth, i.naturalHeight), cv = h('canvas', { width: 640, height: 640 }); cv.getContext('2d').drawImage(i, (i.naturalWidth - s) / 2, (i.naturalHeight - s) * .25, s, s, 0, 0, 640, 640); return cv.toDataURL('image/jpeg', .88); } finally { URL.revokeObjectURL(u); } }

/* ---------- proofreading ---------- */
function proofTarget(novel, id) {
  const [ci, bi, si] = id.split('/'), b = novel.chapters[+ci]?.blocks[+bi]; if (!b) return null;
  if (si === 'x' && typeof b.x === 'string') return { get: () => b.x, set: v => { b.x = v; } };
  const q = b.t === 'd' && b.s[+si]; return q ? { get: () => q[1], set: v => { q[1] = v; } } : null;
}
function proofRefresh() {
  let total = 0;
  B.novel.chapters.forEach((c, ci) => { c.chars = Proofread.units(c, ci).reduce((n, x) => n + x.text.length, 0); total += c.chars; });
  B.total = total || 1; let sum = 0; B.start = B.novel.chapters.map(c => { const a = sum; sum += c.chars; return a; });
  B.novel.meta.words = B.novel.chapters.reduce((n, c, ci) => n + Proofread.units(c, ci).reduce((m, x) => m + (x.text.trim() ? x.text.trim().split(/\s+/).length : 0), 0), 0);
}
function proofPrice(n) { return n < .01 ? '< $0.01' : '$' + n.toFixed(2); }
function proofreadBook() {
  if (!B || PACK) return;
  if (B.proof && B.proof.pending && B.proof.pending.length) return reviewProofread();
  const e = Proofread.estimate(B.novel), d = sheet('Proofread this book', [h('p', null, B.novel.meta.title),
    h('div.set', null, h('p.label', null, 'Spelling and grammar'), h('p.note', null, 'Checked on this device by Harper. Nothing is sent anywhere and no Cloudflare allowance is used. Nothing changes until you have reviewed it. The first check downloads the checker (10 to 20 MB). English only.'), h('div.row', null, h('button.btn', { onclick: () => { d.close(); runProofread(false); } }, 'Check spelling and grammar'))),
    h('div.set', null, h('p.label', null, 'Pronouns and unclear sentences'), h('p.note', null, 'Optional. Harper cannot judge these, so the text of the novel is sent to your Cloudflare Worker. This uses the daily free allowance shared with pictures: about ' + proofPrice(e.dollars) + ' (' + e.input.toLocaleString() + ' input and up to ' + e.output.toLocaleString() + ' output tokens) before the allowance. Your actual charges depend on your Cloudflare plan. Check spelling first.'), h('div.row', null, h('button.btn.ghost', { onclick: () => { d.close(); const c = Art.get(); if (c.url && c.pass) return runProofread(true); toast('Set up your Cloudflare Worker first.'); pictureSheet(() => Art.get().url && Art.get().pass ? proofreadBook() : toast('This check needs a Cloudflare Worker address and password.')); } }, 'Check with Cloudflare')))], true);
}
async function runProofread(cloud) {
  if (!B || PACK) return; const id = B.id, cfg = Art.get(), controller = new AbortController(), status = h('p', { role: 'status', 'aria-live': 'polite' }, cloud ? 'Preparing chapters…' : 'Loading the checker…'), d = sheet('Proofreading', [status, h('p.note', { style: { marginTop: '12px' } }, 'Results are saved after all chapters finish.'), h('div.row', { style: { marginTop: '20px' } }, h('button.btn.ghost', { onclick: () => d.close() }, 'Cancel'))], true);
  let done = false; d.addEventListener('close', () => { if (!done) controller.abort(); });
  const same = () => { if (!B || B.id !== id) throw new Error('The book changed while proofreading.'); };
  try {
    let pending = [], skipped = 0, lost = 0;
    if (cloud) for (let ci = 0; ci < B.novel.chapters.length; ci++) {
      const parts = Proofread.chunks(Proofread.units(B.novel.chapters[ci], ci));
      for (let pi = 0; pi < parts.length; pi++) {
        status.textContent = 'Chapter ' + (ci + 1) + ' of ' + B.novel.chapters.length + ' · batch ' + (pi + 1) + ' of ' + parts.length;
        pending.push(...await Proofread.correct(cfg.url, cfg.pass, parts[pi], controller.signal)); same();
      }
    }
    else ({ pending, skipped, lost } = await Proofread.local(B.novel, controller.signal, (n, all) => { if (n) status.textContent = 'Checking: ' + Math.floor(n / all * 100) + '%'; }));
    same();
    pending = pending.filter(x => { const t = proofTarget(B.novel, x.id), v = t && Proofread.edit(t.get(), x); return v != null && v !== t.get(); });
    B.proof = pending.length ? { pending } : null; await saveState();
    done = true; d.close();
    const say = [!pending.length && 'Nothing to suggest.', skipped && skipped + (skipped === 1 ? ' chapter' : ' chapters') + ' not in English skipped.', lost && lost + (lost === 1 ? ' paragraph' : ' paragraphs') + ' could not be checked.'].filter(Boolean).join(' ');
    if (pending.length) reviewProofread(); if (say) toast(say);
  } catch (e) {
    if (e.name === 'AbortError') { done = true; if (d.open) d.close(); return; }
    status.textContent = e.message || 'Proofreading failed.';
    d.querySelector('.row')?.replaceChildren(h('button.btn.ghost', { onclick: () => d.close() }, 'Close'));
  }
}
function reviewProofread() {
  if (!B || !B.proof || !B.proof.pending || !B.proof.pending.length) return;
  const d = sheet('Review proofreading', []), content = d.querySelector('.pad');
  const render = () => {
    const list = B.proof ? B.proof.pending : []; let item, t, before; const had = list.length;
    while ((item = list[0])) { t = proofTarget(B.novel, item.id); before = t && t.get(); if (t && Proofread.edit(before, item) != null) break; list.shift(); } // the text has changed since
    if (!item) { B.proof = null; saveState(); d.close(); return; } if (list.length < had) saveState();
    const [ci] = item.id.split('/'), word = item.rule === 'SpellCheck', placed = item.at != null, like = item.rule ? list.filter(x => x.rule === item.rule && (!word || x.old.toLowerCase() === item.old.toLowerCase())) : [];
    const box = (label, ...value) => h('section.set', null, h('p.label.soft', null, label), h('div', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, value));
    const apply = async to => {
      const next = Proofread.edit(before, item, to); t.set(next);
      try { proofRefresh(); await Store.saveNovel(B.id, B.novel); }
      catch (e) { t.set(before); proofRefresh(); toast(e.message); return; }
      list.shift(); Proofread.shift(list, item, to); await saveState(); if (R) repaint(); render();
    };
    const skip = async drop => { B.proof.pending = list.filter(x => !drop.includes(x)); await saveState(); render(); };
    content.replaceChildren(h('p.note', null, 'Chapter ' + (+ci + 1) + ': ' + B.novel.chapters[+ci].title + ' · ' + list.length + ' suggestion' + (list.length === 1 ? '' : 's') + ' left'), item.reason && h('p.soft', null, item.reason.replace(/`/g, '”').replace(/”([^”]*)”/g, '“$1”')),
      ...(placed ? [box('Text', before.slice(0, item.at), h('mark', null, item.old), before.slice(item.at + item.old.length))] : [box('Current text', before), box('Suggested text', item.text)]),
      h('div.row', { style: { marginTop: '20px' } }, placed ? (item.choices || [item.text]).map((c, i) => h(i ? 'button.btn.ghost' : 'button.btn', { onclick: () => apply(c) }, c.trim() ? 'Use “' + c.trim() + '”' : 'Remove “' + item.old.trim() + '”')) : h('button.btn', { onclick: () => apply(item.text) }, 'Apply suggestion')),
      h('div.row', { style: { marginTop: '12px' } }, h('button.btn.ghost', { onclick: () => skip([item]) }, 'Skip'), like.length > 1 && h('button.btn.ghost', { onclick: () => skip(like) }, 'Skip all ' + like.length + ' like this'), h('button.btn.ghost', { onclick: () => d.close() }, 'Review later')));
  };
  render();
}

/* ---------- settings, export, installable app ---------- */
function settings() {
  const seg = (label, key, opts) => { const g = h('div.seg', { role: 'group', 'aria-label': label }); const draw = () => g.replaceChildren(...opts.map(([v, t]) => h('button', { 'aria-pressed': String(prefs[key] === v), onclick: () => { prefs[key] = v; applyPrefs(); draw(); if (R && key !== 'size') repaint(); } }, t))); draw(); return h('div.set', null, h('p.label', null, label), g); };
  const NAMES = { gemini: 'Google Gemini', cloud: 'Cloudflare', comic: 'Comic cast, on this device', sketch: 'Built-in sketches' }, d = sheet('Settings', [seg('Reading', 'mode', [['scroll', 'Continuous'], ['chapter', 'By chapter']]), seg('Text size', 'size', [[16, '16'], [17, '17'], [18, '18'], [21, '21']]), seg('Presentation', 'webtoon', [[false, 'Novel'], [true, 'Webtoon']]), seg('Fight scenes', 'art', [[true, 'Panels'], [false, 'Text only']]),
    !PACK && h('div.set', null, h('p.label', null, 'Pictures'), h('p.note', null, NAMES[Art.get().engine] || 'Not chosen yet', Art.halted() ? '. ' + Art.halted() : ''), h('div.row', null, h('button.btn.ghost', { onclick: () => { d.close(); pictureSheet(); } }, 'Change'))),
    !PACK && h('div.set', null, h('p.label', null, 'Google Drive'), h('p.note', null, sync.linked ? 'Books are saved in the NovelScape folder in your Drive. This site can see only files it made.' : 'Not connected. Books are only on this device.', sync.problem ? ' ' + sync.problem : ''), h('div.row', null, syncButton(), sync.linked && h('button.btn.ghost', { onclick: () => { Store.disconnect(); d.close(); toast('Disconnected. Your Drive files stay where they are.'); } }, 'Disconnect'))),
    R && !PACK && h('div.set', null, h('p.label', null, 'Proofreading'), h('p.note', null, B.proof && B.proof.pending && B.proof.pending.length ? B.proof.pending.length + ' suggestions are waiting for review.' : 'Check spelling and grammar on this device.'), h('div.row', null, h('button.btn.ghost', { onclick: () => { d.close(); B.proof && B.proof.pending && B.proof.pending.length ? reviewProofread() : proofreadBook(); } }, B.proof && B.proof.pending && B.proof.pending.length ? 'Review suggestions' : 'Proofread this book'))),
    R && !PACK && h('div.set', null, h('p.label', null, 'Export this book'), h('div.row', null, h('button.btn.ghost', { onclick: exportText }, 'Plain text'), h('button.btn.ghost', { onclick: exportPackage }, 'Interactive file')), h('p.note', null, 'The interactive file opens in any browser without a connection. Share it only if you hold the rights to the book.'))]);
}
function save(name, text, type) { const u = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: u, download: name.replace(/[\\/:*?"<>|]/g, ' ').trim() }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 9000); }
function exportText() {
  const n = B.novel, c = n.credits, o = [n.meta.title.toUpperCase(), n.meta.author, ''], un = s => s.replace(/(?<![\p{L}\d])_([^_]+)_(?![\p{L}\d])/gu, '$1');
  n.chapters.forEach((ch, ci) => { o.push('', '== ' + ch.title + ' ==', ''); let sc = 0; ch.blocks.forEach((b, bi) => { if (b.t === 'd') { const p = person(speaker(b, ci, bi)); o.push('[' + (p ? p.name.toUpperCase() : 'UNATTRIBUTED') + '] ' + un(b.s.map(s => s[1]).join(' '))); } else if (b.t === 'a') { if (b.sc !== sc) { o.push('[ACTION SCENE]'); sc = b.sc; } o.push(un(b.x)); } else if (b.t === 'b') o.push('* * *'); else o.push(un(b.x)); o.push(''); }); });
  o.push('', '== Credits and copyright ==', '', 'This is a derivative presentation of the original work. It does not claim ownership of it.', '', ...c.copyright, ...c.people, ...c.publication, ...c.front, ...c.license); save(n.meta.title + '.txt', o.join('\r\n'), 'text/plain;charset=utf-8');
}
async function exportPackage() {
  toast('Building the file'); try {
    const pics = {}, st = { edits: B.edits, art: { p: {}, a: {}, w: {} } }, data = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
    for (const k of ['p', 'a', 'w']) for (const id in B.art[k]) { const f = B.art[k][id].f, b = await Store.picture(B.id, f); if (b) { pics[f] = await data(b); st.art[k][id] = { f }; } }
    if (comic()) { // the file has no comic engine, so its pictures go in ready-made
      const shot = (w, hh, fn) => { const cv = h('canvas', { width: w, height: hh }); fn(cv); return cv.toDataURL('image/jpeg', .82); };
      for (const p of cast()) if (!st.art.p[p.id]) { const f = 'comic/' + p.id; pics[f] = shot(224, 224, cv => Comic.portrait(cv, role(p.id))); st.art.p[p.id] = { f }; }
      B.novel.chapters.forEach((c, ci) => c.blocks.forEach((b, bi) => { const k = ci + '-' + bi, f = 'comic/' + k; if (b.t !== 'a' || (st.art.a[k] && st.art.w[k])) return; pics[f] = shot(1000, 500, cv => comicPanel(cv, b.g)); for (const s of ['a', 'w']) if (!st.art[s][k]) st.art[s][k] = { f }; }));
    }
    const [css, ...js] = await Promise.all(['css/style.css', 'js/parser.js', 'js/sketch.js', 'js/app.js'].map(async u => { const r = await fetch(u); if (!r.ok) throw new Error('Part of the app could not be loaded.'); return r.text(); }));
    const safe = s => s.replace(/<\/script/gi, '<\\/script'), esc = s => s.replace(/[&<]/g, x => x === '&' ? '&amp;' : '&lt;'), S = s => '<script>' + s + '</' + 'script>';
    save(B.novel.meta.title + '.html', '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(B.novel.meta.title) + '</title><style>' + css.replace(/@font-face \{[^}]*\}\n?/g, '') + '</style></head><body><div id="app"></div>' + S('window.NS_PACKAGE=' + JSON.stringify({ id: B.id, novel: B.novel, state: st, pics }).replace(/</g, '\\u003c')) + js.map(j => S(safe(j))).join('') + '</body></html>', 'text/html');
  } catch (e) { toast(e.message); }
}

/* ---------- start ---------- */
if (PACK) go('read', PACK.id, true);
else { Store.preload(); Store.status(); go('home', null, true); if (Store.token()) Store.sync(); if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {}); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
})();
