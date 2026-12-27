'use strict';
/*
 * NovelScape: extract.js
 * File bytes -> { text, title, author, credits }. Runs in the page.
 *   TXT, MD   decoded     EPUB, DOCX   unzipped and read     PDF   text layer read with pdf.js
 * Returns null for old .doc files and scanned PDFs, which need Google Drive's converter.
 */
var utf8_ = function (b) { return new TextDecoder('utf-8').decode(b); };
function decodeText_(b) {
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  var s = utf8_(b); return (s.match(/\uFFFD/g) || []).length > 3 ? new TextDecoder('windows-1252').decode(b) : s;
}
function unzip_(b) {
  try { return fflate.unzipSync(b, { filter: function (f) { return /\.(xml|xhtml|html?|opf|ncx)$/i.test(f.name) && f.originalSize < 3e7; } }); }
  catch (e) { throw new Error('This file is damaged or protected and could not be opened.'); }
}

function docx_(bytes) {
  var z = unzip_(bytes), doc = z['word/document.xml']; if (!doc) return null;
  var core = z['docProps/core.xml'] ? utf8_(z['docProps/core.xml']) : '';
  var g = function (t) { return nsDecode_((new RegExp('<' + t + '[^>]*>([^<]*)<').exec(core) || [])[1] || '').trim(); };
  return { text: nsDocxToText_(utf8_(doc)), title: g('dc:title'), author: g('dc:creator') };
}

function epub_(bytes) {
  var z = unzip_(bytes), read = function (p) { return z[p] ? utf8_(z[p]) : ''; };
  if (z['META-INF/encryption.xml'] && !/font/i.test(read('META-INF/encryption.xml'))) throw new Error('This EPUB is copy-protected (DRM), so its text cannot be read.');
  var opfPath = (/full-path="([^"]+)"/.exec(read('META-INF/container.xml')) || [])[1], opf = read(opfPath);
  if (!opf) throw new Error('This EPUB is damaged: its contents list is missing.');
  var dir = opfPath.indexOf('/') >= 0 ? opfPath.replace(/[^\/]+$/, '') : '';
  var attr = function (t, n) { return (new RegExp('\\b' + n + '="([^"]*)"').exec(t) || [])[1] || ''; };
  var resolve = function (base, href) {
    var parts = (base + decodeURIComponent(nsDecode_(href).split('#')[0])).split('/'), out = [];
    parts.forEach(function (p) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); }); return out.join('/');
  };
  var man = {}, m, re = /<item\b[^>]*>/g, ncx = '', nav = '';
  while ((m = re.exec(opf))) { var h = resolve(dir, attr(m[0], 'href')); man[attr(m[0], 'id')] = { href: h, nav: /\bproperties="[^"]*\bnav\b/.test(m[0]) }; if (/dtbncx/.test(m[0])) ncx = h; if (/\bproperties="[^"]*\bnav\b/.test(m[0])) nav = h; }
  // Chapter names from the contents list, for books whose pages carry no headings.
  var label = {}, toc = read(ncx), nd = ncx.replace(/[^\/]+$/, '');
  toc.replace(/<navLabel>\s*<text>([\s\S]*?)<\/text>\s*<\/navLabel>\s*<content\b[^>]*src="([^"]+)"/g, function (x, t, src) { var k = resolve(nd, src); if (!label[k]) label[k] = nsDecode_(t.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(); return ''; });
  if (!toc && nav) { nd = nav.replace(/[^\/]+$/, ''); read(nav).replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, function (x, src, t) { var k = resolve(nd, src); if (!label[k]) label[k] = nsDecode_(t.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(); return ''; }); }
  var out = [], spine = (/<spine\b[\s\S]*?<\/spine>/.exec(opf) || [''])[0]; re = /<itemref\b[^>]*>/g;
  while ((m = re.exec(spine))) {
    var it = man[attr(m[0], 'idref')]; if (!it || it.nav) continue;
    var t = nsHtmlToText_(read(it.href)); if (!t) continue;
    if (label[it.href] && !/^# /m.test(t.slice(0, 400)) && !/^(?:cover|title ?page|copyright)/i.test(label[it.href]) && !nsHeading_(t.split('\n')[0])) t = '# ' + label[it.href] + '\n\n' + t;
    out.push(t);
  }
  var dc = function (n) { var r = [], q = new RegExp('<dc:' + n + '\\b[^>]*>([\\s\\S]*?)<\\/dc:' + n + '>', 'g'), k; while ((k = q.exec(opf))) r.push(nsDecode_(k[1].replace(/<[^>]+>/g, '')).trim()); return r.filter(Boolean); };
  var credits = [];
  dc('rights').forEach(function (r) { credits.push(/copyright|©|public domain|licen/i.test(r) ? r : 'Copyright: ' + r); });
  dc('publisher').forEach(function (r) { credits.push('Published by ' + r); });
  dc('contributor').forEach(function (r) { credits.push('Contributor, edited by: ' + r); });
  dc('identifier').forEach(function (r) { if (/97[89][\d-]{10,}/.test(r)) credits.push('ISBN ' + r.replace(/^.*?(97[89][\d-]+).*$/, '$1')); });
  return { text: out.join('\n\n'), title: dc('title')[0], author: dc('creator').join(', '), credits: credits };
}

