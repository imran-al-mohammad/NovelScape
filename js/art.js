'use strict';
/*
 * NovelScape: art.js
 * Pictures drawn from the book's own words by an image model of the reader's choice.
 *   gemini  Google Gemini API with the reader's own key. Portraits are sent along with
 *           each panel, so people keep the same face from scene to scene.
 *   free    Pollinations' keyless service. No account; slower, and faces can change.
 *   sketch  no model: the built-in drawings in sketch.js.
 * Settings, including the key, stay in this browser and are never written to Drive.
 */
const Art = (() => {
  const get = () => { try { return { engine: '', key: '', model: 'gemini-nano-banana-2.1', ...JSON.parse(localStorage.getItem('ns.art') || '{}') }; } catch { return { engine: '', key: '', model: 'gemini-nano-banana-2.1' }; } };
  const set = v => { const n = { ...get(), ...v }; try { localStorage.setItem('ns.art', JSON.stringify(n)); } catch { /* blocked */ } halted = ''; return n; };
  const on = () => { const c = get(); return !halted && (c.engine === 'free' || (c.engine === 'gemini' && !!c.key)); };
  let halted = ''; // set when a key or quota problem means every further try would fail too

  const STYLE = 'Black-and-white ink illustration in scratchboard style: white ink lines on a solid black background, dramatic high-contrast lighting, cinematic. No colour. No words, letters, captions, speech bubbles, signature or border.';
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
    return `${STYLE} One wide cinematic illustration of a single moment in a novel, wide shot, full of motion. Show exactly this, with the right person doing each action: "${clean(s.text, Math.round(max / 2))}"${who ? ` The people are: ${who}.` : ''} Where it happens: ${SET[s.set] || 'the place in the passage'}${s.night ? ', at night' : ''}${WX[s.weather] || ''}.${s.place ? ' From the book: ' + clean(s.place, Math.round(max / 7)) : ''}${s.before ? ` Just before this: ${clean(s.before, Math.round(max / 8))}.` : ''} Include the objects and weapons the passage names, and nobody it does not. No gore.`;
  }

  class Halt extends Error {}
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
  async function free(prompt, wide, seed) {
    const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?' + new URLSearchParams({ width: wide ? 1024 : 768, height: wide ? 576 : 768, seed, nologo: 'true' });
    for (let i = 0; ; i++) {
      let r; try { r = await fetch(url); } catch { r = null; }
      if (r && r.ok) { const b = await r.blob(); if (/^image\//.test(b.type)) return b; }
      if (r && (r.status === 401 || r.status === 402 || r.status === 403)) throw new Halt('The free picture service now asks for an account. Choose another option in Settings.');
      if (i >= 3) throw new Error('The free picture service is busy or unavailable.');
      await pause(6000 * (i + 1));
    }
  }
  // Models do not always return pure greyscale or the asked shape: finish every picture the same way.
  async function finish(blob, w, h) {
    const bmp = await createImageBitmap(blob), cv = document.createElement('canvas'), k = Math.max(w / bmp.width, h / bmp.height), c = cv.getContext('2d'); cv.width = w; cv.height = h; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.filter = 'grayscale(1)'; c.drawImage(bmp, (w - bmp.width * k) / 2, (h - bmp.height * k) * .4, bmp.width * k, bmp.height * k); bmp.close();
    return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('The picture could not be saved.')), 'image/jpeg', .88));
  }
  async function draw(job) {
    const c = get(), wide = job.type === 'panel', seed = Math.random() * 1e6 | 0; let blob;
    if (c.engine === 'gemini') {
      const refs = [], idx = []; if (wide) for (const p of job.people) { const f = p.picture && await p.picture(); if (f && refs.length < 4) { refs.push({ mime: f.type || 'image/jpeg', data: await b64(f) }); idx.push(refs.length); } else idx.push(0); }
      blob = await gemini(wide ? panelPrompt(job, 4000, idx) : portraitPrompt(job.person, 1200), wide, refs);
    } else blob = await free(wide ? panelPrompt(job, 1000) : portraitPrompt(job.person, 500), wide, seed);
    return wide ? finish(blob, 1200, 600) : finish(blob, 640, 640);
  }

  /* One picture at a time, newest request first, so what is on screen is drawn first. */
  const queue = []; let running = false;
  function want(job) { return new Promise((ok, no) => { queue.push({ job, ok, no }); run(); }); }
  async function run() { if (running) return; running = true; while (queue.length) { const q = queue.pop(); if (q.job.stale && q.job.stale()) { q.no(Object.assign(new Error('Skipped'), { skipped: true })); continue; } if (halted) { q.no(new Error(halted)); continue; } try { q.ok(await draw(q.job)); } catch (e) { if (e instanceof Halt) halted = e.message; q.no(e); } } running = false; }
  return { get, set, on, want, halted: () => halted, looks, portraitPrompt, panelPrompt, clear: () => { while (queue.length) queue.pop().no(Object.assign(new Error('Stopped'), { skipped: true })); } };
})();
if (typeof module !== 'undefined') module.exports = Art;
