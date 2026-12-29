'use strict';
/* NovelScape: comic.js
 * A cast of ready-drawn comic characters, posed on this device. No image model, no network once loaded.
 * Characters and backdrops: Jim Woodring for Microsoft Comic Chat (MIT, (c) Microsoft Corporation).
 * Pose selection and figure assembly adapted from Sans Comic (MIT, (c) 2026 Maximilian Stein). See vendor/comic/LICENSE.
 */
const Comic = (() => {
  const DIR = 'vendor/comic/', E = { HAPPY: 1, COY: 2, BORED: 3, SCARED: 4, SAD: 5, ANGRY: 6, SHOUT: 7, LAUGH: 8, NEUTRAL: 9, POINT: 11, LEAVE: 15, WALK: 16 };
  // What each one looks like, in the words nsTraits_ uses for the people in a book.
  const LOOK = {
    anna: { g: 'f', hair: 'dark', style: 'short' }, denise: { g: 'f', hair: 'dark', style: 'curly', age: 'young' }, margaret: { g: 'f', hair: 'dark', style: 'bun', build: 'broad' }, rebecca: { g: 'f', hair: 'light', style: 'curly' },
    susan: { g: 'f', hair: 'dark', style: 'long', hat: 'hat' }, veronica: { g: 'f', hair: 'mid', style: 'pony', age: 'young', hat: 'cap' }, kwensa: { g: 'f', age: 'old', build: 'broad', hat: 'crown' },
    armando: { g: 'm', hair: 'dark', beard: 'goatee', glasses: 1, hat: 'hat', build: 'thin' }, buck: { g: 'm', hair: 'mid', style: 'short', age: 'young', freckles: 1 }, dan: { g: 'm', hair: 'dark', style: 'short', wear: 'suit' }, kirby: { g: 'm', hair: 'dark', style: 'short', glasses: 1, age: 'young', wear: 'armor' },
    tongtyed: { g: 'm', hair: 'dark', style: 'curly', glasses: 1, build: 'broad' }, bolo: { g: 'm', hair: 'dark', hat: 'hat', wear: 'suit' }, cro: { g: 'm', hair: 'light', style: 'long', beard: 'full', build: 'broad', odd: 4 }, sage: { g: 'm', hair: 'grey', style: 'bald', beard: 'full', age: 'old', wear: 'cloak' }, kevin: { g: 'm', hair: 'dark', style: 'long', age: 'young', build: 'thin' }
  };
  const PLACE = { room: 'room', hall: 'pastoral', forest: 'pastoral', city: 'pastoral', mountain: 'volcano', sea: 'volcano', field: 'field', desert: 'field' };
  const FX = { punch: 'POW!', kick: 'WHAM!', slash: 'SLASH!', clash: 'CLANG!', thrust: 'SHNK!', shoot: 'BANG!', arrow: 'TWANG!', grapple: 'CRUNCH!', throw: 'WHOOSH!', dodge: 'SWISH!', fall: 'THUD!', explode: 'BOOM!', draw: 'SHING!' };
  let CH = null, AS = 2, going = null; const img = {}, tall = {};
  const picture = (key, src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { img[key] = i; ok(); }; i.onerror = () => no(new Error(src)); i.src = DIR + src; });
  /** Resolves to true when every character can be drawn. */
  function load() {
    return going || (going = (async () => {
      const r = await fetch(DIR + 'manifest.json'); if (!r.ok) throw new Error('HTTP ' + r.status); const m = await r.json();
      await Promise.all([...m.chars.map(c => picture(c.id, c.id + '.png')), ...[...new Set(Object.values(PLACE))].map(x => picture('bg-' + x, 'bg-' + x + '.jpg'))]);
      AS = m.scale; CH = Object.fromEntries(m.chars.map(c => [c.id, c])); return true;
    })().catch(() => { going = null; return false; }));
  }
  const ready = () => !!CH;
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------- casting ---------- */
  const WEIGHT = { hair: 3, style: 2, age: 3, glasses: 3, beard: 4, build: 2, hat: 2, wear: 1, freckles: 1 };
  /** Gives everyone a character: the nearest match to their description, shared only when all are taken. bump(id) moves on to the next best. */
  function assign(people, bump) {
    const used = {}, out = {};
    for (const p of people) {
      const t = p.traits || {}, r = rng(p.seed || 1), rank = Object.keys(LOOK).map(id => {
        const l = LOOK[id]; let s = r() * .9 - (used[id] || 0) * 9; if ((p.gender === 'm' || p.gender === 'f') && l.g !== p.gender) s -= 40; s -= l.odd || 0; // odd: a caveman, only for somebody who sounds like one
        for (const k in WEIGHT) if (t[k]) s += l[k] === t[k] ? WEIGHT[k] : l[k] ? -WEIGHT[k] / 2 : 0; else if (l[k] && (k === 'glasses' || k === 'beard' || k === 'age' || k === 'hat')) s -= 1;
        return [s, id];
      }).sort((a, b) => b[0] - a[0]);
      const id = rank[(bump(p.id) || 0) % rank.length][1]; used[id] = (used[id] || 0) + 1; out[p.id] = id;
    }
    return out;
  }
  /** The feeling in a line of dialogue: the narrator's words first, then what is said. */
  function mood(said, told = '') {
    const has = (re, s) => re.test(s);
    for (const [re, e] of [[/\b(?:laugh|chuckl|giggl|snicker|cackl)/i, E.LAUGH], [/\b(?:shout|yell|scream|roar|bellow|cried out)/i, E.SHOUT], [/\b(?:snarl|growl|snapped|glar|scowl|furious|angr|spat|hissed)/i, E.ANGRY], [/\b(?:sob|wept|weep|tears|sigh|sadly|mourn)/i, E.SAD], [/\b(?:trembl|stammer|stutter|gasp|shiver|frighten|terrified|nervous|gulp)/i, E.SCARED], [/\b(?:smirk|wink|teas|sly)/i, E.COY], [/\b(?:smil|grin|beam|cheer|happily)/i, E.HAPPY], [/\b(?:yawn|bored|shrug|drawl)/i, E.BORED]]) if (has(re, told)) return e;
    const letters = said.replace(/[^\p{L}]/gu, '');
    if (has(/\b(?:ha){2,}\b|\b(?:he){2,}\b|\bheh\b/i, said)) return E.LAUGH;
    if (has(/!!/, said) || (letters.length > 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase())) return E.SHOUT;
    if (has(/\b(?:damn|bastard|how dare|shut up|curse you|i hate)\b/i, said)) return E.ANGRY;
    if (has(/\b(?:sorry|forgive me|miss you)\b/i, said)) return E.SAD;
    if (has(/\b(?:oh no|help me|please don.t|run)\b!?/i, said) && /!/.test(said) || /^(\p{L})-\1/iu.test(said)) return E.SCARED;
    if (has(/\b(?:thank you|thanks|wonderful|congratulations|glad)\b/i, said)) return E.HAPPY;
    return E.NEUTRAL;
  }

  /* ---------- figures ---------- */
  function pick(recs, code, r) { const hits = recs.filter(x => x[1] === code); return !hits.length ? null : code === E.NEUTRAL || code >= 10 ? hits[Math.floor(r() * hits.length)] : hits.reduce((a, x) => x[2] > a[2] ? x : a); }
  function pose(ch, emo, gest, seed) {
    const r = rng(seed), near = { [E.LAUGH]: E.HAPPY, [E.SHOUT]: E.ANGRY, [E.SCARED]: E.SAD, [E.ANGRY]: E.SHOUT }[emo];
    const f = pick(ch.f, emo, r) || (near && pick(ch.f, near, r)) || pick(ch.f, E.NEUTRAL, r) || ch.f[0], t = (gest && pick(ch.t, gest, r)) || pick(ch.t, emo, r) || pick(ch.t, E.NEUTRAL, r) || ch.t[0];
    const body = { i: t[0], x: 0, y: 0 }, head = { i: f[0], x: t[3] + f[5] - f[3], y: t[4] + f[6] - f[4] }, parts = ch.flags & 4 ? [body, head] : [head, body];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; // the inked area
    for (const p of parts) { const b = ch.bb[p.i]; p.im = ch.im[p.i]; x0 = Math.min(x0, p.x + b[0] / AS); y0 = Math.min(y0, p.y + b[1] / AS); x1 = Math.max(x1, p.x + (b[0] + b[2]) / AS); y1 = Math.max(y1, p.y + (b[1] + b[3]) / AS); }
    for (const p of parts) { p.x -= x0; p.y -= y0; } const b = ch.bb[head.i];
    return { parts, W: x1 - x0, H: y1 - y0, head: { x: head.x + b[0] / AS, y: head.y + b[1] / AS, w: b[2] / AS, h: b[3] / AS } };
  }
  const height = ch => tall[ch.id] || (tall[ch.id] = pose(ch, E.NEUTRAL, 0, 1).H);
  const parts = (c, ch, q) => { for (const p of q.parts) c.drawImage(img[ch.id], ...p.im, p.x, p.y, p.im[2] / AS, p.im[3] / AS); };
  /** o: { x, feet, h: standing height, flip, turn, emo, gest, seed, dark } */
  function figure(c, id, o) {
    const ch = CH[id], q = pose(ch, o.emo, o.gest, o.seed), s = o.h / height(ch), pad = 6, cv = document.createElement('canvas'); cv.width = Math.ceil((q.W + pad * 2) * s); cv.height = Math.ceil((q.H + pad * 2) * s);
    const k = cv.getContext('2d'); k.imageSmoothingQuality = 'high'; k.scale(s, s); k.translate(pad, pad); parts(k, ch, q);
    if (o.dark) { k.globalCompositeOperation = 'source-atop'; k.fillStyle = '#0b0b0b'; k.fillRect(-pad, -pad, cv.width, cv.height); } // somebody the book does not name
    c.save(); c.translate(o.x, o.feet); c.rotate(o.turn || 0); if (o.flip) c.scale(-1, 1);
    if (o.dark) { c.shadowColor = '#fff'; c.shadowBlur = 14; } c.drawImage(cv, -cv.width / 2, -cv.height + pad * s); c.restore();
  }
  function portrait(cv, id, emo = E.NEUTRAL) {
    const c = cv.getContext('2d'), S = cv.width, ch = CH[id], q = pose(ch, emo, 0, 1), s = S * .7 / Math.max(q.head.h, q.head.w * .82);
    c.fillStyle = '#e9e9e9'; c.fillRect(0, 0, S, S); c.imageSmoothingQuality = 'high'; c.save(); c.translate(S / 2 - (q.head.x + q.head.w / 2) * s, S * .08 - q.head.y * s); c.scale(s, s); parts(c, ch, q); c.restore();
  }

  /* ---------- panels, 2000 x 1000 ---------- */
  function burst(c, x, y, word, size, r) {
    c.save(); c.translate(x, y); c.rotate((r() - .5) * .24); c.font = `700 ${size}px "Saira Extra Condensed", Impact, sans-serif`; const a = c.measureText(word).width / 2 + size * .5, b = size * .78, n = 26;
    c.beginPath(); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, k = i % 2 ? .98 : 1.3 + r() * .22; c.lineTo(Math.cos(t) * a * k, Math.sin(t) * b * k); } c.closePath();
    c.lineJoin = 'round'; c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 14; c.fill(); c.stroke(); c.fillStyle = '#000'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(word, 0, size * .05); c.restore();
  }
  function rays(c, x, y, r) { c.fillStyle = 'rgba(0,0,0,.8)'; for (let i = 0; i < 70; i++) { const t = r() * Math.PI * 2, a = 560 + r() * 260, w = .004 + r() * .011; c.beginPath(); c.moveTo(x + Math.cos(t) * a, y + Math.sin(t) * a * .62); c.lineTo(x + Math.cos(t - w) * 2300, y + Math.sin(t - w) * 2300); c.lineTo(x + Math.cos(t + w) * 2300, y + Math.sin(t + w) * 2300); c.fill(); } }
  /** g: the panel notes from parser.js. a, b: character ids, or null for somebody unnamed. */
  function panel(cv, g, a, b) {
    const c = cv.getContext('2d'), r = rng(g.s || 1), k = g.k, H = 850, bg = img['bg-' + (PLACE[g.e] || 'field')], who = Object.keys(LOOK), shade = who[(g.s || 0) % who.length];
    c.save(); c.scale(cv.width / 2000, cv.height / 1000); c.imageSmoothingQuality = 'high'; c.drawImage(bg, 0, -760, 2000, 2000);
    c.fillStyle = g.n ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.38)'; c.fillRect(0, 0, 2000, 1000);
    if (/punch|kick|slash|clash|thrust|shoot|explode|grapple/.test(k)) rays(c, 1000, 480, r);
    const A = { x: 620, feet: 965, h: H, emo: E.ANGRY, seed: g.s, dark: !a }, Z = { x: 1390, feet: 965, h: H, flip: true, emo: E.SCARED, seed: g.s + 7, dark: !b }, both = a && b && a === b ? null : b;
    let at = [1000, 330], alone = false;
    if (k === 'eyes') { A.h = Z.h = 2300; A.feet = Z.feet = 2330; A.x = 560; Z.x = 1440; Z.emo = E.ANGRY; }
    else if (/punch|kick|slash|thrust|grapple/.test(k)) { A.x = 500; A.turn = .14; A.emo = E.SHOUT; A.gest = E.POINT; Z.turn = .16; Z.x = 1480; at = [1000, 660]; }
    else if (k === 'clash') { A.x = 480; Z.x = 1520; A.turn = .12; Z.turn = -.12; A.emo = Z.emo = E.ANGRY; A.gest = Z.gest = E.POINT; at = [1000, 660]; }
    else if (/shoot|arrow|throw/.test(k)) { A.x = 460; A.gest = E.POINT; Z.x = 1540; Z.turn = .18; at = [990, 400]; }
    else if (k === 'dodge') { A.x = 600; A.turn = -.24; A.emo = E.SCARED; Z.emo = E.ANGRY; Z.gest = E.POINT; Z.x = 1500; Z.turn = -.1; at = [1030, 660]; }
    else if (k === 'fall') { A.x = 330; A.feet = 860; A.turn = 1.35; A.emo = E.SAD; Z.emo = E.NEUTRAL; Z.x = 1500; at = [900, 330]; }
    else if (k === 'run') { A.x = 560; A.flip = true; A.gest = E.WALK; A.emo = E.SCARED; A.turn = -.1; Z.emo = E.ANGRY; Z.gest = E.WALK; Z.turn = -.08; }
    else if (k === 'explode') { A.x = 360; A.turn = -.2; A.emo = E.SCARED; Z.x = 1640; Z.turn = .2; at = [1000, 430]; }
    else if (k === 'draw') { A.gest = E.POINT; Z.emo = E.SCARED; at = [1000, 300]; }
    if (g.b == null && /run|fall|dodge|draw|stand|explode/.test(k)) alone = true;
    if (alone && k !== 'fall') { A.x = k === 'explode' ? 480 : 760; at = [k === 'explode' ? 1330 : 1360, 340]; }
    if (!alone) figure(c, both || (a === shade ? who[(who.indexOf(shade) + 1) % who.length] : shade), Object.assign(Z, { dark: !both }));
    figure(c, a || shade, A);
    if (g.r === 'rain') { c.strokeStyle = g.n ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.5)'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 170; i++) { const x = r() * 2200, y = r() * 1000, l = 40 + r() * 60; c.moveTo(x, y); c.lineTo(x - l * .35, y + l); } c.stroke(); }
    if (g.r === 'snow') { c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; for (let i = 0; i < 130; i++) { c.beginPath(); c.arc(r() * 2000, r() * 1000, 4 + r() * 7, 0, 7); c.fill(); c.stroke(); } }
    if (g.r === 'fog') { const f = c.createLinearGradient(0, 450, 0, 1000); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(255,255,255,.8)'); c.fillStyle = f; c.fillRect(0, 0, 2000, 1000); }
    if (FX[k]) burst(c, at[0], at[1], FX[k], k === 'explode' ? 230 : 135, r);
    c.strokeStyle = '#000'; c.lineWidth = 16; c.strokeRect(0, 0, 2000, 1000); c.restore();
  }
  return { load, ready, assign, mood, portrait, panel };
})();
if (typeof module !== 'undefined') module.exports = Comic;
