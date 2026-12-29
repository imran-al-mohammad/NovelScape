'use strict';
/* NovelScape: proofread.js
 * Spelling and grammar: Harper, on this device (js/harper-worker.js).
 * Pronouns and unclear sentences, only when asked for: the reader's own Cloudflare Worker.
 */
const Proofread = (() => {
  const MAX_CHARS = 18000;
  const INPUT_RATE = .293 / 1000000, OUTPUT_RATE = 2.253 / 1000000;
  function units(chapter, ci) {
    const out = [];
    chapter.blocks.forEach((b, bi) => {
      if (b.t === 'd') b.s.forEach((s, si) => out.push({ id: ci + '/' + bi + '/' + si, kind: s[0] === 't' ? 'tagged dialogue' : 'dialogue', text: s[1] }));
      else if (typeof b.x === 'string' && b.x) out.push({ id: ci + '/' + bi + '/x', kind: b.t === 'h' ? 'heading' : b.t === 'a' ? 'action' : 'prose', text: b.x });
    });
    return out;
  }
  function chunks(items) {
    const out = []; let part = [], size = 0;
    items.forEach(item => {
      const n = item.text.length + item.kind.length + 64;
      if (part.length && size + n > MAX_CHARS) { out.push(part); part = []; size = 0; }
      part.push(item); size += n;
    });
    if (part.length) out.push(part);
    return out;
  }
  function estimate(novel) {
    let chars = 0, count = 0;
    novel.chapters.forEach((c, ci) => { const q = chunks(units(c, ci)); count += q.length; q.forEach(g => g.forEach(x => { chars += x.text.length; })); });
    const tokens = Math.ceil(chars / 3.5), input = tokens + count * 450, output = tokens + count * 160;
    return { input, output, dollars: input * INPUT_RATE + output * OUTPUT_RATE, chunks: count };
  }

  /* ---------- Harper ---------- */
  // Rules that were wrong more often than right on real novels, or that would flatten the way characters talk.
  const OFF = new Set(['SplitWords', 'FeelFell', 'PronounVerbAgreement', 'Everyone', 'ItsPossessive', 'QuiteQuiet', 'MassNouns', 'MissingPreposition', 'DisjointPrefixes', 'NerveRacking', 'Gonna', 'Wanna', 'FillerWords', 'TheirToThere', 'SingleBe', 'OneOfTheSingular']);
  const OFF_KINDS = new Set(['Capitalization', 'Enhancement', 'Formatting', 'Readability', 'Redundancy', 'Regionalism', 'Style', 'WordChoice']);
  const WORD = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu, COMMON = /^(?:the|and|of|was|he|she|to|that|his|her|with|it|is|you|i|in)$/i;
  const DIALECTS = [
    ['British', /\b(?:colour|favour|honour|behaviour|neighbour|armour|harbour|grey|centre|defence|travell(?:ed|ing|er)|realis(?:e|ed|ing)|recognis(?:e|ed|ing)|apologis(?:e|ed|ing)|towards|whilst)(?:s|ed|ing|able|ite|ful)?\b/gi],
    ['American', /\b(?:color|favor|honor|behavior|neighbor|armor|harbor|gray|center|defense|travel(?:ed|ing|er)|realiz(?:e|ed|ing)|recogniz(?:e|ed|ing)|apologiz(?:e|ed|ing)|toward)(?:s|ed|ing|able|ite|ful)?\b/gi]
  ];
  /** Every word of the book with the number of times it appears, as written and in lower case. */
  function survey(novel) {
    const seen = new Map(), low = new Map(), votes = [0, 0]; const add = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    novel.chapters.forEach((c, ci) => units(c, ci).forEach(u => { for (const [w] of u.text.matchAll(WORD)) { add(seen, w); add(low, w.toLowerCase()); } DIALECTS.forEach(([, re], i) => { votes[i] += (u.text.match(re) || []).length; }); }));
    const names = new Set(novel.characters.flatMap(c => [c.name, ...(c.aliases || [])]).flatMap(n => String(n).toLowerCase().match(WORD) || []));
    return { seen, low, names, dialect: DIALECTS[votes[0] > votes[1] ? 0 : 1][0] };
  }
  function english(text) { const w = text.match(WORD) || []; return w.length < 20 || w.filter(x => COMMON.test(x)).length / w.length > .12; }
  /** One form for spellings that differ only by region, such as colour and color. */
  const plain = w => w.toLowerCase().replace(/our/g, 'or').replace(/is(?=e|i|a)/g, 'iz').replace(/ys(?=e|i)/g, 'yz').replace(/ll/g, 'l').replace(/re$/, 'er').replace(/ence$/, 'ense').replace(/ogue$/, 'og').replace(/grey/g, 'gray');
  /** The replacements worth showing for a Harper finding. None means: leave the text alone. */
  function judge(l, book, text) {
    const to = l.to.filter(t => t !== l.old).slice(0, 3), w = l.old;
    if (!to.length || OFF.has(l.rule) || OFF_KINDS.has(l.kind)) return [];
    if (text[l.at - 1] === '-' || text[l.at + w.length] === '-') return []; // a stammer or a sound: A-Aah!
    if (l.rule === 'AnA' && w === 'A' && /[\p{L}\d,] $/u.test(text.slice(0, l.at))) return []; // class A
    if (l.rule === 'RepeatedWords') return /^(the|a|an|of|to|and|in|on|at|is|was|with|his|my|for) \1$/i.test(w) ? to : []; // "no no" is speech
    if (l.rule === 'DiscourseMarkers' && !/^\p{Lu}/u.test(w)) return [];
    if (l.rule !== 'SpellCheck') return to;
    if (/^[—–…]|^\.\.\./.test(text.slice(l.at + w.length))) return []; // speech cut short: I'll be caref—
    const base = w.replace(/['’]s$/, ''), k = base.toLowerCase();
    if (/\p{Lu}/u.test(w) || /(.)\1\1/u.test(k) || book.names.has(k) || (book.low.get(k) || 0) + (book.low.get(k + "'s") || 0) + (book.low.get(k + '’s') || 0) > 2) return []; // a name, a sound, or a word the author keeps using
    return to.some(t => plain(t) === plain(w)) ? [] : to;
  }
  async function engine(signal) {
    try {
      const r = await fetch('vendor/harper/harper_wasm_bg.wasm', { signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
      return await WebAssembly.compile(await r.arrayBuffer());
    } catch (e) { if (e.name === 'AbortError') throw e; throw new Error('The spelling checker could not be loaded. Check your connection and try again.'); }
  }
  function openHarper(module) {
    let w, job = null;
    const fail = e => { const j = job; job = null; if (j) j.no(e); };
    const bad = (message, load) => Object.assign(new Error(message), { load });
    const start = () => {
      w = new Worker('js/harper-worker.js');
      w.onmessage = e => { const j = job, r = e.data; if (!j) return; if (r.error) return fail(bad('The spelling checker could not run. ' + r.error.slice(0, 160), r.load)); job = null; j.ok(r.lints); };
      w.onerror = () => fail(bad('The spelling checker could not be loaded. Check your connection and try again.', true));
      w.postMessage({ module });
    };
    start();
    return {
      check: (items, dialect) => new Promise((ok, no) => { job = { ok, no }; w.postMessage({ n: 0, dialect, items }); }),
      restart() { w.terminate(); start(); }, close(e) { w.terminate(); fail(e || new Error('Closed')); }
    };
  }
  function batches(items) { // small enough to show progress and to stop quickly
    const out = []; let part = [], size = 0;
    items.forEach(x => { if (part.length && size + x.text.length > 24000) { out.push(part); part = []; size = 0; } part.push({ id: x.id, text: x.text }); size += x.text.length; });
    if (part.length) out.push(part); return out;
  }
  /** Checks a whole book. Resolves to { pending, skipped, lost }. Pending edits: { id, at, old, text, choices, rule, reason }. */
  async function local(novel, signal, progress) {
    const book = survey(novel), work = [], found = [], pending = []; let skipped = 0, lost = 0, next = 0, done = 0, restarts = 0;
    novel.chapters.forEach((c, ci) => { const items = units(c, ci); if (items.length && !english(items.map(x => x.text).join(' '))) skipped++; else work.push(...batches(items)); });
    if (!work.length) return { pending, skipped, lost };
    progress(0, work.length); const module = await engine(signal); signal.throwIfAborted();
    // Each worker holds its own copy of the dictionary, so phones get one.
    const cores = navigator.hardwareConcurrency || 2, room = (navigator.deviceMemory || 4) >= 4 && !matchMedia('(pointer: coarse)').matches;
    const lanes = [...Array(Math.min(room ? Math.max(1, Math.min(4, cores - 2)) : 1, work.length))].map(() => openHarper(module)), stop = () => lanes.forEach(l => l.close(new DOMException('Stopped', 'AbortError')));
    const run = async (lane, items) => {
      try { return await lane.check(items, book.dialect); }
      catch (e) { // a crash inside Harper: start it again and narrow it down to the paragraph that caused it
        if (signal.aborted || e.load || ++restarts > 40) throw e; lane.restart();
        if (items.length === 1) { lost++; return []; }
        const m = items.length >> 1; return [...await run(lane, items.slice(0, m)), ...await run(lane, items.slice(m))];
      }
    };
    signal.addEventListener('abort', stop);
    try {
      await Promise.all(lanes.map(async lane => { while (next < work.length) { const i = next++; const lints = await run(lane, work[i]); signal.throwIfAborted(); found[i] = lints; progress(++done, work.length); } }));
    } finally { signal.removeEventListener('abort', stop); lanes.forEach(l => l.close()); }
    found.forEach((lints, i) => {
      const text = new Map(work[i].map((x, n) => [x.id, { n, s: x.text }])), end = {};
      lints.sort((a, b) => text.get(a.id).n - text.get(b.id).n || a.at - b.at).forEach(l => {
        if (l.at < (end[l.id] || 0)) return; // no two edits on the same words
        const to = judge(l, book, text.get(l.id).s); if (!to.length) return; end[l.id] = l.at + l.old.length;
        pending.push({ id: l.id, at: l.at, old: l.old, text: to[0], choices: to, rule: l.rule, reason: l.why });
      });
    });
    return { pending, skipped, lost };
  }
  /** The text with one edit made, or null when the words it was meant for are no longer there. Edits without a place replace the whole text. */
  function edit(text, x, to = x.text) { return x.at == null ? to : text.slice(x.at, x.at + x.old.length) === x.old ? text.slice(0, x.at) + to + text.slice(x.at + x.old.length) : null; }
  /** Moves later edits of the same text after one has been made. */
  function shift(list, x, to = x.text) { if (x.at != null) list.forEach(y => { if (y !== x && y.id === x.id && y.at > x.at) y.at += to.length - x.old.length; }); }

  /* ---------- Cloudflare ---------- */
  function parseResponse(j) {
    let value = j && j.response;
    if (typeof value === 'string') {
      value = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      try { value = JSON.parse(value); } catch { throw new Error('The proofreading model returned an unreadable result. Try again.'); }
    }
    if (!value || typeof value !== 'object') throw new Error('The proofreading model returned an empty result. Try again.');
    return value;
  }
  async function correct(url, pass, items, signal) {
    let r;
    try {
      r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Password': pass }, body: JSON.stringify({ proofread: true, items }), signal });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new Error('The Cloudflare Worker could not be reached. Check its address and your connection.');
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || (r.status === 401 ? 'The Cloudflare Worker did not accept the password. Check it in Settings.' : 'Cloudflare proofreading failed (' + r.status + ').'));
    const result = parseResponse(j), known = new Set(items.map(x => x.id));
    const clean = list => Array.isArray(list) ? list.filter(x => x && known.has(x.id) && typeof x.text === 'string').map(x => ({ id: x.id, text: x.text, reason: String(x.reason || '').slice(0, 240) })).filter(x => x.text.trim() && x.text.length <= 30000) : [];
    return [...new Map([...clean(result.spelling), ...clean(result.review)].map(x => [x.id, x])).values()]; // Workers deployed before 2.4 also send spelling
  }
  return { units, chunks, estimate, correct, local, survey, judge, edit, shift };
})();