var loadScript_ = function (src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { s.remove(); no(new Error('Part of the app could not be loaded. Check your connection.')); }; document.head.append(s); }); };

/* A line that ends in a hyphen is either one split word ("won-/der") or a compound ("self-/taught").
   The rest of the book decides: a split word shows up whole elsewhere, a compound's halves are words of their own. */
function words_(lines) {
  var seen = Object.create(null);
  lines.forEach(function (t) { (t.match(/\p{L}+(?:-\p{L}+)*(?!\p{L}*-$)/gu) || []).forEach(function (w) { seen[w.toLowerCase()] = 1; }); });
  return seen;
}
function join_(para, next, words) {
  var a = /(\p{L}+)-$/u.exec(para), b = /^\p{L}+/u.exec(next);
  if (!a || !b || /^(?:and|or|to) /.test(next)) return para + ' ' + next; // no split, or "S- and A-Rank"
  var x = a[1].toLowerCase(), y = b[0].toLowerCase(), split = /^\p{Ll}/u.test(b[0]) && !words[x + '-' + y] && (words[x + y] || !words[x] || !words[y]);
  return (split ? para.slice(0, -1) : para) + next;
}

/* PDF text layer, rebuilt into paragraphs. Scans return null. */
async function pdfText(file, tick) {
  if (!window.pdfjsLib) await loadScript_('vendor/pdf.min.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const doc = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise, pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items, lines = []; let cur = null;
    for (const it of items) { if (!it.str) { continue; } const x = it.transform[4], y = it.transform[5], s = Math.abs(it.transform[3]) || it.height || 10; if (cur && Math.abs(cur.y - y) < s * .5) { if (x - cur.end > s * .18 && !/\s$/.test(cur.t) && !/^\s/.test(it.str)) cur.t += ' '; cur.t += it.str; cur.end = x + it.width; cur.s = Math.max(cur.s, s); } else { if (!it.str.trim()) continue; cur = { t: it.str, x, y, s, end: x + it.width }; lines.push(cur); } }
    pages.push(lines.map(l => ({ ...l, t: l.t.trim() })).filter(l => l.t)); if (n % 10 === 0) tick(n / doc.numPages);
  }
  if (pages.reduce((a, p) => a + p.reduce((b, l) => b + l.t.length, 0), 0) < doc.numPages * 80) return null;
  const words = words_(pages.flat().map(l => l.t));
  const edge = {}, sig = t => t.replace(/\d+/g, '#').toLowerCase();
  for (const p of pages) for (const l of new Set([p[0], p[p.length - 1]])) if (l) edge[sig(l.t)] = (edge[sig(l.t)] || 0) + 1;
  const med = a => a.sort((x, y) => x - y)[a.length >> 1] || 0, all = pages.flat(), size = med(all.map(l => l.s)), out = []; let para = '', prev = null;
  for (const p of pages) {
    const L = p.filter((l, i) => !((i === 0 || i === p.length - 1) && (edge[sig(l.t)] > Math.max(3, pages.length * .15) || /^\W*\d+\W*$/.test(l.t)))), xs = L.map(l => Math.round(l.x)), often = xs.filter(x => xs.filter(y => Math.abs(y - x) < 2).length > 1), left = Math.min(...(often.length ? often : xs)), right = Math.max(0, ...L.map(l => l.end)), gap = med(L.slice(1).map((l, i) => L[i].y - l.y).filter(d => d > 0));
    L.forEach((l, i) => { const up = i ? L[i - 1].y - l.y : 0, big = l.s > size * 1.18 && l.t.length < 90; const brk = big || (prev && prev.big) || (i && up > gap * 1.45) || (l.x > left + l.s * .8 && l.x < left + l.s * 5) || (prev && prev.end < prev.right - l.s * 4 && /[.!?”"’]$/.test(prev.t)); if (brk && para) { out.push(para); para = ''; } if (big && prev && prev.big && out.length && i && up < l.s * 1.5 && !/^(chapter|part|book|prologue|epilogue|contents)\b/i.test(l.t) && !/^(contents|by )/i.test(prev.t)) para = out.pop() + ' ' + l.t; else para = para ? join_(para, l.t, words) : l.t; prev = { ...l, big, right }; });
  }
  if (para) out.push(para);
  const m = await doc.getMetadata().catch(() => ({ info: {} })), ti = (m.info.Title || '').trim();
  return { text: out.join('\n\n'), title: /^(untitled|microsoft word|.*\.(docx?|indd|pdf)$)/i.test(ti) ? '' : ti, author: (m.info.Author || '').trim() };
}


async function extractFile(file, ext, tick) {
  if (ext === 'pdf') return pdfText(file, tick);
  if (ext === 'doc') return null;
  const b = new Uint8Array(await file.arrayBuffer());
  if (ext === 'epub') return epub_(b);
  if (ext === 'docx') { const r = docx_(b); if (!r) throw new Error('This Word file could not be read.'); return r; }
  return { text: decodeText_(b) };
}
if (typeof module !== 'undefined') module.exports = { docx_, epub_, decodeText_, words_, join_ };
