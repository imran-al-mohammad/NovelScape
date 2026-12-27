/*
 * NovelScape sketch engine: procedural scratchboard ink, white line on black.
 * Everything is drawn on a canvas from a small spec plus a seed, so the same
 * character or panel always comes out the same. No network, no image model.
 *   Sketch.portrait(canvas, {gender, traits, seed})
 *   Sketch.panel(canvas, spec, castLookup)
 */
const Sketch = (() => {
  const TAU = Math.PI * 2, rad = d => d * Math.PI / 180;
  function rng(seed) { let a = (seed * 2654435761) >>> 0 || 7; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function spline(p, step = 7, closed) {
    if (p.length < 3 && !closed) { const [a, b] = p, n = Math.max(2, Math.hypot(b[0] - a[0], b[1] - a[1]) / step | 0), o = []; for (let i = 0; i <= n; i++) o.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return o; }
    const o = [], n = p.length, g = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), k = Math.max(2, Math.hypot(c[0] - b[0], c[1] - b[1]) / step | 0);
      for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); }
    }
    o.push(closed ? o[0] : p[n - 1]); return o;
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const at = (c, t) => { const i = t * (c.length - 1), k = Math.min(c.length - 2, i | 0); return mix(c[k], c[k + 1], i - k); };

  class Pen {
    constructor(ctx, r, k = 1) { this.c = ctx; this.r = r; this.k = k; } // k thickens the line for small sizes
    n(a) { return (this.r() - .5) * 2 * a; }
    // A pressure-sensitive stroke: tapered ends, slight wobble.
    line(p, w = 2, a = 1, o = {}) {
      const s = spline(p, o.step || 7, o.closed), n = s.length, c = this.c, L = [], R = [], j = o.j ?? .5, ph = this.r() * 9, taper = o.taper ?? 1;
      for (let i = 0; i < n; i++) {
        const q = s[Math.min(n - 1, i + 1)], b = s[Math.max(0, i - 1)], dx = q[0] - b[0], dy = q[1] - b[1], l = Math.hypot(dx, dy) || 1, t = i / (n - 1);
        const press = o.closed ? .8 + .3 * Math.sin(t * 7 + ph) : (1 - taper) + taper * Math.pow(Math.sin(Math.PI * Math.min(.97, Math.max(.03, o.out ? .5 + t / 2 : t))), .6);
        const h = w * this.k * .5 * press * (.85 + .25 * Math.sin(i * .5 + ph)), x = s[i][0] + this.n(j) * .5, y = s[i][1] + this.n(j) * .5;
        L.push([x - dy / l * h, y + dx / l * h]); R.push([x + dy / l * h, y - dx / l * h]);
      }
      c.globalAlpha = Math.min(1, a * (.55 + .45 * this.k)); c.fillStyle = o.c || '#fff'; c.beginPath(); L.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); for (let i = n - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]); c.closePath(); c.fill(); c.globalAlpha = 1;
    }
    trace(p, closed = true, step) { const c = this.c; c.beginPath(); spline(p, step || 7, closed).forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); if (closed) c.closePath(); }
    fill(p, col = '#000', a = 1, smooth = true) { const c = this.c; c.globalAlpha = a; c.fillStyle = col; if (smooth) this.trace(p); else { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); } c.fill(); c.globalAlpha = 1; }
    shape(p, w = 2, a = 1, o = {}) { this.fill(p); this.line(p, w, a, { closed: true, ...o }); if (o.twice) this.line(p.map(q => [q[0] + this.n(1.6), q[1] + this.n(1.6)]), w * .5, a * .6, { closed: true }); }
    clip(p, fn, smooth = true) { const c = this.c; c.save(); if (smooth) this.trace(p); else { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); } c.clip(); fn(); c.restore(); }
    // Parallel hatching inside a shape. from/to pick the lit band across the shape (0..1).
    hatch(p, ang, gap, o = {}) {
      const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2, ca = Math.cos(ang), sa = Math.sin(ang), f = o.from ?? 0, t = o.to ?? 1;
      this.clip(p, () => { for (let d = -R; d < R; d += gap * (.75 + this.r() * .5)) { const a = -R + 2 * R * Math.max(0, f + this.n(.05)), b = -R + 2 * R * Math.min(1, t + this.n(.08)), X = cx - sa * d, Y = cy + ca * d; this.line([[X + ca * a, Y + sa * a], [X + ca * (a + b) / 2 + this.n(2), Y + sa * (a + b) / 2 + this.n(2) + (o.bow || 0)], [X + ca * b, Y + sa * b]], o.w || 1.2, (o.a || .8) * (.6 + this.r() * .4), { step: 12, out: o.out }); } });
    }
    // Strands flowing between two guide curves: hair, beards, cloth.
    ribbon(A, B, n, w = 1.2, a = .8, o = {}) {
      const p = spline(A), q = spline(B);
      if (o.fill !== false) this.fill(p.concat(q.slice().reverse()), '#000', 1, false);
      for (let i = 0; i < n; i++) { const u = o.even ? i / (n - 1) : this.r(), s = o.full ? 0 : this.r() * .35, e = o.full ? 1 : 1 - this.r() * .35, pts = []; for (let k = 0; k <= 5; k++) { const t = s + (e - s) * k / 5; pts.push(mix(at(p, t), at(q, t), Math.min(1, Math.max(0, u + this.n(.03)))).map(v => v + this.n(o.j ?? 1))); } this.line(pts, w * (.6 + this.r() * .8), a * (.5 + this.r() * .5)); }
    }
    glow(x, y, r, a) { const c = this.c, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  }

  /* ------------------------------ portraits ------------------------------ */
  function setup(cv, W, H) { const s = cv.width / W, c = cv.getContext('2d'); c.setTransform(s, 0, 0, s, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.lineJoin = 'round'; return c; }

  function look(ch) {
    const r = rng((ch.seed || 1) + 11), t = ch.traits || {}, f = ch.gender === 'f', m = ch.gender === 'm', age = t.age || 'adult', pick = a => a[r() * a.length | 0];
    return {
      f, m, age, hair: t.hair || (age === 'old' ? 'grey' : pick(['dark', 'dark', 'mid', 'light'])),
      style: t.style || (f ? pick(['long', 'long', 'bun', 'pony', 'curly', 'short']) : m ? (age === 'old' ? pick(['short', 'bald', 'short']) : pick(['short', 'short', 'swept', 'curly'])) : pick(['short', 'swept', 'curly'])),
      beard: t.beard || (m && age !== 'young' && r() < .25 ? pick(['stubble', 'moustache', 'full']) : ''), glasses: t.glasses, scar: t.scar, patch: t.patch, freckles: t.freckles, hat: t.hat || '',
      build: t.build || pick(['', '', 'thin', 'broad']), wear: t.wear || pick(['coat', 'shirt', 'suit', 'cloak', 'shirt'])
    };
  }

  function portrait(cv, ch, small) {
    const c = setup(cv, 400, 400), r = rng(ch.seed || 1), p = new Pen(c, r, small ? 1.65 : 1), L = look(ch), X = 200, side = r() < .5 ? -1 : 1; // side = where the light comes from
    const kid = L.age === 'young', old = L.age === 'old', wide = (L.build === 'broad' ? 7 : L.build === 'thin' ? -6 : 0) + (L.f ? -4 : 2), hw = 66 + wide, chin = (kid ? 256 : 270) + (L.f ? -4 : 2) + p.n(4), top = 84, eye = kid ? 192 : 184, turn = side * (4 + r() * 5);
    const dens = { light: 1.7, grey: 1.35, mid: .85, dark: .5 }[L.hair] || .7, ha = { light: .95, grey: .85, mid: .8, dark: .75 }[L.hair];
    const S = (dx, y) => [X + dx, y];
    c.translate(200, 188); const zoom = small ? 1.38 : 1.2; c.scale(zoom, zoom); c.translate(-200, small ? -190 : -196); // tight crop: portraits are read small

    // light behind the shadow side, so the dark edge reads against the ground
    for (let i = 0; i < 46; i++) { const y = 40 + i * 7 + p.n(2), l = 40 + r() * 70, x = X - side * (118 + r() * 26); p.line([[x, y], [x - side * l * .5, y + p.n(2)], [x - side * l, y + p.n(3)]], 1, .16 + r() * .2, { out: true }); }

    // hair behind the head
    const longish = L.style === 'long', bw = L.style === 'curly' && L.f;
    if (longish) for (const s of [-1, 1]) p.ribbon([S(s * 30, top), S(s * (hw + 22), 140), S(s * (hw + 28), 230), S(s * (hw + 18), 335)], [S(0, 120), S(s * 20, 180), S(s * 30, 260), S(s * 34, 340)], 34 * dens, 1.3, ha * .7);
    if (L.style === 'pony') p.ribbon([S(-side * 40, 110), S(-side * (hw + 48), 150), S(-side * (hw + 46), 240), S(-side * (hw + 20), 310)], [S(-side * 40, 130), S(-side * (hw + 16), 170), S(-side * (hw + 14), 240), S(-side * (hw + 18), 305)], 26 * dens, 1.3, ha);
    if (L.style === 'bun') { const b = [S(-34, 74), S(0, 44), S(34, 74), S(0, 100)]; p.shape(b, 2.2, .9); p.clip(b, () => { for (let i = 0; i < 16 * dens + 6; i++) { const q = r() * 30; p.line([S(-q, 98), S(-q * 1.1 + p.n(3), 72), S(p.n(4), 50)], 1.1, ha * .8); p.line([S(q, 98), S(q * 1.1 + p.n(3), 72), S(p.n(4), 50)], 1.1, ha * .8); } }); }

    // neck and shoulders
    c.save(); c.translate(0, -16);
    const nw = L.f ? 25 : 35 + wide * .4, sh = (L.f ? 112 : 136) + wide * 1.5 - (kid ? 26 : 0);
    const body = [S(-sh - 18, 420), S(-sh, 352), S(-sh * .62, 322), S(-nw - 8, 306), S(0, 318), S(nw + 8, 306), S(sh * .62, 322), S(sh, 352), S(sh + 18, 420)];
    p.fill(body, '#000', 1); p.line(body.slice(0, 4), 2.6); p.line(body.slice(5), 2.6);
    const neck = [S(-nw, 236), S(-nw + 2, 290), S(-nw - 12, 322), S(0, 344), S(nw + 12, 322), S(nw - 2, 290), S(nw, 236)];
    p.fill(neck, '#000', 1); p.line([S(-nw, 250), S(-nw + 2, 288), S(-nw - 12, 316)], 2); p.line([S(nw, 250), S(nw - 2, 288), S(nw + 12, 316)], 2);
    p.line([S(-nw * .5, 292), S(-5, 332)], 1.1, .6); p.line([S(nw * .5, 292), S(5, 332)], 1.1, .6);
    p.hatch([S(-nw, 258), S(nw, 258), S(nw, 296), S(-nw, 296)], rad(8), 5, side < 0 ? { to: .45, a: .5 } : { from: .55, a: .5 });
    const litB = side < 0 ? { to: .42 } : { from: .58 };
    if (L.wear === 'coat') {
      for (const s of [-1, 1]) { const lap = [S(s * (nw + 2), 288), S(s * (nw + 34), 306), S(s * (nw + 46), 352), S(s * 20, 420), S(s * 4, 392), S(s * (nw - 4), 326)]; p.shape(lap, 2.4, 1); p.hatch(lap, rad(62 * s), 6, { a: s === side ? .85 : .3, w: 1.2 }); }
      p.hatch(body, rad(-68 * side), 8, { ...litB, a: .5 });
    } else if (L.wear === 'suit') {
      for (const s of [-1, 1]) { p.shape([S(s * (nw - 4), 300), S(s * (nw + 14), 318), S(s * 14, 352), S(0, 334)], 1.8); const lap = [S(s * (nw + 12), 314), S(s * (nw + 44), 342), S(s * (nw + 24), 362), S(s * 12, 420), S(s * 12, 356)]; p.shape(lap, 2.1); p.hatch(lap, rad(70 * s), 6, { a: s === side ? .75 : .25 }); }
      p.shape([S(-8, 338), S(8, 338), S(12, 420), S(-12, 420)], 1.6); p.hatch([S(-8, 338), S(8, 338), S(12, 420), S(-12, 420)], rad(35), 5, { a: .8 }); p.hatch(body, rad(-72 * side), 9, { ...litB, a: .4 });
    } else if (L.wear === 'cloak') {
      p.ribbon([S(-nw - 6, 300), S(-sh * .7, 330), S(-sh - 10, 420)], [S(nw + 4, 300), S(6, 372), S(-20, 430)], 26, 1.3, .65); p.ribbon([S(nw + 6, 300), S(sh * .7, 330), S(sh + 10, 420)], [S(-nw - 4, 300), S(-6, 372), S(20, 430)], 26, 1.3, .65);
      p.shape([S(-9, 368), S(0, 358), S(9, 368), S(0, 380)], 2);
    } else if (L.wear === 'armor') {
      p.shape([S(-nw - 14, 304), S(0, 336), S(nw + 14, 304), S(nw + 18, 330), S(0, 362), S(-nw - 18, 330)], 2.4);
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const q = [S(s * (sh * .55), 322 + k * 22), S(s * (sh + 4), 342 + k * 24), S(s * (sh + 12), 374 + k * 24), S(s * (sh * .55), 352 + k * 22)]; p.shape(q, 2); if (s === side) p.hatch(q, rad(80), 5, { a: .6 }); }
      p.line([S(0, 362), S(0, 420)], 1.8);
    } else {
      p.shape([S(-nw - 12, 310), S(0, 352), S(nw + 12, 310), S(nw + 18, 322), S(0, 368), S(-nw - 18, 322)], 1.9); p.hatch(body, rad(-66 * side), 8, { ...litB, a: .55 }); p.line([S(0, 368), S(p.n(4), 420)], 1.4, .7);
    }

    c.restore();
    // head
    const jaw = (L.f ? .60 : .74) + (L.build === 'broad' ? .09 : L.build === 'thin' ? -.07 : 0) + p.n(.03), ch2 = L.f ? 15 : 23 + wide;
    const headP = [S(0, top), S(hw * .7, top + 13), S(hw, 142), S(hw * .98, 190), S(hw * (jaw + .13), chin - 40), S(ch2 + 9, chin - 8), S(0, chin), S(-ch2 - 9, chin - 8), S(-hw * (jaw + .13), chin - 40), S(-hw * .98, 190), S(-hw, 142), S(-hw * .7, top + 13)];
    for (const s of [-1, 1]) if (!(longish && !L.hat) || s === side) { const e = [S(s * hw * .95, 172), S(s * (hw + 13), 170), S(s * (hw + 12), 192), S(s * (hw + 3), 212), S(s * hw * .9, 206)]; p.shape(e, 1.9); p.line([S(s * (hw + 7), 178), S(s * (hw + 5), 194), S(s * hw, 202)], 1.1, .7); }
    p.shape(headP, 2.7, 1);
    const Z = turn; // features drift toward the light
    // lit planes: cheek, forehead, jaw, nose
    const lit = s => s === side;
    p.clip(headP, () => {
      const cheek = [S(side * 26 + Z, 206), S(side * hw * .8, 194), S(side * hw * 1.0, 204), S(side * hw * .8, 238), S(side * 40, chin - 14), S(side * 26, 244)];
      p.hatch(cheek, rad(side * -52), 4.6, { a: .62, w: 1.15 });
      p.hatch([S(side * 8, 118), S(side * hw * .8, 124), S(side * hw * .95, 160), S(side * 14, 158)], rad(side * -14), 5.5, { a: .42, w: 1.05 });
      p.hatch([S(-side * hw * .98, 206), S(-side * hw * .8, 208), S(-side * hw * .55, 246), S(-side * hw * .8, 246)], rad(side * 58), 6, { a: .3, w: 1 });
      p.hatch([S(-14, chin - 22), S(14, chin - 22), S(10, chin - 3), S(-10, chin - 3)], rad(4), 4.5, { a: .4, w: 1 });
      if ((L.build === 'thin' && !L.f) || old) for (const s of [-1, 1]) p.line([S(s * hw * .8, 206), S(s * hw * .6, 224), S(s * hw * .52, 246)], 1.6, .7);
    });

    // eyes
    const ex = hw * .43, ew = kid ? 17 : 15.5, mood = p.n(1);
    for (const s of [-1, 1]) {
      const cx = X + s * ex + Z * .8, cy = eye;
      p.clip([[cx - ew, cy + 1], [cx, cy - 6.4 - (L.f || kid ? 1.6 : 0)], [cx + ew, cy], [cx, cy + 5]], () => { p.fill([[cx - ew, cy + 1], [cx, cy - 10], [cx + ew, cy], [cx, cy + 7]], '#fff', .93); const ix = cx + Z * .25; c.fillStyle = '#000'; c.beginPath(); c.arc(ix, cy - 1, kid ? 7.8 : 7.2, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = .8; c.globalAlpha = .7; c.beginPath(); c.arc(ix, cy - 1, 4.4, .4, 2.6); c.stroke(); c.globalAlpha = 1; c.fillStyle = '#fff'; c.beginPath(); c.arc(ix + side * 2.2, cy - 3.6, 1.8, 0, TAU); c.fill(); });
      p.line([[cx - ew - 2, cy + 3], [cx - ew * .4, cy - 5 - (L.f || kid ? 1.6 : 0)], [cx + ew * .4, cy - 5 - (L.f || kid ? 1.6 : 0)], [cx + ew + 2, cy + 1]], 2.9, 1, { taper: .8 });
      p.line([[cx - ew * .7, cy + 7], [cx, cy + 9], [cx + ew * .8, cy + 5]], 1.1, .6);
      p.line([[cx - ew, cy - 7], [cx, cy - 11], [cx + ew, cy - 7]], 1.1, .55);
      if (L.f) p.line([[cx + s * ew, cy], [cx + s * (ew + 6), cy - 5]], 1.8, .9);
      const by = cy - (L.f ? 21 : 18), bt = L.f ? 2.6 : 4.2;
      for (let k = 0; k < (L.f ? 3 : 5); k++) p.line([[cx - s * (ew - 1), by + 5 - mood * 2 + p.n(1)], [cx + s * 3, by - 2 + p.n(1.4)], [cx + s * (ew + 5), by + 4 + p.n(1)]], bt * .6, L.hair === 'dark' ? .85 : 1);
      if (old) { p.line([[cx - ew, cy + 11], [cx, cy + 15], [cx + ew * .8, cy + 11]], 1.1, .6); for (let k = -1; k < 2; k++) p.line([[cx + s * (ew + 4), cy + k * 3], [cx + s * (ew + 13), cy + k * 6]], 1, .55); }
    }
    if (old) for (let k = 0; k < 3; k++) p.line([S(-26 + Z, 136 + k * 8), S(Z, 133 + k * 8 + p.n(1)), S(26 + Z, 136 + k * 8)], 1.1, .45);

    // nose, mouth
    const ny = kid ? 219 : 224, nb = L.f || kid ? 9 : 12.5, q = -side;
    p.line([S(q * 7 + Z, eye - 6), S(q * 5 + Z * 1.3, eye + 14), S(q * (nb - 2) + Z * 1.4, ny - 8), S(q * nb + Z * 1.4, ny - 1)], 1.8, .85);
    p.line([S(-nb + Z * 1.4, ny - 2), S(-nb * .5 + Z * 1.4, ny + 3), S(Z * 1.4, ny + 4), S(nb * .5 + Z * 1.4, ny + 3), S(nb + Z * 1.4, ny - 2)], 2, .95);
    p.hatch([S(side * 1 + Z * 1.3, eye + 8), S(side * 7 + Z * 1.3, eye + 12), S(side * nb + Z * 1.4, ny - 4), S(side * 1 + Z * 1.4, ny)], rad(78), 3.6, { a: .55, w: 1 });
    const my = ny + (chin - ny) * .42, mw = (L.f ? 17 : 21) + p.n(2), smile = p.n(3);
    p.line([S(-mw + Z, my - smile), S(-mw * .4 + Z, my - 1), S(Z, my + 1.5), S(mw * .4 + Z, my - 1), S(mw + Z, my - smile)], 2.5, 1);
    p.line([S(-mw * .7 + Z, my - 3), S(-4 + Z, my - (L.f ? 7 : 5)), S(Z, my - 4), S(4 + Z, my - (L.f ? 7 : 5)), S(mw * .7 + Z, my - 3)], 1.2, .7);
    const lip = [S(-mw * .7 + Z, my + 2), S(Z, my + 4), S(mw * .7 + Z, my + 2), S(Z, my + (L.f ? 12 : 9))]; p.line([lip[0], S(Z, my + (L.f ? 11 : 9)), lip[2]], 1.5, .75); if (L.f) p.hatch(lip, rad(80), 3, { a: .65, w: 1 });
    p.line([S(-9 + Z, chin - 13), S(Z, chin - 15), S(9 + Z, chin - 13)], 1.2, .5);
    if (old || (L.build === 'thin' && !L.f)) for (const s of [-1, 1]) p.line([S(s * (nb + 5) + Z, ny), S(s * (mw + 5) + Z, my - 6), S(s * (mw + 6) + Z, my + 6)], 1.4, .65);
    if (L.freckles) for (let i = 0; i < 26; i++) { const s = r() < .5 ? -1 : 1; c.globalAlpha = .75; c.fillStyle = '#fff'; c.beginPath(); c.arc(X + Z + s * (12 + r() * 30), 206 + r() * 17, .9 + r() * .7, 0, TAU); c.fill(); c.globalAlpha = 1; }
    if (L.scar) { const s = side, a = S(s * (ex + 7) + Z, eye + 12), b = S(s * (ex - 9) + Z, eye + 52); p.line([a, mix(a, b, .5).map(v => v + 2), b], 6, 1, { c: '#000' }); p.line([a, mix(a, b, .5).map(v => v + 2), b], 2.7); for (let k = .15; k < .95; k += .2) { const m = mix(a, b, k); p.line([[m[0] - 6, m[1] - 2], [m[0] + 6, m[1] + 3]], 1.3, .9); } }

    // beard
    const col = L.hair === 'dark' ? .62 : ha;
    if (L.beard === 'full') {
      const ex2 = old ? 30 : 15;
      const bd = [S(-hw * .97, 200), S(-hw * .9, 244), S(-ch2 - 20, chin + ex2 * .7), S(0, chin + ex2), S(ch2 + 20, chin + ex2 * .7), S(hw * .9, 244), S(hw * .97, 200), S(hw * .74, 226), S(mw + 11 + Z, my - 9), S(Z, my - 8), S(-mw - 11 + Z, my - 9), S(-hw * .74, 226)];
      p.fill(bd); p.clip(bd, () => { for (let i = 0; i < 230 * (dens * .5 + .5); i++) { const u = p.n(1), v = r(), x = u * hw * .92, y0 = 206 + v * (chin - 200), l = 16 + r() * 15; p.line([S(x, y0), S(x * .95 + p.n(2), y0 + l * .5), S(x * .84, y0 + l)], 1.35, col * (.5 + r() * .5) * (Math.sign(u) === side || Math.abs(u) < .3 ? 1 : .55)); } });
      const mo = [S(-mw * .8 + Z, my), S(Z, my - 1), S(mw * .8 + Z, my), S(Z, my + 8)]; p.fill(mo); p.line([mo[0], S(Z, my + 2), mo[2]], 2.4); p.line([S(-mw * .5 + Z, my + 7), S(Z, my + 9), S(mw * .5 + Z, my + 7)], 1.3, .8);
    }
    if (L.beard === 'goatee') { const g = [S(-13 + Z, my + 12), S(13 + Z, my + 12), S(9 + Z * .6, chin + 9), S(-9 + Z * .6, chin + 9)]; p.fill(g); p.clip(g, () => { for (let i = 0; i < 46; i++) { const x = p.n(13); p.line([S(x + Z, my + 10 + r() * 12), S(x * .7 + Z * .7, chin + 8)], 1.3, col); } }); }
    if (/full|goatee|moustache/.test(L.beard)) for (const s of [-1, 1]) p.ribbon([S(s * 1 + Z, ny + 6), S(s * mw * .7 + Z, my - 10), S(s * (mw + 13) + Z, my + 7)], [S(s * 1 + Z, my - 3), S(s * mw * .6 + Z, my - 1), S(s * (mw + 9) + Z, my + 8)], 24, 1.5, Math.max(col, .8), { full: 1 });
    if (L.beard === 'stubble') p.clip(headP, () => { for (let i = 0; i < 190; i++) { const u = p.n(1), y = 226 + r() * 48; if (Math.abs(u) < .35 && y < my + 9 && y > my - 6) continue; p.line([S(u * hw * .85, y), S(u * hw * .84, y + 4)], 1, .5); } });

    // hair in front
    const part = p.n(26), line = L.f || kid ? 122 : (old ? 112 : 118);
    if (L.style !== 'bald' && !/hood|helmet/.test(L.hat)) {
      if (L.style === 'curly') {
        const blobs = []; for (let i = 0; i < 90; i++) { const a = Math.PI * (1.02 + .96 * (i / 89)) * 1, rr = 1 + p.n(.12); blobs.push([X + Math.cos(a) * (hw + 6) * rr, 156 + Math.sin(a) * 74 * rr]); }
        if (bw) for (const s of [-1, 1]) for (let i = 0; i < 26; i++) blobs.push([X + s * (hw + 8 + p.n(13)), 150 + i * 5.5]);
        for (let i = 0; i < 70; i++) { const a = Math.PI * (1.08 + .84 * r()), d = .72 + r() * .3; blobs.push([X + Math.cos(a) * hw * d, 158 + Math.sin(a) * 66 * d]); }
        for (const b of blobs) { const R = 8 + r() * 6; c.fillStyle = '#000'; c.beginPath(); c.arc(b[0], b[1], R, 0, TAU); c.fill(); const a0 = r() * TAU, sp = []; for (let k = 0; k < 7; k++) { const a = a0 + k * .85, q2 = R * (1 - k * .09); sp.push([b[0] + Math.cos(a) * q2, b[1] + Math.sin(a) * q2]); } p.line(sp, 1.6, ha * (Math.sign(b[0] - X) === side ? 1 : .65)); if (dens > 1) p.line(sp.map(q => mix(q, b, .4)), 1.1, ha * .8); }
      } else {
        const low = L.f ? 214 : 176, lift = L.style === 'swept' ? 16 : 8;
        for (const s of [-1, 1]) {
          const A = [S(part, top - lift), S(s * hw * .62 + part * .3, top - lift + 6), S(s * (hw + 9), 134), S(s * (hw + (longish ? 12 : 6)), longish ? 200 : low)], B = [S(part + s * 2, line), S(s * hw * .5 + part * .4, line + (L.f ? 2 : 5)), S(s * hw * (L.f ? .86 : .9), 150), S(s * hw * (longish ? .92 : 1), longish ? 206 : low + 4)];
          p.ribbon(A, B, 62 * dens + 10, 1.5, ha * (s === side ? 1 : .62)); p.line(A, 2.3, 1); p.line(B, 1.4, .6);
          if (longish) p.ribbon([S(s * (hw + 9), 180), S(s * (hw + 22), 250), S(s * (hw + 26), 330), S(s * (hw + 14), 402)], [S(s * hw * .92, 190), S(s * (hw - 3), 250), S(s * (hw - 14), 320), S(s * (hw - 20), 396)], 44 * dens + 8, 1.5, ha * (s === side ? 1 : .62));
        }
        if (L.style === 'swept') for (let i = 0; i < 26; i++) p.line([S(part + p.n(18), line - 2), S(part - side * 20 + p.n(16), top - 6 + p.n(6)), S(part - side * (50 + r() * 26), top - 2 + r() * 18)], 1.7, ha * .9);
        if (L.style === 'short') for (let i = 0; i < 14; i++) { const s = r() < .5 ? -1 : 1; p.line([S(part + s * r() * 40, line - 16), S(part + s * r() * 44, line + 2 + r() * 9)], 1.7, ha * .85); }
      }
      if (L.style === 'braid') for (let i = 0; i < 9; i++) { const y = 212 + i * 21, x = X + side * (hw + 8 + Math.sin(i * .5) * 5 - i * 3), w = 15 - i * .5; for (const s of [-1, 1]) { const k = [[x + s * w, y - 9], [x + s * w * .9, y + 6], [x - s * 3, y + 15], [x - s * 1, y + 1]]; p.shape(k, 1.6); p.hatch(k, rad(s * 55), 3.6 / Math.max(.6, dens), { a: ha * .8, w: 1 }); } }
    } else if (L.style === 'bald' && !L.hat) { p.hatch([S(side * 6, 92), S(side * 44, 104), S(side * 52, 130), S(side * 12, 118)], rad(side * -20), 5, { a: .55 }); p.line([S(-hw * .6, 116), S(-hw * .2, 110), S(hw * .3, 114)], 1, .3); if (old) for (const s of [-1, 1]) p.ribbon([S(s * hw * .95, 146), S(s * (hw + 8), 176), S(s * (hw + 4), 206)], [S(s * hw * .78, 160), S(s * hw * .88, 180), S(s * hw * .94, 206)], 20, 1.4, .9); }

    if (L.glasses) { for (const s of [-1, 1]) { const g = []; for (let k = 0; k < 10; k++) g.push([X + s * ex + Z * .8 + Math.cos(k / 10 * TAU) * 23, eye + 1 + Math.sin(k / 10 * TAU) * 18]); p.line(g, 2.6, 1, { closed: true }); p.line([[X + s * ex + Z * .8 - 13, eye + 9], [X + s * ex + Z * .8 - 4, eye - 11]], 1.2, .55); p.line([[X + s * (ex + 23) + Z * .8, eye - 2], S(s * hw, eye - 6)], 2, .9); } p.line([S(-ex + 23 + Z * .8, eye - 2), S(Z * .8, eye - 6), S(ex - 23 + Z * .8, eye - 2)], 2.4); }
    if (L.patch) { const g = [S(side * -ex + Z - 19, eye - 13), S(side * -ex + Z + 19, eye - 13), S(side * -ex + Z + 13, eye + 14), S(side * -ex + Z - 13, eye + 14)]; p.shape(g, 2.2); p.hatch(g, rad(40), 5, { a: .5 }); p.line([g[0], S(-hw, 150)], 1.8); p.line([g[1], S(hw, 142)], 1.8); }

    if (L.hat === 'hat') {
      const crown = [S(-hw * .82, 122), S(-hw * .78, 58), S(-hw * .3, 44), S(0, 52), S(hw * .3, 44), S(hw * .78, 58), S(hw * .82, 122)]; p.shape(crown, 2.6); p.hatch(crown, rad(84), 5.5, { a: .55, ...(side < 0 ? {} : {}) }); p.fill([S(-hw * .84, 102), S(hw * .84, 102), S(hw * .84, 122), S(-hw * .84, 122)], '#000', 1, false); p.line([S(-hw * .82, 102), S(0, 108), S(hw * .82, 102)], 2);
      const brim = [S(-hw * 1.55, 122), S(-hw * .8, 116), S(0, 122), S(hw * .8, 116), S(hw * 1.55, 122), S(hw * .8, 140), S(0, 145), S(-hw * .8, 140)]; p.shape(brim, 2.7); p.hatch(brim, rad(4), 4.5, { a: .5, ...(side < 0 ? { to: .5 } : { from: .5 }) });
    } else if (L.hat === 'cap') { const k = [S(-hw * 1.02, 134), S(-hw * .95, 84), S(0, 62), S(hw * .95, 84), S(hw * 1.02, 134), S(0, 124)]; p.shape(k, 2.6); p.hatch(k, rad(60 * -side), 6, { a: .6, ...litB }); const v = [S(-hw * .85, 128), S(0, 120), S(hw * .85, 128), S(hw * .72, 146), S(0, 142), S(-hw * .72, 146)]; p.shape(v, 2.4); p.hatch(v, rad(5), 4, { a: .6 }); }
    else if (L.hat === 'hood') { for (const s of [-1, 1]) p.ribbon([S(0, 42), S(s * (hw + 12), 74), S(s * (hw + 36), 190), S(s * (hw + 44), 330)], [S(0, 92), S(s * hw * .78, 112), S(s * (hw + 1), 190), S(s * (nw + 14), 320)], 40, 1.5, s === side ? .8 : .4); p.line([S(-nw - 14, 320), S(-hw - 1, 190), S(-hw * .78, 112), S(0, 92), S(hw * .78, 112), S(hw + 1, 190), S(nw + 14, 320)], 2.7); p.line([S(-hw - 44, 330), S(-hw - 36, 190), S(-hw - 12, 74), S(0, 42), S(hw + 12, 74), S(hw + 36, 190), S(hw + 44, 330)], 2.4); }
    else if (L.hat === 'helmet') { const k = [S(-hw - 6, 150), S(-hw * .9, 80), S(0, 48), S(hw * .9, 80), S(hw + 6, 150), S(hw * .5, 140), S(0, 146), S(-hw * .5, 140)]; p.shape(k, 2.8); p.hatch(k, rad(-70 * side), 5.5, { a: .7, ...litB }); p.line([S(0, 48), S(3, 98), S(0, 146)], 2.4); p.shape([S(-6, 140), S(6, 140), S(5, 206), S(-5, 206)], 2); for (const s of [-1, 1]) p.shape([S(s * (hw + 6), 146), S(s * hw * .8, 150), S(s * hw * .72, 224), S(s * hw * .96, 216)], 2.2); }
    else if (L.hat === 'crown') { const k = []; for (let i = 0; i < 6; i++) { const u = -1 + i * .4; k.push(S(u * hw * .94, 112 - (1 - u * u) * 6)); } const pts = []; for (let i = 0; i <= 10; i++) { const u = -1 + i * .2; pts.push(S(u * hw * .98, (i % 2 ? 56 : 88) + u * u * 5)); } const poly = [S(-hw * .94, 120), ...pts, S(hw * .94, 120), S(0, 128)]; p.fill(poly, '#000', 1, false); for (let i = 0; i < poly.length; i++) p.line([poly[i], poly[(i + 1) % poly.length]], 2.4, 1, { taper: .3 }); p.hatch(poly, rad(86), 6, { a: .6 }); }
    // loose marks that make it a sketch, not a diagram
    for (let i = 0; i < 9; i++) { const a = r() * TAU; p.line([[X + Math.cos(a) * 112, 190 + Math.sin(a) * 122], [X + Math.cos(a + .16) * 114, 190 + Math.sin(a + .16) * 124]], 1, .22); }
    return cv;
  }

  /* ------------------------------ figures ------------------------------ */
  // Angles in degrees: 0 hangs down, 90 points forward, 180 points up.
  const POSE = {
    stand: { t: 2, hd: 0, aN: [12, 28], aF: [-10, 8], lN: [10, 4], lF: [-12, -14], wp: 38 },
    ready: { t: 12, hd: 4, aN: [52, 124], aF: [68, 134], lN: [38, -8], lF: [-22, -40], wp: 146 },
    guard: { t: 8, hd: 2, aN: [58, 104], aF: [40, 96], lN: [42, -4], lF: [-26, -44], wp: 142 },
    punch: { t: 24, hd: 10, aN: [84, 92], aF: [-34, 78], lN: [50, -2], lF: [-32, -56] },
    hook: { t: 20, hd: 14, aN: [96, 118], aF: [-20, 90], lN: [44, 2], lF: [-30, -52] },
    kick: { t: -26, hd: -4, aN: [40, 110], aF: [-46, 30], lN: [92, 88], lF: [-6, -10] },
    slash: { t: 22, hd: 12, aN: [104, 88], aF: [82, 78], lN: [54, 2], lF: [-34, -58], wp: 64 },
    over: { t: 2, hd: 10, aN: [160, 196], aF: [150, 188], lN: [38, -6], lF: [-30, -48], wp: 236 },
    thrust: { t: 30, hd: 8, aN: [88, 90], aF: [-60, -96], lN: [62, 4], lF: [-46, -66], wp: 91 },
    aim: { t: 2, hd: 0, aN: [88, 90], aF: [78, 96], lN: [18, 2], lF: [-18, -24], wp: 90 },
    bow: { t: -4, hd: 0, aN: [90, 90], aF: [84, 270], lN: [20, 4], lF: [-20, -26], wp: 90 },
    recoil: { t: -32, hd: -52, aN: [36, 74], aF: [-52, -20], lN: [34, 6], lF: [-10, -52] },
    fold: { t: 52, hd: 74, aN: [40, 66], aF: [26, 80], lN: [14, -26], lF: [-22, -58] },
    fall: { t: -74, hd: -92, aN: [62, 108], aF: [-108, -72], lN: [82, 44], lF: [44, 6] },
    down: { t: -84, hd: -80, aN: [-40, -84], aF: [70, 86], lN: [96, 26], lF: [84, 88] },
    crouch: { t: 46, hd: 22, aN: [58, 106], aF: [-30, -8], lN: [86, -30], lF: [18, -86] },
    run: { t: 24, hd: 10, aN: [-52, 28], aF: [58, 132], lN: [74, -10], lF: [-34, -92] },
    throw_: { t: 26, hd: 12, aN: [112, 98], aF: [-52, -20], lN: [48, 0], lF: [-38, -62] },
    grab: { t: 26, hd: 14, aN: [82, 100], aF: [96, 88], lN: [46, -6], lF: [-34, -56] },
    raise: { t: -4, hd: 4, aN: [142, 158], aF: [-24, 12], lN: [22, 2], lF: [-20, -24], wp: 168 },
    shield: { t: 34, hd: 48, aN: [122, 196], aF: [104, 188], lN: [40, -26], lF: [-14, -58] }
  };
  function skeleton(name, o) {
    const P = POSE[name], w = o.r, J = a => rad(a + (w() - .5) * 7), v = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] + Math.cos(a) * l], hip = [0, 0], t = rad(P.t), up = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] - Math.cos(a) * l];
    const neck = up(hip, t, .3), sN = up(hip, t, .275), sF = [sN[0] + .03 * Math.cos(t), sN[1] + .03 * Math.sin(t)], head = up(neck, rad(P.hd * .6 + P.t * .4), .085);
    const k = { hip, neck, head, sN, sF, tilt: rad(P.hd * .7 + P.t * .2) };
    k.eN = v(sN, J(P.aN[0]), .16); k.hN = v(k.eN, J(P.aN[1]), .15); k.eF = v(sF, J(P.aF[0]), .16); k.hF = v(k.eF, J(P.aF[1]), .15);
    k.kN = v([.012, .01], J(P.lN[0]), .235); k.fN = v(k.kN, J(P.lN[1]), .24); k.kF = v([-.012, .01], J(P.lF[0]), .235); k.fF = v(k.kF, J(P.lF[1]), .24); k.wp = rad(P.wp ?? 90);
    const low = Math.max(k.fN[1], k.fF[1], name === 'down' || name === 'fall' ? hip[1] + .06 : -9);
    const X = p => [o.x + o.flip * p[0] * o.h, o.y + (p[1] - low + (o.lift || 0) * -1) * o.h], K = {};
    for (const q in k) K[q] = Array.isArray(k[q]) ? X(k[q]) : k[q]; K.o = o; return K;
  }
  function limb(a, b, c, w0, w1, w2) { // tapered two-segment limb outline
    const nrm = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; }, n1 = nrm(a, b), n2 = nrm(b, c), nb = [(n1[0] + n2[0]) / 2, (n1[1] + n2[1]) / 2], o = (p, n, w) => [p[0] + n[0] * w, p[1] + n[1] * w], m1 = mix(a, b, .45), m2 = mix(b, c, .35);
    return [o(a, n1, w0), o(m1, n1, w0 * 1.02), o(b, nb, w1), o(m2, n2, w1 * 1.08), o(c, n2, w2), o(c, n2, -w2), o(m2, n2, -w1 * 1.02), o(b, nb, -w1), o(m1, n1, -w0 * 1.02), o(a, n1, -w0)];
  }
  function weapon(p, K, kind, h, extra = 0) {
    const f = K.o.flip, a = K.wp + extra, H = K.hN, d = [Math.sin(a) * f, Math.cos(a)], n = [-d[1], d[0]], at = (l, s = 0) => [H[0] + d[0] * l * h + n[0] * s * h, H[1] + d[1] * l * h + n[1] * s * h];
    let tip = at(.1);
    if (kind === 'sword' || kind === 'knife') { const L = kind === 'sword' ? .5 : .17, w = kind === 'sword' ? .011 : .012, b = [at(.03, -w), at(L * .85, -w * .8), at(L), at(L * .85, w * .8), at(.03, w)]; p.fill(b, '#000', 1, false); p.fill([at(.03, 0), at(L), at(L * .85, w * .8), at(.03, w)], '#fff', .95, false); p.line([at(.03, -w), at(L * .85, -w * .8), at(L)], 1.8); p.line([at(.02, -.035), at(.02, .035)], 5, 1, { taper: .3 }); p.line([at(-.05), at(.02)], 4.5, .9, { taper: .2 }); tip = at(L); }
    else if (kind === 'axe') { p.line([at(-.1), at(.36)], 5, 1, { taper: .1 }); const b = [at(.29, .01), at(.265, .075), at(.33, .088), at(.395, .07), at(.36, .01)]; p.shape(b, 2.4); p.hatch(b, 1, 4, { a: .8 }); tip = at(.36); }
    else if (kind === 'spear') { p.line([at(-.4), at(.5)], 4, 1, { taper: .1 }); p.shape([at(.5, -.018), at(.62), at(.5, .018)], 2); tip = at(.62); }
    else if (kind === 'gun') { const g = [at(0, -.012), at(.13, -.012), at(.13, .014), at(.03, .016), at(0, .05), at(-.025, .045), at(-.02, 0)]; const up = n[1] * 1 > 0 ? g : g; p.fill(up, '#000', 1, false); up.forEach((q, i) => p.line([q, up[(i + 1) % up.length]], 2.2, 1, { taper: .2 })); tip = at(.14); }
    else if (kind === 'rifle') { p.line([at(-.2, .02), at(-.02)], 11, 1, { taper: .1 }); p.line([at(-.2, .02), at(-.02)], 6, 1, { taper: .1, c: '#000' }); p.line([at(-.02), at(.36)], 5, 1, { taper: .1 }); tip = at(.37); }
    else if (kind === 'bow') { p.line([at(-.02, -.26), at(.05, -.12), at(.06), at(.05, .12), at(-.02, .26)], 4.5, 1, { taper: .4 }); p.line([at(-.02, -.26), K.hF, at(-.02, .26)].slice(0, 2), 1.3, .9, { taper: 0 }); p.line([K.hF, at(-.02, .26)], 1.3, .9, { taper: 0 }); p.line([K.hF, at(.13)], 2.2, 1, { taper: .1 }); tip = at(.14); }
    K.tip = tip; return tip;
  }

  function figure(p, K, ch, o = {}) {
    const h = K.o.h, f = K.o.flip, c = p.c, known = !!ch, L = ch ? look(ch) : { style: 'short', hair: 'dark', build: 'broad', wear: 'plain', hat: '' }, lit = o.lit ?? -1, W = (L.build === 'broad' ? 1.18 : L.build === 'thin' ? .9 : 1) * (L.f ? .88 : 1), lw = Math.max(1.6, h * .0052), dim = known ? 1 : .8;
    const armN = limb(K.sN, K.eN, K.hN, .036 * h * W, .028 * h * W, .018 * h), armF = limb(K.sF, K.eF, K.hF, .034 * h * W, .027 * h * W, .018 * h), legN = limb(K.hip, K.kN, K.fN, .056 * h * W, .038 * h * W, .024 * h), legF = limb(K.hip, K.kF, K.fF, .054 * h * W, .037 * h * W, .024 * h);
    const ax = [K.neck[0] - K.hip[0], K.neck[1] - K.hip[1]], al = Math.hypot(...ax), u = [ax[0] / al, ax[1] / al], n = [-u[1], u[0]], T = (d, s) => [K.hip[0] + u[0] * d * h + n[0] * s * h, K.hip[1] + u[1] * d * h + n[1] * s * h];
    const torso = [T(-.03, -.062 * W), T(.1, -.056 * W), T(.22, -.082 * W), T(.29, -.062 * W), T(.312, 0), T(.29, .062 * W), T(.22, .082 * W), T(.1, .056 * W), T(-.03, .062 * W)];
    const foot = (k, q) => { const d = [q[0] - k[0], q[1] - k[1]], l = Math.hypot(...d) || 1, a = [d[0] / l, d[1] / l], s = [a[1] * f, -a[0] * f].map(v => v * (a[1] * f * f >= -.2 ? 1 : -1)); const fx = Math.abs(a[1]) > .35 ? [f, 0] : s; return [[q[0] - fx[0] * .03 * h, q[1] - .02 * h * a[1]], [q[0] + fx[0] * .035 * h, q[1] - .03 * h], [q[0] + fx[0] * .1 * h, q[1] + fx[1] * .1 * h + .005 * h], [q[0] + fx[0] * .09 * h, q[1] + fx[1] * .08 * h + .025 * h], [q[0] - fx[0] * .035 * h, q[1] + .025 * h]]; };
    const ftN = foot(K.kN, K.fN), ftF = foot(K.kF, K.fF), R = .067 * h;
    // Coat or cloak streaming behind the movement
    const longCoat = /coat|cloak/.test(L.wear), wind = (o.wind ?? .5), tail = longCoat ? [T(.12, -.056 * W * f), T(-.02, -.07 * W * f), [K.hip[0] - f * (.09 + .1 * wind) * h, K.hip[1] + (.13 - .06 * wind) * h], [K.hip[0] - f * (.14 + .24 * wind) * h, K.hip[1] + (.27 - .15 * wind) * h], [K.hip[0] - f * (.145 + .24 * wind) * h, K.hip[1] + (.275 - .15 * wind) * h], [K.hip[0] - f * (.06 + .13 * wind) * h, K.hip[1] + (.225 - .06 * wind) * h], [K.hip[0] - f * (.04 + .15 * wind) * h, K.hip[1] + (.33 - .06 * wind) * h], [K.hip[0] - f * (.035 + .15 * wind) * h, K.hip[1] + (.33 - .06 * wind) * h], [K.hip[0] + f * .015 * h, K.hip[1] + .16 * h], T(-.02, .06 * W * f), T(.12, .05 * W * f)] : null;
    const cape = L.wear === 'cloak' ? [T(.3, -.03 * f), [K.neck[0] - f * (.12 + .1 * wind) * h, K.neck[1] + .1 * h], [K.neck[0] - f * (.2 + .26 * wind) * h, K.neck[1] + (.42 - .22 * wind) * h], [K.neck[0] - f * (.08 + .22 * wind) * h, K.neck[1] + (.52 - .2 * wind) * h], T(.02, 0)] : null;
    const part = (q, w, hatch) => { p.fill(q); c.globalAlpha = 1; p.line(q, lw * w, dim, { closed: true, j: .7 }); if (hatch) hatch(q); };
    // black halo separates the figure from the background
    c.save(); c.strokeStyle = '#000'; c.lineWidth = .045 * h; for (const q of [armF, legF, legN, torso, armN, ftN, ftF].concat(tail ? [tail] : [], cape ? [cape] : [])) { p.trace(q); c.stroke(); } c.beginPath(); c.arc(K.head[0], K.head[1], R * .95, 0, TAU); c.stroke(); c.restore();
    const g = Math.max(3.4, h * .011), hA = known ? .7 : .28, near = q => p.hatch(q, rad(lit * f > 0 ? 58 : -58), g, { a: hA, w: lw * .55, ...(lit < 0 ? { to: .56 } : { from: .44 }) }), far = q => p.hatch(q, rad(35), g * 1.5, { a: hA * .45, w: lw * .5 });
    if (cape) { part(cape, .95); p.ribbon([cape[0], cape[1], cape[2]], [cape[0], T(.05, 0), cape[3]], 14, lw * .6, .55, { fill: false }); }
    part(armF, .8, far); part(ftF, .8); part(legF, .85, far);
    if (o.farWeapon) o.farWeapon();
    part(ftN, .95); part(legN, 1, near);
    if (tail) { part(tail, 1); p.ribbon([tail[0], tail[1], tail[3]], [tail[9], tail[8], tail[6]], 15, lw * .6, hA, { fill: false }); }
    part(torso, 1.05, q => p.hatch(q, rad(f * 24), g, { a: hA, w: lw * .6, ...(lit < 0 ? { to: .52 } : { from: .48 }) }));
    if (known) { p.line([T(.3, .02 * f), T(.16, .03 * f), T(0, .02 * f)], lw * .7, .8); if (!tail) p.line([T(.015, -.06 * W), T(.01, .06 * W)], lw * 1.3, .9); p.line([T(.13, -.05), T(.1, 0), T(.12, .045)], lw * .5, .5); }

    // neck, head in profile
    p.fill(limb(T(.27, 0), mix(T(.27, 0), K.head, .5), K.head, .03 * h, .028 * h, .028 * h)); p.line([T(.29, -.03 * f), mix(T(.29, -.03 * f), K.head, .55)], lw * .8, dim);
    c.save(); c.translate(K.head[0], K.head[1]); c.scale(f, 1); c.rotate(K.tilt);
    const q = R / 10, hd = [[-8.4, -3], [-6, -9.4], [0, -11.6], [6, -9.6], [8.3, -5], [8.2, -2.4], [11.2, 1.8], [8.8, 3], [9, 5], [8, 6.6], [8.2, 9.4], [5.4, 11.4], [0, 8.6], [-3.6, 7], [-8, 3]].map(v => [v[0] * q, v[1] * q]);
    p.fill(hd); p.line(hd, lw * .95, dim, { closed: true, step: 3, j: .3 });
    const Q = (x, y) => [x * q, y * q];
    if (known) {
      p.line([Q(3.6, -3.6), Q(6, -4.4), Q(8.4, -3.2)], lw * 1.1); p.line([Q(4.6, -1.3), Q(6.2, -2), Q(7.6, -1.2)], lw * 1.1); c.fillStyle = '#fff'; c.beginPath(); c.arc(6.5 * q, -1 * q, .75 * q, 0, TAU); c.fill();
      p.line([Q(5.4, 6), Q(8.2, 5.6)], lw * .9, .95); if (o.shout) { p.fill([Q(5.6, 5), Q(8.6, 4.6), Q(8.4, 8), Q(6, 7.6)], '#fff', .95); }
      p.hatch([Q(0, 0), Q(6, 1), Q(6, 8), Q(0, 7)], rad(60), g * .7, { a: .55, w: lw * .5 }); p.line([Q(-1.4, -2), Q(.4, -2.4), Q(.4, 1), Q(-1, 1.6)], lw * .7, .8);
      if (L.glasses) p.line([Q(4, -2.6), Q(8, -3), Q(8, 1), Q(4.4, .8)], lw * .9, 1, { closed: true, step: 3 });
      if (/full|goatee/.test(L.beard)) p.ribbon([Q(-1, 2), Q(1, 9), Q(6, 13)], [Q(4, 4), Q(7, 7), Q(9.4, 12)], 26, lw * .7, .9);
      if (/full|moustache|goatee/.test(L.beard)) for (let i = 0; i < 6; i++) p.line([Q(8.6, 3.4 + i * .15), Q(6, 4.4 + p.n(.4)), Q(3.6, 6 + p.n(.5))], lw * .8, .95);
      const dn = { light: 1.5, grey: 1.2, mid: .8, dark: .5 }[L.hair];
      if (L.style !== 'bald' && L.hat !== 'hood') {
        const wn = wind * 9; p.ribbon([Q(6.8, -9), Q(0, -14), Q(-9, -9), Q(-10.4, 2)], [Q(6.4, -6.6), Q(1, -6), Q(-3, -2.6), Q(-4.4, 4.4)], 30 * dn + 8, lw * .75, .95); p.line([Q(7, -8), Q(0, -14), Q(-9, -9), Q(-10, 2)], lw * .9);
        if (/long|pony|braid/.test(L.style) || (L.f && L.style === 'curly')) p.ribbon([Q(-6, -9), Q(-13 - wn, -7), Q(-22 - wn, 0), Q(-26 - wn * 1.6, 9)], [Q(-6, 4), Q(-10 - wn * .5, 8), Q(-15 - wn, 13), Q(-20 - wn * 1.4, 16)], 26 * dn + 8, lw * .8, .95, { j: 1.4 });
        if (L.style === 'bun') p.shape([Q(-9, -10), Q(-14, -12), Q(-15, -6), Q(-10, -5)], lw);
      } else if (L.style === 'bald') p.hatch([Q(-4, -10), Q(4, -10), Q(6, -6), Q(-6, -5)], rad(12), g * .6, { a: .6, w: lw * .5 });
      if (L.hat === 'hat') { p.shape([Q(-8, -7), Q(-7, -17), Q(5, -17), Q(7, -7)], lw); p.hatch([Q(-8, -7), Q(-7, -17), Q(5, -17), Q(7, -7)], rad(80), g * .6, { a: .7, w: lw * .5 }); p.shape([Q(-14, -6), Q(0, -8.6), Q(15, -7), Q(0, -5.4)], lw); }
      if (L.hat === 'cap') { p.shape([Q(-9, -5), Q(-6, -13), Q(4, -13), Q(8, -7)], lw); p.line([Q(6, -7), Q(14, -6)], lw * 2); }
      if (L.hat === 'helmet') { const m = [Q(-10, 3), Q(-9, -10), Q(0, -15), Q(8, -9), Q(8, -4), Q(1, -4), Q(-1, 6)]; p.shape(m, lw * 1.1); p.hatch(m, rad(60), g * .6, { a: .7, w: lw * .5 }); }
      if (L.hat === 'crown') for (let i = 0; i < 4; i++) p.line([Q(-8 + i * 4.4, -9), Q(-6 + i * 4.4, -16), Q(-3.6 + i * 4.4, -10)], lw);
      if (L.hat === 'hood') { p.ribbon([Q(8, -9), Q(-2, -17), Q(-13, -8), Q(-13, 11)], [Q(6, -6), Q(1, -8), Q(-2, 0), Q(-1, 10)], 22, lw * .8, .7); }
    } else { // unnamed figures stay faceless: a cap of shadow and one hard edge
      p.ribbon([Q(7, -8), Q(0, -13), Q(-9, -8), Q(-9, 3)], [Q(6, -6), Q(1, -7), Q(-4, -3), Q(-5, 4)], 9, lw * .6, .5); p.line([Q(4, -2.8), Q(8, -2.4)], lw * 1.2, .8);
    }
    c.restore();
    part(armN, 1, near);
    if (o.weapon) weapon(p, K, o.weapon, h, o.swing || 0);
    for (const [hnd, w] of [[K.hF, .8], [K.hN, 1]]) { const fr = .021 * h, a = r2(p); part([[hnd[0] - fr, hnd[1] - fr * .6], [hnd[0] + fr * .5, hnd[1] - fr], [hnd[0] + fr * 1.1, hnd[1] + a], [hnd[0] + fr * .3, hnd[1] + fr], [hnd[0] - fr, hnd[1] + fr * .7]], w * .9); p.line([[hnd[0] - fr * .2, hnd[1] - fr * .4], [hnd[0] + fr * .7, hnd[1] - fr * .1]], lw * .5, .8); if (hnd === K.hF && o.oneHand) continue; }
  }
  const r2 = p => p.n(1.5);

  /* ------------------------------ scenery ------------------------------ */
  const W = 1200, H = 600;
  function scenery(p, g, hz, r) {
    const c = p.c, ln = (a, w, al, o) => p.line(a, w, al, { step: 16, j: 1, ...o });
    if (g.n && g.e !== 'room') { const mx = 180 + r() * 840; p.glow(mx, 100, 230, .2); c.fillStyle = '#fff'; c.globalAlpha = .92; c.beginPath(); c.arc(mx, 100, 38, 0, TAU); c.fill(); c.globalAlpha = 1; for (let i = 0; i < 8; i++) ln([[mx - 120 - r() * 90, 96 + i * 9 + p.n(3)], [mx, 100 + i * 9 + p.n(4)], [mx + 110 + r() * 100, 98 + i * 9 + p.n(3)]], 2, i % 3 ? .3 : .55, i % 2 ? { c: '#000' } : {}); }
    const e = g.e;
    if (e === 'forest') { for (let k = 0; k < 2; k++) for (let i = 0; i < 9 - k * 3; i++) { const x = (i + r()) * W / (9 - k * 3), w = 13 + k * 20 + r() * 14, t = [[x - w / 2, hz + 20], [x - w * .42, hz * .5], [x - w * .4 + p.n(10), -20], [x + w * .4, -20], [x + w * .42, hz * .5], [x + w / 2 + 6, hz + 20]]; p.fill(t, '#000', 1, false); ln(t.slice(0, 3), 1.8, .3 + k * .25); ln(t.slice(3), 1.8, .2 + k * .2); p.hatch(t, rad(86), 6, { a: .16 + k * .16, w: 1, to: .8 }); if (r() < .7) { const y = 60 + r() * 150, s = r() < .5 ? -1 : 1; ln([[x, y + 30], [x + s * 60, y], [x + s * (110 + r() * 50), y - 30 + p.n(20)]], 3, .35); } } }
    else if (e === 'city') { let x = -20; while (x < W) { const w = 90 + r() * 130, t = 40 + r() * 190; const b = [[x, hz], [x, t], [x + w, t], [x + w, hz]]; p.fill(b, '#000', 1, false); ln([b[0], b[1]], 1.8, .4, { taper: .2 }); ln([b[1], b[2]], 1.8, .45, { taper: .2 }); p.hatch(b, rad(90), 9, { a: .1, w: 1 }); for (let yy = t + 26; yy < hz - 46; yy += 42) for (let xx = x + 16; xx < x + w - 22; xx += 34) if (r() < .55) { const on = r() < .3; if (on) p.fill([[xx, yy], [xx + 13, yy], [xx + 13, yy + 20], [xx, yy + 20]], '#fff', .5, false); else ln([[xx, yy], [xx + 13, yy], [xx + 13, yy + 20], [xx, yy + 20]], 1, .3, { closed: true }); } x += w + (r() < .3 ? 30 : 4); } }
    else if (e === 'sea') { ln([[-10, hz - 60], [W / 2, hz - 62], [W + 10, hz - 58]], 1.8, .6); for (let i = 0; i < 26; i++) { const y = hz - 52 + r() * 44, x = r() * W, l = 40 + r() * 120; ln([[x, y], [x + l * .3, y - 4], [x + l * .6, y + 3], [x + l, y - 1]], 1.4, .3); } const m = 160 + r() * 880; ln([[m, hz + 10], [m + 3, 200], [m, -10]], 11, .75, { taper: 0 }); ln([[m, hz + 10], [m + 3, 200], [m, -10]], 7, 1, { taper: 0, c: '#000' }); for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) ln([[m + s * (120 + k * 42), hz], [m + s * 4, 20 + k * 10]], 1.3, .4, { taper: .1 }); for (let k = 1; k < 10; k++) { const t = k / 10; ln([[m + s * (120 * (1 - t) + 4), hz * (1 - t) + 20 * t], [m + s * (246 * (1 - t) + 4), hz * (1 - t) + 50 * t]], 1, .3); } } ln([[m - 190, 70], [m, 60], [m + 190, 72]], 5, .6); }
    else if (e === 'hall') { for (let i = 0; i < 5; i++) { const x = 40 + i * 270 + p.n(16), w = 58, k = [[x, hz], [x + 4, 40], [x + w - 4, 40], [x + w, hz]]; p.fill(k, '#000', 1, false); ln([k[0], k[1]], 2, .55, { taper: .1 }); ln([k[2], k[3]], 2, .4, { taper: .1 }); for (let q = 1; q < 5; q++) ln([[x + q * 12, hz - 6], [x + q * 12, 44]], 1, .24, { taper: .3 }); ln([[x - 12, 40], [x + w + 12, 40]], 3, .5); ln([[x - 14, hz], [x + w + 14, hz]], 4, .5); ln([[x + w, 38], [x + w + 105, -50], [x + 270, 38]], 2, .3); } }
    else if (e === 'mountain') { for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= 9; i++) pts.push([i * W / 9 + p.n(30), hz - 60 + k * 26 - (i % 2 ? 210 - k * 56 : 60) * (.6 + r() * .7)]); const poly = pts.concat([[W + 20, hz + 10], [-20, hz + 10]]); p.fill(poly, '#000', 1, false); for (let i = 0; i < 9; i++) { ln([pts[i], mix(pts[i], pts[i + 1], .5).map(v => v + p.n(7)), pts[i + 1]], 2, .3 + k * .14, { taper: .3 }); if (i % 2) for (let j = 0; j < 10; j++) { const s = mix(pts[i], pts[i + 1], j / 10); ln([s, [s[0] - 14 - r() * 18, s[1] + 34 + r() * 40]], 1.1, .28); } } } }
    else if (e === 'desert') { for (let k = 0; k < 4; k++) { const y = hz - 120 + k * 36, a = [[-20, y + p.n(24)], [300 + p.n(100), y - 40 * r()], [700 + p.n(100), y + 26], [W + 20, y - 24 * r()]]; p.fill(a.concat([[W + 20, hz + 40], [-20, hz + 40]]), '#000', 1); ln(a, 1.8, .5); for (let i = 0; i < 12; i++) { const s = at(spline(a), r()); ln([s, [s[0] + 40, s[1] + 13], [s[0] + 96, s[1] + 18]], 1, .22); } } }
    else if (e === 'room') { const l = 170 + p.n(50), rr = W - 170 + p.n(50), t = 70, b = hz - 30; ln([[l, t], [l, b]], 1.8, .45, { taper: .1 }); ln([[rr, t], [rr, b]], 1.8, .45, { taper: .1 }); ln([[l, t], [rr, t]], 1.6, .35, { taper: .1 }); ln([[l, b], [rr, b]], 1.8, .5, { taper: .1 }); for (const q of [[l, t, -20, -30], [rr, t, W + 20, -30], [l, b, -20, hz + 90], [rr, b, W + 20, hz + 90]]) ln([[q[0], q[1]], [q[2], q[3]]], 1.8, .45, { taper: .1 }); p.hatch([[l, t], [rr, t], [rr, b], [l, b]], rad(90), 15, { a: .1, w: 1 }); const wx = l + 90 + r() * (rr - l - 340), wy = 116; const win = [[wx, wy], [wx + 130, wy], [wx + 130, wy + 170], [wx, wy + 170]]; p.fill(win, '#000', 1, false); p.hatch(win, rad(115), 8, { a: .5, w: 1.2 }); for (let i = 0; i < 4; i++) ln([win[i], win[(i + 1) % 4]], 3, .75, { taper: .1 }); ln([[wx + 65, wy], [wx + 65, wy + 170]], 2.4, .7, { taper: .1 }); ln([[wx, wy + 85], [wx + 130, wy + 85]], 2.4, .7, { taper: .1 }); const sx = wx > W / 2 ? l + 50 : rr - 240; for (let k = 0; k < 3; k++) { ln([[sx, 150 + k * 66], [sx + 190, 150 + k * 66]], 3, .5, { taper: .1 }); for (let q = 0; q < 11; q++) if (r() < .8) { const bh = 24 + r() * 20, bx = sx + 6 + q * 17; ln([[bx, 148 + k * 66], [bx, 148 + k * 66 - bh], [bx + 10, 148 + k * 66 - bh], [bx + 10, 148 + k * 66]], 1.2, .4, { step: 8 }); } } }
    else { ln([[-10, hz - 40], [W * .4, hz - 66 + p.n(10)], [W + 10, hz - 46]], 1.7, .5); for (let i = 0; i < 9; i++) ln([[p.n(100), 60 + i * 26], [W / 2 + p.n(200), 50 + i * 26 + p.n(18)], [W + p.n(100), 66 + i * 26]], 1.2, .14); for (let i = 0; i < 90; i++) { const x = r() * W, y = hz - 30 + r() * 60; ln([[x, y], [x + p.n(5), y - 9], [x + p.n(12), y - 18 - r() * 16]], 1.2, .35, { step: 6 }); } }
  }
  function ground(p, g, y, r) { const c = p.c; if (g.e === 'sea' || g.e === 'room') { p.fill([[-9, y - 6], [W + 9, y - 6], [W + 9, H + 9], [-9, H + 9]], '#000', g.e === 'sea' ? 1 : .0, false); for (let i = -8; i < 20; i++) p.line([[W / 2 + (i - 6) * 74, y - 6], [W / 2 + (i - 6) * 190, H + 40]], 1.4, .26, { taper: .1, step: 16 }); } for (let i = 0; i < 34; i++) { const yy = y - 4 + Math.pow(r(), 1.3) * (H - y + 20), x = r() * W, l = 50 + r() * 200; p.line([[x - l / 2, yy], [x, yy + p.n(2)], [x + l / 2, yy + p.n(2)]], 1.3, .3, { step: 16 }); } }
  function shadow(p, x, y, w) { for (let i = 0; i < 12; i++) p.line([[x - w * (.6 + p.r() * .5), y + i * 2.6], [x + w * (.5 + p.r() * .6), y + i * 2.6 + p.n(2)]], 1.8, .32); }
  function burst(p, x, y, r0, r1, n, a = 1, w = 3) { for (let i = 0; i < n; i++) { const t = (i + p.r()) / n * TAU, s = r0 * (.8 + p.r() * .6), e = r0 + (r1 - r0) * (.35 + p.r() * .65); p.line([[x + Math.cos(t) * s, y + Math.sin(t) * s], [x + Math.cos(t) * e, y + Math.sin(t) * e]], w * (.5 + p.r()), a * (.5 + p.r() * .5), { out: true, step: 18 }); } }
  function star(p, x, y, R) { const q = []; for (let i = 0; i < 18; i++) { const t = i / 18 * TAU + p.n(.08), d = R * (i % 2 ? .38 : .75 + p.r() * .5); q.push([x + Math.cos(t) * d, y + Math.sin(t) * d]); } p.fill(q, '#000', 1, false); p.fill(q, '#fff', 1, false); }
  function streaks(p, x0, x1, y0, y1, n, a = .5) { for (let i = 0; i < n; i++) { const y = y0 + p.r() * (y1 - y0), l = (x1 - x0) * (.3 + p.r() * .7), s = x0 + p.r() * (x1 - x0 - l); p.line([[s, y], [s + l / 2, y + p.n(1)], [s + l, y]], 1 + p.r() * 2, a * (.4 + p.r() * .6), { step: 24 }); } }
  function arc(p, cx, cy, R, a0, a1, w) { const A = [], B = []; for (let i = 0; i <= 12; i++) { const t = a0 + (a1 - a0) * i / 12, k = w * Math.sin(Math.PI * Math.pow(i / 12, 1.6)); A.push([cx + Math.cos(t) * (R + 4), cy + Math.sin(t) * (R + 4)]); B.push([cx + Math.cos(t) * (R - k), cy + Math.sin(t) * (R - k)]); } p.fill(A.concat(B.reverse()), '#fff', .2, false); for (let k = 0; k < 9; k++) p.line(A.map((q, i) => mix(q, [cx, cy], k * .018 * Math.sin(Math.PI * i / 12))), 2, .75 - k * .06, { step: 14 }); }

  function eyes(p, ch, r) { // extreme close-up
    const L = ch ? look(ch) : { hair: 'dark' }, y = 300; streaks(p, 0, W, 0, 110, 46, .5); streaks(p, 0, W, 490, 600, 46, .5);
    for (const s of [-1, 1]) {
      const cx = 600 + s * 270, e = [[cx - s * 165, y + 26], [cx - s * 60, y - 44], [cx + s * 70, y - 58], [cx + s * 185, y - 18], [cx + s * 80, y + 40], [cx - s * 40, y + 48]];
      p.fill(e, '#fff', .96); p.clip(e, () => { const c = p.c; c.fillStyle = '#000'; c.beginPath(); c.arc(cx, y - 8, 62, 0, TAU); c.fill(); for (let i = 0; i < 60; i++) { const a = r() * TAU; p.line([[cx + Math.cos(a) * 28, y - 8 + Math.sin(a) * 28], [cx + Math.cos(a) * 58, y - 8 + Math.sin(a) * 58]], 1.7, .8); } c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + 20, y - 32, 13, 0, TAU); c.fill(); });
      p.line([e[0], e[1], e[2], e[3]], 15, 1, { taper: .7 }); p.line([e[0], e[5], e[4], e[3]], 4, .8); p.line([[cx - s * 150, y - 20], [cx, y - 88], [cx + s * 190, y - 50]], 3, .6);
      for (let i = 0; i < 34; i++) { const t = i / 34, b = [cx - s * 180 + s * t * 400, y - 92 - Math.sin(t * 2.4) * 44]; p.line([b, [b[0] + s * 26, b[1] - 20], [b[0] + s * 62, b[1] - 24]], 6, L.hair === 'dark' ? .8 : 1); }
      p.hatch([[cx - s * 150, y + 70], [cx + s * 180, y + 60], [cx + s * 150, y + 170], [cx - s * 60, y + 170]], rad(s * -50), 10, { a: .5, w: 1.8 });
      if (L.scar && s < 0) p.line([[cx - 40, y + 60], [cx - 10, y + 130], [cx - 30, y + 200]], 9);
    }
    for (const s of [-1, 1]) p.line([[600 + s * 56, y - 30], [600 + s * 40, y + 90], [600 + s * 62, y + 220]], 4, .7);
    if (L.glasses) for (const s of [-1, 1]) p.line([[600 + s * 70, y - 70], [600 + s * 500, y - 80], [600 + s * 490, y + 120], [600 + s * 110, y + 120]], 7, .95, { closed: true });
  }

  /* ------------------------------ panels ------------------------------ */
  function panel(cv, g, who, weight) {
    const c = setup(cv, W, H), r = rng(g.s || 1), p = new Pen(c, r, weight || 1), A = g.a != null ? who(g.a) : null, B = g.b != null ? who(g.b) : null;
    if (g.k === 'eyes') { eyes(p, A || B, r); return frame(p, g, r); }
    const flip = r() < .5; c.save(); if (flip) { c.translate(W, 0); c.scale(-1, 1); }
    // Camera: wide shows the ground, mid crops at the knee, for rhythm across a scene.
    const wide = /kick|fall|throw|run|explode|dodge|shoot|arrow/.test(g.k) ? r() < .8 : r() < .4, roll = (r() - .5) * rad(/stand|draw/.test(g.k) ? 3 : 9);
    c.translate(W / 2, H / 2); c.rotate(roll); c.scale(1.08, 1.08); c.translate(-W / 2, -H / 2);
    const h = wide ? 470 : 740, gy = wide ? 548 : 860, hz = wide ? 470 : 560, sk = (pose, x, f, o = {}) => skeleton(pose, { x, y: gy, h, flip: f, r, ...o });
    scenery(p, g, hz, r); if (wide) ground(p, g, hz, r);
    if (g.m) for (let i = 0; i < 6; i++) { const x = 90 + i * 200 + p.n(50), s = skeleton(['ready', 'stand', 'run', 'raise'][r() * 4 | 0], { x, y: hz + (wide ? 16 : 60), h: 210 + r() * 50, flip: x < 600 ? 1 : -1, r }); c.globalAlpha = 1; figure(p, s, null, { weapon: /gun|rifle|bow/.test(g.w || '') ? '' : r() < .6 ? (g.w || '') : '' }); }
    p.fill([[0, H * .1], [W, H * .1], [W, H], [0, H]], '#000', .25, false);
    const w = g.w, melee = /sword|knife|axe|spear/.test(w || ''), foeW = melee ? (w === 'knife' ? 'knife' : 'sword') : '';
    // place the second figure so a chosen joint lands on the point of contact
    const meet = (pose, joint, pt, f, o) => { const t = sk(pose, 0, f, o); return sk(pose, pt[0] - t[joint][0], f, o); };
    const both = (a, b, oa = {}, ob = {}) => { if (wide) { shadow(p, a.hip[0], gy - 6, 90); shadow(p, b.hip[0], gy - 6, 90); } figure(p, b, B, { lit: -1, wind: .4, ...ob }); figure(p, a, A, { lit: 1, wind: .7, ...oa }); };
    let a, b, q;
    switch (g.k) {
      case 'punch': { a = sk(r() < .5 ? 'punch' : 'hook', wide ? 460 : 400, 1); q = a.hN; b = meet('recoil', 'head', [q[0] + h * .075, 0], -1); streaks(p, 60, q[0], q[1] - 60, q[1] + 60, 26, .7); burst(p, q[0] + 14, b.head[1], h * .12, h * .62, 46, .85); both(a, b, { shout: 1 }); star(p, q[0] + 12, (q[1] + b.head[1]) / 2, h * .07); break; }
      case 'kick': { a = sk('kick', wide ? 440 : 380, 1); q = a.fN; b = meet('fold', 'hip', [q[0] + h * .1, 0], -1, { lift: .03 }); burst(p, q[0] + 20, q[1], h * .1, h * .6, 44, .8); both(a, b, { shout: 1 }); star(p, q[0] + 16, q[1], h * .07); break; }
      case 'slash': { const over = r() < .45; a = sk(over ? 'over' : 'slash', wide ? 430 : 380, 1); b = sk(r() < .5 ? 'recoil' : 'crouch', wide ? 800 : 860, -1); const R = h * .62; arc(p, a.sN[0], a.sN[1], R, rad(-118), rad(over ? -20 : 26), h * .16); both(a, b, { weapon: w || 'sword', shout: 1 }, { weapon: r() < .5 ? foeW : '' }); streaks(p, 700, W, 120, 480, 16, .35); break; }
      case 'thrust': { a = sk('thrust', wide ? 400 : 330, 1); q = [a.hN[0] + (w === 'knife' ? .2 : .5) * h, a.hN[1]]; b = meet('recoil', 'hip', [q[0] + h * .16, 0], -1); streaks(p, 0, q[0], q[1] - 90, q[1] + 90, 44, .75); both(a, b, { weapon: w || 'sword', shout: 1 }, { weapon: melee && r() < .4 ? foeW : '' }); burst(p, q[0], q[1], 12, h * .16, 16, 1, 3); break; }
      case 'clash': { a = sk('guard', wide ? 390 : 300, 1); b = sk('guard', wide ? 810 : 900, -1); q = [600, a.hN[1] - h * .1]; const reach = k => { const dx = Math.abs(q[0] - k.hN[0]), dy = q[1] - k.hN[1]; k.wp = Math.atan2(dx, dy); }; reach(a); reach(b); burst(p, q[0], q[1], 34, h * .62, 60, .85); both(a, b, { weapon: w && melee ? w : 'sword', shout: r() < .5 }, { weapon: 'sword' }); star(p, q[0], q[1], 32); for (let i = 0; i < 26; i++) { const t = r() * TAU, d = 34 + r() * 130; p.line([[q[0] + Math.cos(t) * d, q[1] + Math.sin(t) * d], [q[0] + Math.cos(t) * (d + 12), q[1] + Math.sin(t) * (d + 12) + 5]], 3, 1); } break; }
      case 'shoot': case 'arrow': { const bw = g.k === 'arrow'; a = sk(bw ? 'bow' : 'aim', wide ? 340 : 300, 1); b = sk(r() < .5 ? 'crouch' : 'recoil', wide ? 930 : 1000, -1); if (wide) { shadow(p, a.hip[0], gy - 6, 90); shadow(p, b.hip[0], gy - 6, 90); } figure(p, b, B, { lit: -1 }); figure(p, a, A, { lit: 1, weapon: bw ? 'bow' : w || 'gun', wind: .6 }); q = a.tip; if (bw) { p.line([[q[0] + 60, q[1]], [q[0] + 250, q[1] - 8]], 4); p.line([[q[0] + 230, q[1] - 16], [q[0] + 262, q[1] - 8], [q[0] + 230, q[1] + 2]], 4); streaks(p, q[0], q[0] + 180, q[1] - 14, q[1] + 10, 10, .8); } else { p.glow(q[0] + 30, q[1], 230, .4); const cone = []; for (let i = 0; i <= 12; i++) { const t = rad(-34 + i * 68 / 12), d = i % 2 ? h * .1 : h * (.17 + r() * .1); cone.push([q[0] + Math.cos(t) * d, q[1] + Math.sin(t) * d]); } p.fill([[q[0], q[1] - 4], ...cone, [q[0], q[1] + 4]], '#fff', 1, false); burst(p, q[0] + 10, q[1], h * .1, h * .34, 20, .8); p.line([[q[0] + h * .28, q[1]], [W * .8, q[1] + 4], [W + 60, q[1] + 8]], 3, .9); for (let i = 0; i < 5; i++) p.line([[q[0] - 6, q[1] - 14 - i * 10], [q[0] + p.n(26), q[1] - 40 - i * 15], [q[0] + p.n(40), q[1] - 70 - i * 18]], 2, .4); } break; }
      case 'grapple': { a = sk('grab', wide ? 480 : 440, 1); b = meet('grab', 'hN', [a.sN[0] + h * .02, 0], -1); burst(p, 600, a.sN[1], h * .32, h * .8, 34, .5); both(a, b, { shout: r() < .5, weapon: w === 'knife' ? 'knife' : '' }); break; }
      case 'throw': { a = sk('throw_', wide ? 380 : 330, 1); q = a.hN; b = sk('fall', wide ? 850 : 900, 1, { lift: .22 }); arc(p, a.sN[0] + h * .12, a.sN[1] + h * .1, h * .5, rad(-80), rad(4), h * .1); streaks(p, q[0], 860, b.hip[1] - 80, b.hip[1] + 60, 26, .7); both(a, b, { shout: 1 }, { wind: 1 }); for (let i = 0; i < 16; i++) { const x = b.hip[0] + 60 + r() * 200, y = b.hip[1] + p.n(150), s = 6 + r() * 14; p.shape([[x, y], [x + s, y - s * .6], [x + s * 1.3, y + s * .5]], 2, .9); } break; }
      case 'dodge': { b = sk('slash', wide ? 850 : 880, -1); a = sk('crouch', wide ? 480 : 420, 1); const R = h * .62; arc(p, b.sN[0], b.sN[1], R, rad(-62), rad(-196), h * .15); both(a, b, { wind: 1, weapon: melee && r() < .5 ? w : '' }, { weapon: foeW }); streaks(p, 60, 420, a.neck[1] - 80, a.neck[1] + 100, 18, .6); break; }
      case 'fall': { b = sk(r() < .6 ? 'ready' : 'stand', wide ? 800 : 880, -1); a = sk('fall', wide ? 430 : 400, 1, { lift: wide ? .05 : .3 }); streaks(p, 260, 640, a.hip[1] - 130, a.hip[1] - 20, 22, .55); both(a, b, { wind: .9, lit: 1 }, { weapon: melee ? foeW : '' }); if (wide) for (let i = 0; i < 26; i++) { const x = a.hip[0] - 40 + p.n(170); p.line([[x, gy], [x + p.n(20), gy - 16 - r() * 26], [x + p.n(44), gy - 30 - r() * 30]], 2, .6); } break; }
      case 'run': { a = sk('run', wide ? 760 : 700, 1); b = sk('run', wide ? 330 : 240, 1); streaks(p, 0, W, 120, 560, 60, .5); both(a, b, { wind: 1, weapon: melee && r() < .4 ? w : '' }, { wind: 1, lit: 1, weapon: foeW }); streaks(p, 0, a.hip[0] - 90, a.neck[1], a.fN[1], 16, .7); break; }
      case 'explode': { q = [690, 280]; p.glow(q[0], q[1], 520, .5); burst(p, q[0], q[1], 90, 760, 130, .9, 4.5); star(p, q[0], q[1], 170); for (let i = 0; i < 30; i++) { const t = r() * TAU, d = 150 + r() * 380, x = q[0] + Math.cos(t) * d, y = q[1] + Math.sin(t) * d, s = 8 + r() * 24; p.shape([[x, y], [x + s, y - s * .5], [x + s * 1.2, y + s * .6], [x + s * .3, y + s]], 2); } a = sk('shield', wide ? 300 : 250, 1); figure(p, a, A, { lit: 1, wind: 1 }); b = sk('fall', 1010, 1, { lift: .26 }); if (g.b != null || r() < .5) figure(p, b, B, { lit: -1, wind: 1 }); break; }
      case 'draw': { a = sk('raise', wide ? 440 : 400, 1); b = sk('ready', wide ? 880 : 940, -1); burst(p, a.hN[0], a.hN[1] - h * .2, h * .3, h * 1.1, 40, .4); both(a, b, { weapon: w || 'sword', wind: .8 }, { weapon: r() < .5 ? foeW : '' }); break; }
      default: { a = sk('ready', wide ? 400 : 340, 1); b = sk(r() < .5 ? 'ready' : 'stand', wide ? 800 : 860, -1); const ar = /gun|rifle/.test(w || '') ? '' : w; both(a, b, { weapon: ar || '', wind: .5 }, { weapon: ar && r() < .6 ? ar : '' }); }
    }
    c.restore();
    if (g.r === 'rain') { const s = p.n(60); for (let i = 0; i < 190; i++) { const x = r() * (W + 100) - 50, y = r() * H, l = 26 + r() * 46; p.line([[x, y], [x + s * l / 200, y + l]], 1.3, .42, { step: 30 }); } }
    if (g.r === 'snow') for (let i = 0; i < 150; i++) { c.globalAlpha = .4 + r() * .6; c.fillStyle = '#fff'; c.beginPath(); c.arc(r() * W, r() * H, 1 + r() * 3.4, 0, TAU); c.fill(); } c.globalAlpha = 1;
    if (g.r === 'fog') for (let i = 0; i < 26; i++) { const y = 340 + r() * 250, x = r() * W; p.line([[x - 240, y], [x - 80, y + p.n(14)], [x + 90, y + p.n(14)], [x + 260, y]], 5, .13, { step: 20 }); }
    return frame(p, g, r);
  }
  function frame(p, g, r) { // ragged ink edge
    const c = p.c, e = 9; for (const [a, b] of [[[e, e], [W - e, e]], [[W - e, e], [W - e, H - e]], [[W - e, H - e], [e, H - e]], [[e, H - e], [e, e]]]) { const ox = a[0] === b[0] ? (a[0] < W / 2 ? -1 : 1) : 0, oy = a[1] === b[1] ? (a[1] < H / 2 ? -1 : 1) : 0; c.fillStyle = '#000'; const n = 40, q = []; for (let i = 0; i <= n; i++) { const m = mix(a, b, i / n); q.push([m[0] + p.n(1.6), m[1] + p.n(1.6)]); } c.beginPath(); q.forEach((v, i) => i ? c.lineTo(...v) : c.moveTo(...v)); c.lineTo(b[0] + ox * 20 + (oy ? 20 : 0), b[1] + oy * 20 + (ox ? 20 : 0)); c.lineTo(a[0] + ox * 20 - (oy ? 20 : 0), a[1] + oy * 20 - (ox ? 20 : 0)); c.fill(); p.line(q.filter((_, i) => i % 5 === 0), 2.4, .9, { step: 14, taper: .2 }); } return p.c.canvas;
  }
  return { portrait, panel, W, H };
})();
