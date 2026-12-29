'use strict';
/*
 * NovelScape: art.js
 * Pictures drawn from the book's own words by an image model of the reader's choice.
 *   gemini  Google Gemini API with the reader's own key. Portraits are sent along with
 *           each panel, so people keep the same face from scene to scene.
 *   cloud   FLUX.2 klein on Cloudflare's free daily allowance, through the reader's own small
 *           relay (cloudflare/worker.js). Portraits are sent along here too.
 *           Several pictures share one request where possible, see "sheets" below.
 *   comic   no model: ready-drawn characters posed on this device, comic.js.
 *   sketch  no model: the built-in drawings in sketch.js.
 * Settings, including the key and password, stay in this browser and are never written to Drive.
 */
const Art = (() => {
  const ENGINES = ['gemini', 'cloud', 'comic', 'sketch'], BASE = { engine: '', share: 2, key: '', model: 'gemini-nano-banana-2.1', url: '', pass: '' };
  const get = () => { let c; try { c = { ...BASE, ...JSON.parse(localStorage.getItem('ns.art') || '{}') }; } catch { c = { ...BASE }; } if (!ENGINES.includes(c.engine)) c.engine = ''; if (![1, 2, 4].includes(c.share)) c.share = 2; return c; };
  const set = v => { const n = { ...get(), ...v }; try { localStorage.setItem('ns.art', JSON.stringify(n)); } catch { /* blocked */ } halt = null; return n; };
  const on = () => { const c = get(); return !halted() && ((c.engine === 'cloud' && !!c.url && !!c.pass) || (c.engine === 'gemini' && !!c.key)); };
  let halt = null; // set when a key, password or quota problem means every further try would fail too
  const halted = () => { if (halt && halt.until && Date.now() >= halt.until) halt = null; return halt ? halt.message : ''; };

  const STYLE = 'Black-and-white ink illustration in scratchboard style: white ink lines on a solid black background, dramatic high-contrast lighting, cinematic. No colour. No words, letters, captions, speech bubbles, signature or border.';
  // Base Art Style from the supplied vertical-scroll webtoon skill. Keep this block verbatim.
  const WEBTOON_STYLE = `## Linework and Shape

- Draw thin, crisp outlines. Use slightly heavier lines for upper eyelids and where forms overlap, and keep interior lines light.
- Draw heads and eyes slightly larger and simplify the shapes of hands and feet. Preserve each character's distinctive build and eye shape, and match the specified degree of stylization when given.
- Leave out nostrils. Avoid depicting the nose as a dot.

## Color and Shading

- Use clear, vivid base colors and sharply defined cel shadows. Keep the local colors of skin, hair, and clothing distinct.
- Work primarily with base colors and a single level of shadow. Add small, sharply defined patches of highlight color only where needed. Avoid airbrushed shading, excessive surface gloss, and volumetric rendering.
- Draw backgrounds and props in sharp focus, with the same crisp outlines and cel shadows as the characters.`;
  const clean = (s, n) => { s = String(s || '').replace(/_/g, '').replace(/\s+/g, ' ').trim().replace(/\.$/, ''); return s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') : s; };
  const WORDS = { hair: { dark: 'dark hair', grey: 'grey hair', light: 'fair hair', mid: 'reddish hair' }, style: { bald: 'bald', braid: 'braided hair', pony: 'hair in a ponytail', bun: 'hair in a bun', curly: 'curly hair', long: 'long hair', short: 'short hair' }, beard: { full: 'full beard', goatee: 'goatee', moustache: 'moustache', stubble: 'stubble' }, build: { thin: 'lean', broad: 'broad' } };
  function kind(p) { const a = p.traits && p.traits.age; return a === 'young' ? (p.gender === 'f' ? 'girl' : p.gender === 'm' ? 'boy' : 'child') : (a === 'old' ? 'old ' : 'adult ') + (p.gender === 'f' ? 'woman' : p.gender === 'm' ? 'man' : 'person'); }
  /** What we know about someone: the reader's own words first, then the book's. */
  function looks(p, n) {
    if (p.look && p.look.trim()) return kind(p) + '. ' + clean(p.look, n);
    const t = p.traits || {}, w = Object.keys(WORDS).map(k => WORDS[k][t[k]]).filter(Boolean); if (t.glasses) w.push('glasses'); if (t.scar) w.push('a scar'); if (t.freckles) w.push('freckles');
    return kind(p) + (w.length ? ', ' + w.join(', ') : '');
  }
  function portraitPrompt(p, max) {
    return `${STYLE} Head-and-shoulders portrait of one original character from a novel, looking toward the viewer, plain black background. Follow this description of them exactly; it is taken from the book: "${looks(p, max)}". Draw only what one person looks like, not the events mentioned. Keep anything the description leaves out simple and ordinary.`;
  }
  const SET = { room: 'indoors, a room', forest: 'a forest', sea: 'a ship or harbour', city: 'a city street', hall: 'a great hall or courtyard', mountain: 'rocky high ground', desert: 'a desert', field: 'open ground outdoors' }, WX = { rain: ', in rain', snow: ', in snow', fog: ', in mist or smoke' };
  function panelPrompt(s, max, refs) {
    const who = s.people.map((p, i) => `${p.name}: ${refs && refs[i] ? 'exactly the person in reference image ' + refs[i] + '. ' : ''}${looks(p, Math.round(max / 5))}`).join(' | ');
    const style = s.style === 'webtoon' ? WEBTOON_STYLE : STYLE;
    return `${style}\n\nOne wide cinematic illustration of a single moment in a novel, full of motion. Show exactly this, with the right person doing each action: "${clean(s.text, Math.round(max / 2))}"${who ? ` The people are: ${who}.` : ''} Where it happens: ${SET[s.set] || 'the place in the passage'}${s.night ? ', at night' : ''}${WX[s.weather] || ''}.${s.place ? ' From the book: ' + clean(s.place, Math.round(max / 7)) : ''}${s.before ? ` Just before this: ${clean(s.before, Math.round(max / 8))}.` : ''} Include the objects and weapons the passage names, and nobody it does not. No embedded lettering, captions, borders or gore; the app supplies panel frames and exact story text.`;
  }

  /* Sheets. Cloudflare charges at least one megapixel for a picture, however small, so one request draws a page of
     equal frames and the app cuts it up. The idea and the prompt rules come from agent-comic-kit (Apache License 2.0).
     Two frames are stacked in a square, three or four make a 2 by 2 grid. */
  const CELLS = ['Top left', 'Top right', 'Bottom left', 'Bottom right'], grid = n => n === 1 ? [1, 1] : n === 2 ? [1, 2] : [2, 2]; // columns, rows
  function frames(n, what) {
    return n === 2 ? `The image is split into exactly 2 separate ${what}, one above the other, each the full width and half the height, with a thin straight plain gutter between them.`
      : `The image is a 2 by 2 grid of ${n === 4 ? 'exactly 4 separate ' + what : '3 separate ' + what + ' with the bottom right quarter left plain black'}, all the same size, with thin straight plain gutters between them.`;
  }
  const RULE = 'Keep every figure whole inside its own frame; nothing crosses a gutter. No numbers or labels.';
  function portraitSheet(people) {
    return `${STYLE}\n\n${frames(people.length, 'portraits')} ${RULE} Each frame is a head-and-shoulders portrait of one different original character from a novel, looking toward the viewer, on a plain black background, head and hair fully visible.\n`
      + people.map((p, i) => `${people.length === 2 ? ['Top', 'Bottom'][i] : CELLS[i]}: "${looks(p, 420)}".`).join('\n') + '\nFollow each description exactly; they are taken from the book. Do not mix features between frames. Draw only what each person looks like, not the events mentioned.';
  }
  /** idx: person id -> number of their reference picture. */
  function panelSheet(jobs, idx) {
    const who = [], n = jobs.length, big = n === 2; for (const j of jobs) for (const p of j.people) if (!who.some(q => q.id === p.id)) who.push(p);
    const each = Math.floor(1200 / Math.max(1, who.length));
    return `${jobs[0].style === 'webtoon' ? WEBTOON_STYLE : STYLE}\n\n${frames(n, 'wide cinematic illustrations')} ${RULE} They show successive moments of one novel, in this order. The same person has the same face, hair and clothes in every frame.\n`
      + (who.length ? 'People: ' + who.map(p => `${p.name}: ${idx[p.id] ? 'exactly the person in reference image ' + idx[p.id] + '. ' : ''}${clean(looks(p, each), each)}`).join(' | ') + '\n' : '')
      + jobs.map((s, i) => `${big ? ['Top', 'Bottom'][i] : CELLS[i]}: "${clean(s.text, big ? 800 : 430)}"${s.people.length ? ' With ' + s.people.map(p => p.name).join(', ') + '.' : ''} Place: ${SET[s.set] || 'as in the passage'}${s.night ? ', at night' : ''}${WX[s.weather] || ''}.${big && s.place ? ' ' + clean(s.place, 160) + '.' : ''}`).join('\n')
      + '\nIn each frame show exactly its passage, with the right person doing each action, and nobody it does not name. No embedded lettering, captions or gore.';
  }
  /** Where one frame ends and the next begins: the plainest line close to the middle, or the middle itself. */
  function gutter(at, size) {
    const mid = size / 2, reach = Math.round(size * .06), flat = i => { const v = at(i); let a = 0, b = 0; for (const x of v) { a += x; b += x * x; } a /= v.length; return Math.sqrt(Math.max(0, b / v.length - a * a)) < 9; };
    for (let d = 0; d <= reach; d++) for (const i of [Math.floor(mid) - d, Math.floor(mid) + d]) if (flat(i)) { let a = i, b = i; while (a > mid - reach && flat(a - 1)) a--; while (b < mid + reach && flat(b + 1)) b++; return [Math.max(0, a - 1.5) / size, (b + 2.5) / size]; }
    return [.497, .503];
  }
  /** The frames of a finished sheet, as fractions of its width and height. */
  function cut(bmp, n) {
    const [cols, rows] = grid(n), w = 256, h = 256, cv = document.createElement('canvas'), out = []; cv.width = w; cv.height = h; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(bmp, 0, 0, w, h);
    const d = c.getImageData(0, 0, w, h).data, px = (x, y) => { const i = (y * w + x) * 4; return d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; };
    const y = gutter(i => Array.from({ length: w }, (_, x) => px(x, i)), h);
    for (let r = 0; r < rows; r++) {
      const y0 = r ? y[1] : 0, y1 = r ? 1 : y[0], a = Math.ceil(y0 * h), b = Math.floor(y1 * h), x = cols === 2 ? gutter(i => Array.from({ length: b - a }, (_, k) => px(i, a + k)), w) : null;
      for (let q = 0; q < cols; q++) out.push({ x: x && q ? x[1] : 0, y: y0, w: x ? (q ? 1 - x[1] : x[0]) : 1, h: y1 - y0 });
    }
    return out.slice(0, n);
  }

  class Halt extends Error { constructor(m, until) { super(m); this.until = until || 0; } } // until: when trying again makes sense
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob); });
  const pause = ms => new Promise(f => setTimeout(f, ms));
  function firstImage(o) { // the reply nests its image blocks; take the last one
    let hit = null; (function walk(v) { if (!v || typeof v !== 'object') return; if (v.type === 'image' && typeof v.data === 'string' && v.data.length > 100) hit = v; for (const k in v) walk(v[k]); })(o.steps || o.outputs || o); if (!hit && o.output_image && o.output_image.data) hit = o.output_image; return hit;
  }
  async function gemini(prompt, wide, refs) {
    const c = get(), input = [...refs.map(r => ({ type: 'image', mime_type: r.mime, data: r.data })), { type: 'text', text: prompt }];
    for (let i = 0; ; i++) {
      let r; try { r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': c.key }, body: JSON.stringify({ model: c.model, input, response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: wide ? '16:9' : '1:1' } }) }); } catch { throw new Error('Gemini could not be reached.'); }
      const j = await r.json().catch(() => ({})), msg = (j.error && j.error.message) || '';
      if (r.ok) { const im = firstImage(j); if (!im) throw new Error('Gemini would not draw this one.'); return new Blob([Uint8Array.from(atob(im.data), x => x.charCodeAt(0))], { type: im.mime_type || 'image/jpeg' }); }
      if ((r.status === 429 && /free|limit: 0|billing/i.test(msg)) || r.status === 402) throw new Halt('Gemini needs billing switched on for this key before it can draw pictures.');
      if (/API[ _]key/i.test(msg) || r.status === 401 || r.status === 403) throw new Halt('Gemini did not accept the key. Check it in Settings.');
      if (r.status === 404) throw new Halt('Gemini does not know the model "' + c.model + '". Change it in Settings.');
      if ((r.status === 429 || r.status >= 500) && i < 3) { await pause(4000 * 2 ** i); continue; }
      throw new Error('Gemini: ' + (msg || r.status).toString().slice(0, 160));
    }
  }
  /** One request to the reader's relay. Problems that would stop every picture throw Halt. */
  async function relay(url, pass, body) {
    if (/[^\x20-\x7e]/.test(pass)) throw new Halt('The Worker password can only use plain English letters, numbers and symbols.');
    for (let i = 0; ; i++) {
      let r; try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Password': pass }, body: JSON.stringify(body), signal: body.check ? AbortSignal.timeout(20000) : undefined }); } catch { throw Object.assign(new Error('The Cloudflare Worker could not be reached. Check the address and your connection.'), { offline: true }); }
      const j = await r.json().catch(() => null) || {};
      if (r.ok) return j;
      if (j.code === 'daily') { const t = new Date().setUTCHours(24, 0, 0, 0); throw new Halt('The free Cloudflare pictures for today are used up. More are available from ' + new Date(t).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' }) + '.', t); }
      if (j.code === 'password') throw new Halt('The Cloudflare Worker did not accept the password. Check it in Settings.');
      if (j.code === 'setup') throw new Halt('The Cloudflare Worker is not set up yet. ' + (j.error || 'Check its settings.'));
      if (r.status === 404) throw new Halt('There is no Cloudflare Worker at this address. Check it in Settings.');
      if (r.status === 503 && i < 3) { await pause(4000 * 2 ** i); continue; }
      throw new Error('Cloudflare: ' + (j.error || r.status).toString().slice(0, 160));
    }
  }
  async function cloud(prompt, wide, seed, refs) {
    const c = get(), j = await relay(c.url, c.pass, { prompt, wide, seed, refs }); if (!j.image) throw new Error('Cloudflare would not draw this one.');
    return new Blob([Uint8Array.from(atob(j.image), x => x.charCodeAt(0))], { type: 'image/jpeg' });
  }
  /** Checks the address and password without drawing anything. */
  async function test(url, pass) { const j = await relay(url, pass, { check: true }); if (j.ok !== true) throw new Error('This address answered, but not as a NovelScape Worker. Check the address.'); }
  async function shrink(blob, max) { // the model takes reference pictures smaller than 512x512
    const bmp = await createImageBitmap(blob), k = Math.min(1, max / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k)); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
    const u = cv.toDataURL('image/jpeg', .88); return u.slice(u.indexOf(',') + 1);
  }
  // Models do not always return pure greyscale or the asked shape: finish every picture the same way. box: the part of a sheet to use.
  function finish(bmp, w, h, colour, box = { x: 0, y: 0, w: 1, h: 1 }) {
    const edge = box.w < 1 || box.h < 1 ? .008 : 0, sx = (box.x + edge) * bmp.width, sy = (box.y + edge) * bmp.height, sw = (box.w - edge * 2) * bmp.width, sh = (box.h - edge * 2) * bmp.height; // the drawn edge of a frame is left out
    const cv = document.createElement('canvas'), k = Math.max(w / sw, h / sh), c = cv.getContext('2d'); cv.width = w; cv.height = h; c.imageSmoothingQuality = 'high'; if (!colour) c.filter = 'grayscale(1)';
    c.drawImage(bmp, sx + (sw - w / k) / 2, sy + (sh - h / k) * .4, w / k, h / k, 0, 0, w, h);
    return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('The picture could not be saved.')), 'image/jpeg', .88));
  }
  /** Draws one job, or several of the same kind in one request. Returns the pictures in the same order. */
  async function draw(jobs) {
    const c = get(), job = jobs[0], n = jobs.length, wide = job.type === 'panel', seed = Math.random() * 1e6 | 0, pics = [], idx = {}; let blob;
    if (wide) for (const j of jobs) for (const p of j.people) { if (p.id in idx) continue; const f = pics.length < 4 && p.picture && await p.picture(); idx[p.id] = f ? pics.push(f) : 0; }
    const prompt = max => n > 1 ? (wide ? panelSheet(jobs, idx) : portraitSheet(jobs.map(j => j.person))).slice(0, 5900) : wide ? panelPrompt(job, max, job.people.map(p => idx[p.id])) : portraitPrompt(job.person, max === 4000 ? 1200 : 800);
    if (c.engine === 'gemini') {
      const refs = []; for (const f of pics) refs.push({ mime: f.type || 'image/jpeg', data: await b64(f) });
      blob = await gemini(prompt(4000), wide, refs);
    } else {
      const refs = []; for (const f of pics) refs.push(await shrink(f, 480));
      blob = await cloud(prompt(2600), wide && n !== 2, seed, refs);
    }
    const bmp = await createImageBitmap(blob), boxes = n > 1 ? cut(bmp, n) : [undefined], colour = wide && job.style === 'webtoon';
    try { return await Promise.all(boxes.map(b => wide ? finish(bmp, 1200, 600, colour, b) : finish(bmp, 640, 640, false, b))); } finally { bmp.close(); }
  }

  /* One request at a time, newest first, so what is on screen is drawn first. Jobs asked for together may share a sheet. */
  const queue = []; let running = false;
  const stale = q => q.job.stale && q.job.stale(), skip = q => q.no(Object.assign(new Error('Skipped'), { skipped: true }));
  function want(job) { return new Promise((ok, no) => { queue.push({ job, ok, no }); run(); }); }
  /** The newest job, with others that can share its request. Panels need at most four people with portraits between them. */
  function take() {
    const c = get(), out = [queue.pop()], a = out[0].job; if (c.engine !== 'cloud' || c.share === 1 || a.solo) return out;
    const most = a.type === 'panel' ? c.share : 4, known = new Set(), names = j => (j.people || []).filter(p => p.picture).map(p => p.id); names(a).forEach(x => known.add(x));
    for (let i = queue.length - 1; i >= 0 && out.length < most; i--) {
      const j = queue[i].job; if (j.type !== a.type || j.style !== a.style || j.solo) continue;
      if (stale(queue[i])) { skip(queue.splice(i, 1)[0]); continue; }
      const more = names(j).filter(x => !known.has(x)); if (known.size + more.length > 4) continue; more.forEach(x => known.add(x)); out.push(queue.splice(i, 1)[0]);
    }
    return a.type === 'panel' ? out.sort((x, y) => x.job.order - y.job.order) : out;
  }
  async function run() {
    if (running) return; running = true; await pause(30); // so that jobs asked for together are all here
    while (queue.length) {
      if (stale(queue[queue.length - 1])) { skip(queue.pop()); continue; }
      const set = take(); if (halted()) { set.forEach(q => q.no(new Error(halted()))); continue; }
      try { const pics = await draw(set.map(q => q.job)); set.forEach((q, i) => q.ok(pics[i])); }
      catch (e) {
        if (e instanceof Halt) halt = e;
        if (set.length > 1 && !halt && !e.offline) { set.forEach(q => { q.job.solo = true; queue.push(q); }); continue; } // one passage may have been refused: try each alone
        set.forEach(q => q.no(e));
      }
    }
    running = false;
  }
  return { get, set, on, want, test, halted, looks, portraitPrompt, panelPrompt, portraitSheet, panelSheet, cut, clear: () => { while (queue.length) queue.pop().no(Object.assign(new Error('Stopped'), { skipped: true })); } };
})();
if (typeof module !== 'undefined') module.exports = Art;
