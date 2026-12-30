'use strict';
/**
 * NovelScape: parser.js
 * Pure text analysis. No network and no page access, so it also runs in Node
 * for the tests.
 *
 * parseNovel_(text, hints) -> { meta, credits, chapters, characters, stats }
 *
 * Block types inside chapter.blocks
 *   {t:'p', x}                 narrative prose
 *   {t:'d', c, k, s:[[q|n,x]]} dialogue. c = character id or null, k = confidence 0..1
 *                              q = spoken words, n = attribution kept with the line
 *   {t:'a', x, sc, g}          action panel. sc = scene number, g = drawing spec
 *   {t:'h', x}                 minor heading        {t:'b'} scene break
 * No source sentence is dropped: whatever is not reading text goes to credits.
 */

var NS_TITLES = 'Mr|Mrs|Ms|Miss|Mister|Dr|Doctor|Prof|Professor|Sir|Lady|Lord|Captain|Capt|Colonel|Col|Major|General|Lieutenant|Lt|Sergeant|Sgt|Corporal|Private|Commander|Admiral|Inspector|Detective|Constable|Officer|Agent|King|Queen|Prince|Princess|Duke|Duchess|Count|Countess|Baron|Baroness|Father|Brother|Sister|Mother|Uncle|Aunt|Master|Madame|Madam|Monsieur|Mademoiselle|Reverend|Judge|President|Chief|Saint|St';
var NS_FEMALE_TITLE = /^(Mrs|Ms|Miss|Lady|Queen|Princess|Duchess|Countess|Baroness|Sister|Mother|Aunt|Madame|Madam|Mademoiselle)\b/;
var NS_MALE_TITLE = /^(Mr|Mister|Sir|Lord|King|Prince|Duke|Count|Baron|Father|Brother|Uncle|Monsieur|Master)\b/;

var NS_SPEECH = 'said|says|asked|asks|replied|replies|answered|answers|whispered|whispers|shouted|shouts|cried|cries|called|calls|muttered|mutters|murmured|murmurs|yelled|yells|screamed|screams|snapped|snaps|growled|growls|hissed|hisses|roared|sighed|sighs|laughed|laughs|exclaimed|demanded|demands|added|adds|continued|continues|began|begins|repeated|insisted|suggested|agreed|agrees|warned|warns|ordered|commanded|declared|announced|explained|explains|admitted|admits|observed|remarked|returned|responded|retorted|protested|pleaded|begged|stammered|stuttered|gasped|groaned|grunted|barked|bellowed|croaked|rasped|breathed|chuckled|sneered|scoffed|teased|joked|mumbled|offered|interrupted|corrected|concluded|promised|confessed|wondered|inquired|enquired|urged|wailed|sobbed|spat|drawled|purred|mused|noted|told|tells|ventured|cautioned|countered|echoed|finished|persisted|proposed|reminded|sang|snarled|thundered|went on|put in|ejaculated|cut in';

var NS_ROLES = 'captain|guard|king|queen|prince|princess|doctor|old man|old woman|young man|young woman|boy|girl|stranger|soldier|innkeeper|driver|priest|sergeant|detective|inspector|officer|waiter|waitress|nurse|teacher|merchant|wizard|witch|knight|thief|general|commander|pilot|sailor|bartender|butler|maid|cook|blacksmith|assassin|bandit|judge|clerk|shopkeeper|fisherman|hunter|monk|servant|landlord|landlady|porter|professor|child|giant|dwarf|elf';

var NS_STOP = {};
('The A An And But Or Nor So Yet For If Then Than When While Where Why Who Whom Whose What Which How This That These Those There Here He She It They We You I His Her Hers Its Their Our Your My Him Them Us Me Mine Not No Yes Oh Ah Well Now Never Ever Once Only Just Still Even Also Again After Before Until Since Because Although Though Unless As At By In On Of To From With Without Into Onto Over Under Above Below Between Through During Against About Around Behind Beside Beyond Near Off Out Up Down Some Any All Each Every Both Few Many Much More Most Other Another Such Same One Two Three Four Five Six Seven Eight Nine Ten First Second Third Last Next ' +
 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December Spring Summer Autumn Winter Christmas Easter ' +
 'God Lord Heaven Hell Earth Sun Moon Bible English French German Spanish Italian Russian American British Chinese Japanese Indian Roman Greek Irish Scottish Welsh Dutch European African Asian Christian Jewish Muslim Latin ' +
 'Chapter Part Book Volume Prologue Epilogue Contents Copyright Street Road Avenue Lane Square River Mountain Lake Sea Ocean North South East West Northern Southern Eastern Western University College School Church Hospital Hotel ' +
 'Sir Madam Mr Mrs Ms Miss Dr Captain Doctor Father Mother Mom Mum Dad Mama Papa Uncle Aunt Good Great Come Go Let Look Listen Please Thank Thanks Sorry Perhaps Maybe Indeed Suddenly Finally Slowly Quickly Nothing Something Everything Anything Nobody Somebody Everybody Someone Everyone Is Was Are Were Be Been Being Am Do Does Did Have Has Had Will Would Can Could Shall Should May Might Must Get Got Give Take Make See Tell Say Said Wait Stop Hey Hello Hi Okay Right Left Too Very Like Dear Old Young Little Poor Whatever Whoever However Meanwhile Instead Otherwise Outside Inside Upstairs Downstairs Somewhere Somehow Nevertheless Moreover Therefore Thus Hence Always Often Sometimes Usually Soon Later Today Tomorrow Yesterday Tonight Morning Evening Night Half Several Enough Neither Either Whether Across Along Among Beneath Despite Except Toward Towards Upon Within Blood Smoke Steel Rain Snow Fire Light Dark Darkness Silence Time Death Life Love Internet TV OK Majesty Highness Lordship Ladyship Honour Honor Excellency Project Gutenberg'
).split(/\s+/).forEach(function (w) { NS_STOP[w] = 1; });

var NS_FEM_NAMES = ' mary elizabeth jane anne anna emma alice sarah sara laura kate katherine catherine lucy maria marie martha margaret helen ellen grace rose lily eleanor charlotte emily sophia sophie olivia isabella ava mia amelia harriet jo beth amy meg lydia kitty rebecca rachel hannah abigail julia juliet susan linda barbara nancy betty dorothy ruth sharon michelle jessica ashley amanda melissa nicole claire clara diana daisy eva eve irene iris ivy jenny joan judith kathy lena lisa louise mina miriam molly nadia nina nora olga paula penelope polly rosa sally sonia sonya stella susanna tara teresa tess vera victoria violet wendy zoe zoey mara elena elinor marianne fanny agnes ada adele beatrice bella bridget cecilia celia cora delia edith elsa esther fiona flora gemma georgia ginny gwen heather hermione holly ida ingrid jill josephine lara layla leah lila lois lucia luna mabel maeve matilda maya mildred natalie natasha phoebe priya rosie sadie selena tabitha thea ursula valerie yasmin fatima ayesha aisha nasreen ';
var NS_MASC_NAMES = ' john james william george charles henry edward thomas robert richard david michael joseph daniel matthew mark luke peter paul andrew simon philip stephen steven jack harry tom bill bob jim joe sam ben max alex adam aaron alan albert alfred anthony arthur barry benjamin bernard brian bruce carl christopher colin daniel dennis derek donald douglas duncan edgar edmund edwin eric ernest eugene francis frank fred frederick gary gerald gilbert graham gregory guy harold herbert howard hugh ian isaac ivan jacob jason jeffrey jerome jerry jonathan joshua julian justin keith kenneth kevin lawrence leo leon leonard lewis louis marcus martin maurice nathan neil nicholas nick noah norman oliver oscar owen patrick percy ralph raymond roger roland ronald roy samuel scott sebastian sidney silas stanley theodore timothy toby victor vincent walter will zachary sherlock watson fitzwilliam dorian heathcliff ishmael ahab huck jake kai liam lucas mason ethan logan rahim karim hassan omar ali ahmed mohammed kofi ravi arjun dmitri sergei pierre jean hans klaus diego carlos juan luis miguel pablo kenji hiro ';

/* ---------- text helpers ---------- */

function nsNormalize_(s) {
  return String(s || '')
    .replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\f/g, '\n\n')
    .replace(/[\u00A0\u2007\u202F]/g, ' ').replace(/[\u200B-\u200D\u2060\u00AD]/g, '')
    .replace(/[ \t]+\n/g, '\n');
}

/** Straight quotes become directional ones, so later passes can rely on them. */
function nsCurl_(p) {
  if (p.indexOf('"') < 0) return p;
  var open = false;
  return p.replace(/"/g, function (m, i) {
    var prev = p.charAt(i - 1), next = p.charAt(i + 1);
    var canOpen = (!prev || /[\s(\[_—–\-‘'*]/.test(prev)) && next && !/\s/.test(next);
    var isOpen = canOpen && !(open && /[—–\-]/.test(prev) && (!next || /[\s.,]/.test(next)));
    if (!canOpen) isOpen = !open && !!next && !/\s/.test(next) && !/[.,!?\w…]/.test(prev);
    open = isOpen;
    return isOpen ? '“' : '”';
  });
}

function nsSentences_(p) {
  var out = [], last = 0, re = /[.!?…]+[”’"')\]_]*\s+(?=[“‘"'(\[_]*[\p{Lu}\d—])/gu, m;
  while ((m = re.exec(p))) {
    var before = p.slice(last, m.index + 1);
    if (/(?:^|[\s(“])(?:Mr|Mrs|Ms|Dr|St|Prof|Capt|Col|Lt|Sgt|Gen|Rev|Jr|Sr|vs|No|[A-Z])\.$/.test(before)) continue;
    out.push(p.slice(last, re.lastIndex)); last = re.lastIndex;
  }
  if (last < p.length) out.push(p.slice(last));
  return out;
}

function nsHash_(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function nsEsc_(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function nsKey_(s) { return s.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim(); }

function nsDecode_(s) {
  var map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ouml: 'ö', uuml: 'ü', auml: 'ä', iuml: 'ï', ocirc: 'ô', szlig: 'ß', ntilde: 'ñ', shy: '' };
  return s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, function (m, e) {
    if (e.charAt(0) === '#') {
      var n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return Object.prototype.hasOwnProperty.call(map, e) ? map[e] : m;
  });
}

/** HTML/XHTML -> block text. Headings become "# …" lines, emphasis becomes _…_. */
function nsHtmlToText_(html) {
  var s = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<head[\s\S]*?<\/head>/gi, '').replace(/<(script|style|svg|nav)\b[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/\s+/g, ' ');
  s = s.replace(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi, function (m, n, t) {
    return '\n\n# ' + t.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() + '\n\n';
  });
  s = s.replace(/<h[4-6]\b[^>]*>/gi, '\n\n').replace(/<\/?(?:i|em)\b[^>]*>/gi, '_').replace(/<hr\b[^>]*>/gi, '\n\n***\n\n').replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/?(?:p|div|h\d|li|ul|ol|section|article|blockquote|tr|table|body|header|footer|aside|figure|figcaption|dt|dd)\b[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '');
  return nsDecode_(s).replace(/__+/g, '').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** WordprocessingML (word/document.xml) -> block text. */
function nsDocxToText_(xml) {
  var out = [];
  xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, function (p) {
    var style = (/<w:pStyle w:val="([^"]+)"/.exec(p) || [])[1] || '';
    var line = '';
    p.replace(/<w:r[ >][\s\S]*?<\/w:r>/g, function (r) {
      var t = '';
      r.replace(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g, function (m, x, k) { t += x != null ? x : k === 'tab' ? ' ' : '\n'; return ''; });
      if (/<w:i(?:\s*\/>|\s+w:val="(?:1|true)")/.test(r) && t.trim()) t = t.replace(/^(\s*)([\s\S]*?)(\s*)$/, '$1_$2_$3');
      line += t; return '';
    });
    line = nsDecode_(line).replace(/__/g, '').trim();
    if (line) out.push((/^(Heading[1-3]|Title|berschrift[1-3])/i.test(style) ? '# ' + line.replace(/_/g, '') : line));
    return '';
  });
  return out.join('\n\n');
}

/* ---------- structure ---------- */

function nsBlocks_(text) {
  var chunks = text.split(/\n\s*\n+/), lines = text.split('\n').filter(function (l) { return l.trim(); });
  // One paragraph per line (few blank lines) versus hard-wrapped text.
  if (chunks.length < lines.length * 0.06 && lines.length > 30) {
    var avg = lines.reduce(function (a, l) { return a + l.length; }, 0) / lines.length;
    var nearMax = lines.filter(function (l) { return l.length > 50 && l.length < 95; }).length / lines.length;
    if (avg > 95 || nearMax < 0.55) chunks = lines;
    else { // wrapped, paragraphs marked by indentation or a short last line
      var joined = [], cur = '';
      lines.forEach(function (l) {
        var ind = /^(\s{2,}|\t)/.test(l), head = nsHeading_(l.trim());
        if (cur && (ind || head)) { joined.push(cur); cur = ''; }
        cur += (cur ? '\n' : '') + l;
        if (head || (/[.!?”"’]\s*$/.test(l) && l.trim().length < 48)) { joined.push(cur); cur = ''; }
      });
      if (cur) joined.push(cur);
      chunks = joined;
    }
  }
  var out = [];
  chunks.forEach(function (c) {
    var ls = c.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    if (!ls.length) return;
    // A heading glued to the following text keeps its own line.
    while (ls.length > 1 && (/^#{1,6} /.test(ls[0]) || (nsHeading_(ls[0]) && !nsHeading_(ls[1])))) out.push({ x: ls.shift(), lines: 1 });
    var heads = ls.filter(function (l) { return nsHeading_(l.replace(/[.\s·]{2,}\d+$/, '')); }).length;
    if (heads >= 3) { out.push({ toc: true, x: ls.join(' '), lines: ls.length }); return; }
    var x = ls.reduce(function (a, l) { return a ? (/[\p{Ll}]-$/u.test(a) && /^\p{Ll}/u.test(l) ? a.slice(0, -1) + l : a + ' ' + l) : l; }, '');
    out.push({ x: x.replace(/\s+/g, ' '), raw: ls, lines: ls.length });
  });
  return out;
}

var NS_NUM = '(?:\\d{1,4}|[ivxlcdm]{1,8}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|(?:the )?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last))';
var NS_RE_CHAP = new RegExp('^(?:chapter|chap\\.?|stave|canto|letter|episode)\\s+' + NS_NUM + '\\b[\\s.:—–\\-]*(.*)$', 'i');
var NS_RE_PART = new RegExp('^(?:part|book|volume|act)\\s+' + NS_NUM + '\\b[\\s.:—–\\-]*(.*)$', 'i');
var NS_RE_NAMED = /^(prologue|epilogue|preface|foreword|introduction|afterword|interlude|postscript|coda)\b[\s.:—–-]*(.{0,60})$/i;

function nsHeading_(l) {
  var md = /^(#{1,3})\s+(.+?)\s*#*$/.exec(l);
  var t = (md ? md[2] : l).replace(/^[_*]+|[_*]+$/g, '').trim();
  if (!t || t.length > 110) return null;
  var m;
  if ((m = NS_RE_CHAP.exec(t)) && (m[1].length < 80) && !/^[\p{Ll},]/u.test(m[1])) return { k: 'c', x: t, bare: !m[1] };
  if ((m = NS_RE_PART.exec(t)) && (m[1].length < 60) && !/^[\p{Ll},]/u.test(m[1]) && !/chapter/i.test(m[1]) && !/\p{Ll}{2}\. /u.test(m[1])) return { k: 'p', x: t, bare: !m[1] };
  if ((m = NS_RE_NAMED.exec(t)) && !/[.,;]$/.test(m[2]) && !/^\p{Ll}/u.test(m[2])) return { k: 'c', x: t, bare: true };
  if (/^(?:\d{1,3}|[IVXLC]{1,7})\.?$/.test(t)) return { k: 'n', x: t.replace(/\.$/, ''), bare: true };
  if (/^(?:\d{1,3}|[IVXLC]{1,7})[.:]\s+[\p{Lu}“‘]/u.test(t) && t.length < 60 && !/[.!?;,]$/.test(t)) return { k: 'n', x: t };
  if (md) return { k: 'm', x: t, lv: md[1].length };
  return null;
}

var NS_LEGAL_STRONG = /(?:^|\s)(?:copyright|©|\(c\))\s*(?:©|\(c\)|by|\d{4})|all rights reserved|\bISBN\b|library of congress|no part of this (?:book|publication|work)|project gutenberg|creative commons|licensed under|public domain in the|moral rights? of the author/i;
var NS_LEGAL_WEAK = /\b(?:published by|first published|publishing|publisher|printed (?:in|by)|edition|cover (?:art|design|illustration)|edited by|translated by|illustrat(?:ed|ions?) by|work of fiction|transcriber|produced by|proofread|typeset|e-?book|www\.|https?:\/\/|trademark|permission|British Library)\b/i;

function nsStructure_(text, hints) {
  var credits = { copyright: [], people: [], publication: [], license: [], front: [] };
  var meta = { title: hints.title || '', author: hints.author || '' };
  (hints.credits || []).forEach(function (c) { nsAddLegal_(credits, c, true); });

  // Project Gutenberg wrapper
  var g1 = /\*{3}\s*START OF (?:THE|THIS) PROJECT GUTENBERG[\s\S]*?\*{3}/i.exec(text), g2 = /\*{3}\s*END OF (?:THE|THIS) PROJECT GUTENBERG/i.exec(text);
  if (g1) {
    var headTxt = text.slice(0, g1.index), t1 = /^Title:\s*(.+(?:\n[ \t]+\S.*)*)/m.exec(headTxt), a1 = /^Author:\s*(.+)/m.exec(headTxt);
    if (t1) meta.title = t1[1].replace(/\s+/g, ' ').trim();
    if (a1) meta.author = a1[1].trim();
    nsBlocks_(headTxt).forEach(function (b) { credits.license.push(b.x); });
    var tail = g2 ? text.slice(g2.index) : '';
    if (tail) nsBlocks_(tail).forEach(function (b) { credits.license.push(b.x.replace(/^\*{3}\s*|\s*\*{3}$/g, '')); });
    text = text.slice(g1.index + g1[0].length, g2 ? g2.index : text.length);
  }

  // "The Book's Name Chapter 342" on every chapter: keep the part that is a heading.
  var pre = {}, preRe = /^((?:[\p{Lu}\d][^\s.!?“”"]*|of|the|and|in|a|an|to|for|with|on)(?:[ \t]+(?:[\p{Lu}\d][^\s.!?“”"]*|of|the|and|in|a|an|to|for|with|on)){0,9})[ \t]+(Chapter[ \t]+\d{1,4}\b.{0,60})$/u;
  text.split('\n').forEach(function (l) { var m = preRe.exec(l.trim()); if (m && !/^chapter/i.test(m[1])) pre[m[1]] = (pre[m[1]] || 0) + 1; });
  text = text.replace(/^.*Chapter[ \t]+\d.*$/gm, function (l) { var m = preRe.exec(l.trim()); return m && pre[m[1]] > 2 ? '\n' + m[2] + '\n' : l; });

  var bl = nsBlocks_(text), items = [];
  var brk = bl[0] && /^\[(.{2,90}?) by ([\p{Lu}][^\]]{2,50}?)(?:,?\s+\d{4})?\]$/u.exec(bl[0].x);
  if (brk) { meta.title = meta.title || brk[1]; meta.author = meta.author || brk[2]; bl.shift(); }
  bl.forEach(function (b) {
    var h = b.toc ? null : nsHeading_(b.x);
    items.push({ x: b.x, raw: b.raw, toc: b.toc, h: h });
  });
  // Bare numbers only count as chapters when they form a sequence of short lines.
  var nums = items.filter(function (i) { return i.h && i.h.k === 'n'; });
  var hasChap = items.some(function (i) { return i.h && i.h.k === 'c' && /^(chapter|chap|stave|letter|canto|episode)/i.test(i.h.x); });
  if (nums.length < 2) nums.forEach(function (i) { i.h = null; });
  else if (hasChap) nums.forEach(function (i) { i.h.k = 's'; });

  // Table of contents: a heading with no text before the next one, repeated later.
  var later = {}, pageNo = /[.\s·…]{2,}\d{1,4}$/;
  for (var i = items.length - 1; i >= 0; i--) {
    var it = items[i]; if (!it.h) continue;
    var k = nsKey_(it.h.x.replace(pageNo, '')), nx = items[i + 1];
    it.emptyHead = !nx || !!nx.h || nx.toc;
    if (it.emptyHead && (later[k] || pageNo.test(it.h.x))) it.toc = true;
    later[k] = 1;
  }
  items = items.filter(function (i) { return !i.toc && !/^(?:#+\s*)?(?:table of )?contents\.?$/i.test(i.x.replace(/[_*]/g, '')); });

  var first = -1;
  for (i = 0; i < items.length; i++) {
    var h0 = items[i].h;
    if (h0 && (h0.k === 'c' || h0.k === 'n' || h0.k === 'p')) { first = i; break; }
  }
  if (first < 0) for (i = 0; i < items.length; i++) if (items[i].h && !(i < 4 && nsKey_(items[i].h.x) === nsKey_(meta.title || items[i].h.x))) { first = i; break; }

  var front = items.slice(0, Math.max(0, first)), body = items.slice(Math.max(0, first)), keep = [];
  if (first < 0) { // no headings at all: only the opening lines can be front matter
    front = []; while (body.length && front.length < 12 && (NS_LEGAL_STRONG.test(body[0].x) || body[0].x.length < 70 && !/[“"”.!?]$/.test(body[0].x))) front.push(body.shift());
  }
  var frontLen = front.reduce(function (a, b) { return a + b.x.length; }, 0);
  front.forEach(function (b, n) {
    var x = b.x.replace(/^#+\s*/, ''), by = /^(?:written )?by[:\s]+([\p{Lu}][^\n,;]{2,60})$/iu.exec(x.replace(/[_*]/g, ''));
    var rawBy = b.raw && b.raw.length > 1 && /^by\s+(.{3,60})$/i.exec(b.raw[b.raw.length - 1]);
    if (by) { if (!meta.author) meta.author = by[1].trim(); credits.people.push(x); return; }
    if (rawBy) { if (!meta.author) meta.author = rawBy[1]; if (!meta.title) meta.title = b.raw.slice(0, -1).join(' ').replace(/^#+\s*/, ''); credits.people.push(x); return; }
    if (NS_LEGAL_STRONG.test(x) || NS_LEGAL_WEAK.test(x)) { nsAddLegal_(credits, x, true); return; }
    if (!meta.title && n < 3 && x.length < 90) { meta.title = x; return; }
    if (nsKey_(x) === nsKey_(meta.title) || nsKey_(x) === nsKey_(meta.author)) return;
    // Dedications and epigraphs are short. Anything longer may be story, so it stays in the book.
    if (first >= 0 && frontLen < 1500) credits.front.push(x); else keep.push(b);
  });
  if (keep.length) body = keep.concat(body);

  // Strong legal text anywhere; weak legal text only in the last stretch.
  var tailFrom = body.length - Math.min(25, Math.floor(body.length * 0.05));
  body = body.filter(function (b, n) {
    if (b.h) return true;
    var quoted = /^[“‘"«]/.test(b.x);
    if (!quoted && b.x.length < 1800 && NS_LEGAL_STRONG.test(b.x) && (/©|\bISBN\b|rights reserved|copyright\s+(?:©|\d{4})|licensed under|project gutenberg/i.test(b.x))) { nsAddLegal_(credits, b.x, true); return false; }
    if (!quoted && n >= tailFrom && n > 3 && b.x.length < 400 && /\b(?:published by|printed in|cover (?:art|design)|www\.|https?:\/\/|e-?book)\b/i.test(b.x)) { nsAddLegal_(credits, b.x, true); return false; }
    return true;
  });

  // Chapters
  var chapters = [], cur = null, part = '', pend = null;
  function start(title) { cur = { title: title, part: part, paras: [] }; chapters.push(cur); }
  for (i = 0; i < body.length; i++) {
    var b = body[i], h = b.h;
    if (h && h.k === 's') h = null, b = { x: b.x, minor: true };
    if (h) {
      var nxt = body[i + 1];
      var sub = '';
      if (h.bare && nxt && !nxt.h && nxt.x.length < 70 && (!/[.!?,;:…”"’'\]]$/.test(nxt.x) || (/^[^.!?]+\.$/.test(nxt.x) && nxt.x.split(' ').every(function (w) { return w.length < 4 || /^[^\p{L}]*\p{Lu}/u.test(w); }) && (body[i + 2] || { x: '' }).x.length > 90)) && !/^[“"‘'\[—*]/.test(nxt.x) && body[i + 2] && !nsBreak_(nxt.x)) { sub = nxt.x; i++; }
      else if (h.bare && nxt && nxt.h && nxt.h.k === 'm') { sub = nxt.h.x; i++; }
      var title = h.x.replace(pageNo, '').replace(/[\s.:—–-]+$/, '');
      if (h.k === 'n') title = /^\d+$|^[IVXLC]+$/.test(title) ? 'Chapter ' + title : title;
      if (sub) title += ' — ' + sub.replace(/[_*]/g, '');
      if (h.k === 'p') { part = title; if (nxt && !nxt.h && !sub || (body[i + 1] && !body[i + 1].h)) start(title); continue; }
      if (h.k === 'm' && nsKey_(title) === nsKey_(meta.title) && !chapters.length) continue;
      start(title);
      continue;
    }
    if (!cur) start(chapters.length ? 'Untitled' : (first > 0 ? 'Opening' : meta.title || 'Opening'));
    cur.paras.push(b);
  }
  chapters = chapters.filter(function (c, n) {
    if (!c.paras.length) return false;
    var size = c.paras.reduce(function (a, p) { return a + p.x.length; }, 0), k = nsKey_(c.title);
    // Remains of a contents page: a tiny chapter whose title comes back later.
    return size > 400 || !chapters.slice(n + 1).some(function (d) { return nsKey_(d.title) === k || nsKey_(d.part) === k; });
  });
  // A single huge chapter is split so that long books stay quick to render.
  var split = [];
  chapters.forEach(function (c) {
    var size = c.paras.reduce(function (a, p) { return a + p.x.length; }, 0);
    if (size < 90000 || chapters.length > 3) { split.push(c); return; }
    var n = 0, bag = [], acc = 0;
    c.paras.forEach(function (p, j) {
      bag.push(p); acc += p.x.length;
      if (acc > 24000 && (nsBreak_((c.paras[j + 1] || {}).x || '') || acc > 32000) || j === c.paras.length - 1) { split.push({ title: 'Section ' + (++n), part: c.part, paras: bag, auto: true }); bag = []; acc = 0; }
    });
  });
  if (split.length) chapters = split;
  if (!meta.title) meta.title = (hints.fileName || 'Untitled').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
  if (meta.author && !credits.people.some(function (p) { return p.indexOf(meta.author) >= 0; })) credits.people.unshift('By ' + meta.author);
  ['copyright', 'people', 'publication', 'license', 'front'].forEach(function (k) { credits[k] = credits[k].filter(function (x, i, a) { return x && a.indexOf(x) === i; }); });
  return { meta: meta, credits: credits, chapters: chapters };
}

function nsAddLegal_(c, x) {
  x = x.replace(/^#+\s*/, '');
  if (/creative commons|licen[sc]e|public domain|gutenberg/i.test(x)) c.license.push(x);
  else if (/copyright|©|\(c\)|rights reserved|no part of|moral right|permission|work of fiction/i.test(x)) c.copyright.push(x);
  else if (/\b(?:cover|edited|translated|illustrat|produced|proofread|transcrib|typeset)/i.test(x)) c.people.push(x);
  else c.publication.push(x);
}
function nsBreak_(x) { return /^[\s*•·~#⁂—–\-_=+]{1,20}$/.test(x) || /^(?:\* ?){2,}$/.test(x); }

/* ---------- dialogue segmentation ---------- */

function nsQuoteStyle_(paras) {
  var d = 0, s = 0, g = 0, dash = 0, j = 0;
  paras.forEach(function (p) {
    if (/[“"]/.test(p)) d++; if (/(?:^|\s)[‘'](?=\p{Lu})[^’']{2,}/u.test(p) && !/[“"]/.test(p)) s++;
    if (/[«»]/.test(p)) g++; if (/^[—–]\s?\S/.test(p)) dash++; if (/[「『]/.test(p)) j++;
  });
  if (j > d && j > 2) return 'j'; if (g > d && g > 2) return 'g'; if (s > d * 2 && s > 4) return 's'; if (dash > d * 2 && dash > 4) return 'dash';
  return 'd';
}

/** Split one paragraph into [{q:bool, x}] and report an unclosed quote. */
function nsSegments_(p, style, cont) {
  var o = '“', c = '”';
  if (style === 'dash') return { segs: /^[—–]/.test(p) ? [{ q: 1, x: p }] : [{ q: 0, x: p }], open: false };
  if (style === 'g') { o = '«'; c = '»'; if (/»[^«»]+«/.test(p) && !/^\s*«/.test(p) && /^\s*»/.test(p)) { o = '»'; c = '«'; } }
  if (style === 'j') { o = '「'; c = '」'; }
  if (style === 's') {
    p = p.replace(/(^|[\s(—–])['‘](?=\S)/g, function (m, a, i) { return a + (/^['‘](?:tis|twas|em|til|cause|\d\ds)\b/i.test(p.slice(i + a.length)) ? '’' : '\u0001'); })
      .replace(/([,.!?…—–\-_])['’](?=$|[\s),.;:—–])/g, '$1\u0002');
    o = '\u0001'; c = '\u0002';
  } else p = nsCurl_(p);
  var segs = [], i = 0, open = false;
  if (cont && p.charAt(0) !== o && p.indexOf(c) < 0) return { segs: [{ q: 0, x: p }], open: false };
  while (i < p.length) {
    var a = p.indexOf(o, i);
    if (a < 0) { segs.push({ q: 0, x: p.slice(i) }); break; }
    if (a > i) segs.push({ q: 0, x: p.slice(i, a) });
    var b = p.indexOf(c, a + 1);
    if (b < 0) { segs.push({ q: 1, x: p.slice(a) }); open = true; break; }
    segs.push({ q: 1, x: p.slice(a, b + 1) }); i = b + 1;
  }
  if (style === 's') segs.forEach(function (s) { s.x = s.x.replace(/\u0001/g, '‘').replace(/\u0002/g, '’'); });
  // Scare quotes and quoted titles stay in the prose.
  var speech = new RegExp('\\b(?:' + NS_SPEECH + ')\\b', 'i');
  segs.forEach(function (s, n) {
    if (!s.q || (n === segs.length - 1 && open)) return;
    var inner = s.x.slice(1, -1).trim(), words = inner.split(/\s+/).length;
    var ends = /[.,!?…—–\-_]$/.test(inner), prev = n ? segs[n - 1].x : '', next = segs[n + 1] ? segs[n + 1].x : '';
    if (n === 0 && ends) return;
    if (ends && (words > 2 || !prev.trim() || /[.!?:,—]\s*$/.test(prev) || speech.test(next.slice(0, 40)))) return;
    if (n === 0 && speech.test(next.slice(0, 40))) return;
    if (/[,:]\s*$/.test(prev) && speech.test(prev.slice(-60)) && words > 1) return;
    if (n === 0 && !next.trim()) return;
    s.q = 0;
  });
  var merged = [];
  segs.forEach(function (s) {
    if (!s.x) return;
    var l = merged[merged.length - 1];
    if (l && !l.q && !s.q) l.x += s.x; else merged.push({ q: s.q, x: s.x });
  });
  return { segs: merged, open: open };
}

/* ---------- cast ---------- */

function nsCast_(paras, known) {
  var C = {}, lower = {}, narr = paras.map(function (p) { return p.segs.filter(function (s) { return !s.q; }).map(function (s) { return s.x; }).join(' ¦ '); });
  var W = "\\p{Lu}[\\p{L}]*(?:['’\\-]\\p{Lu}?\\p{L}+)*";
  var nameRe = new RegExp('(?:\\b(?:' + NS_TITLES + ')\\b\\.?\\s+)?' + W + '(?:\\s+(?:(?:de|du|del|della|di|da|van|von|der|la|le|al|bin)\\s+){0,2}' + W + '){0,2}', 'gu');
  var spAfter = new RegExp('^\\s*,?\\s*(?:\\p{L}+ly\\s+)?(?:' + NS_SPEECH + ')\\b', 'iu');
  var spBefore = new RegExp('\\b(?:' + NS_SPEECH + ')\\s+(?:\\p{L}+ly\\s+)?$', 'iu');
  var titleRe = new RegExp('^(?:' + NS_TITLES + ')\\.?\\s+(?=\\p{Lu})', 'u');

  function add(name, d) {
    var c = C[name] || (C[name] = { n: 0, mid: 0, sp: 0, subj: 0, place: 0, voc: 0 });
    for (var k in d) c[k] += d[k];
  }
  function scan(x, isNarr) {
    var m; nameRe.lastIndex = 0;
    while ((m = nameRe.exec(x))) {
      var raw = m[0], at = m.index, end = at + raw.length;
      if (/\p{L}/u.test(x.charAt(at - 1))) continue;
      raw = raw.replace(/[’']s$/, '');
      var parts = raw.split(/\s+/), titled = titleRe.test(raw);
      var beforeTxt = x.slice(Math.max(0, at - 40), at);
      var initial = !beforeTxt.trim() || /[.!?…:“‘"¦—]["”’_]*\s*$/.test(beforeTxt);
      if (!titled) while (parts.length && NS_STOP[parts[0]]) { at += parts[0].length + 1; parts.shift(); initial = false; }
      while (parts.length && NS_STOP[parts[parts.length - 1]] && !(titled && parts.length < 3)) parts.pop();
      if (!parts.length || /^I['’]/.test(parts[0]) || (parts.length === 1 && (parts[0].length < 2 || (NS_STOP[parts[0]])))) continue;
      if (titled && parts.length < 2) continue;
      var name = parts.join(' ').replace(/^(Mr|Mrs|Ms|Dr|Capt|Col|Lt|Sgt|Prof|St)\s/, '$1. ');
      if (/^[\p{Lu}\s.]+$/u.test(name) && name.length > 3) continue;
      var after = x.slice(end, end + 40);
      var d = { n: 1 };
      if (!initial) d.mid = 1;
      if (isNarr) {
        if (spAfter.test(after) || spBefore.test(beforeTxt)) d.sp = 1;
        if (/^\s+(?:\p{L}+ly\s+)?(?:\p{Ll}+ed|was|had|stood|sat|ran|took|looked|felt|knew|thought|saw|came|went|held|kept|left|gave|made|drew|fell|threw|caught|swung|drove|struck|shook|leaned|is|has)\b/u.test(after) || /^['’]s\s+(?:face|eyes|hand|hands|voice|hair|head|arm|mouth|shoulder|sword|jaw)/.test(after)) d.subj = 1;
        if (/\b(?:in|at|to|from|near|of|through|toward|towards|into|across|outside|leaving|reached)\s+(?:the\s+)?$/i.test(beforeTxt)) d.place = 1;
      } else if (/,\s*$/.test(beforeTxt) && /^\s*[.!?,”]/.test(after)) d.voc = 1;
      add(name, d);
    }
  }
  paras.forEach(function (p, i) {
    scan(narr[i], true);
    p.segs.forEach(function (s) { if (s.q) scan(s.x.slice(1), false); });
    p.x.replace(/(?:^|[^\p{L}])(\p{Ll}{3,})(?!\p{L})/gu, function (m, w) { lower[w] = (lower[w] || 0) + 1; return m; });
  });
  var remembered = Object.create(null);
  Array.from(new Set(Object.keys(known).map(function (n) { return known[n]; }).filter(Boolean))).forEach(function (c) {
    [c.name].concat(c.aliases || []).forEach(function (n) {
      var key = n.toLocaleLowerCase(); if (remembered[key]) return; remembered[key] = 1;
      var re = new RegExp('(?<![\\p{L}])' + nsEsc_(n) + '(?![\\p{L}])', 'giu');
      if (paras.some(function (p) { return re.test(p.x); })) add(n, { n: 1, mid: 1, sp: 0, subj: 0, place: 0, voc: 0 });
    });
  });

  var names = Object.keys(C).filter(function (n) {
    var c = C[n], one = !/\s/.test(n);
    if (known[n] || known[n.toLocaleLowerCase()]) return true;
    if (one && lower[n.toLowerCase()] > Math.max(1, c.mid)) return false;
    if (titleRe.test(n)) return c.n >= 2 || c.sp > 0;
    if (c.sp && c.n >= 2) return !(c.place > c.n * 0.6 && c.sp < 2);
    if (c.voc && c.n >= 2 && c.mid) return true;
    if (c.place > c.n * 0.35) return false;
    return c.mid && c.subj >= 1 && c.n >= 3;
  });
  // "Mara Voss" may appear once while "Mara" appears everywhere: keep the full form.
  Object.keys(C).forEach(function (n) {
    if (names.indexOf(n) >= 0 || !/^\S+ \S+$/.test(n)) return;
    var t = titleRe.test(n), a = n.split(' ');
    if (!t && names.indexOf(a[0]) >= 0 && C[n].place < C[n].n && !NS_STOP[a[1]]) names.push(n);
    else if (t && Object.keys(C).some(function (x) { return x !== n && !titleRe.test(x) && /\s/.test(x) && x.split(' ').pop() === a[1] && names.indexOf(x.split(' ')[0]) >= 0; })) names.push(n);
  });
  names.sort(function (a, b) { return C[b].n - C[a].n; });

  // Merge aliases
  var full = names.filter(function (n) { return /\s/.test(n) && !titleRe.test(n); });
  // A two-word name accepted only as a phrase also needs its parts resolved.
  var root = {}; names.forEach(function (n) { root[n] = n; });
  function bare(n) { return n.replace(titleRe, ''); }
  function find(n) { while (root[n] !== n) n = root[n]; return n; }
  function join(a, b) { a = find(a); b = find(b); if (a !== b) root[a] = b; }
  names.forEach(function (n) {
    var t = titleRe.test(n), b = bare(n);
    if (!t && /\s/.test(n)) return;
    if (!t) {
      var f = full.filter(function (x) { return x.split(' ')[0] === n; })[0];
      if (f) return join(n, f);
      var l = full.filter(function (x) { return x.split(' ').pop() === n; }), ti = names.filter(function (x) { return titleRe.test(x) && bare(x) === n; });
      if (ti.length === 1) return join(n, ti[0]);
      if (!ti.length && l.length === 1) return join(n, l[0]);
      if (ti.length > 1 && (!l.length || C[ti[0]].n >= 3 * C[ti[1]].n)) return join(n, ti[0]); // sorted by frequency
      return;
    }
    if (/\s/.test(b)) { if (root[b]) join(b, n); return; }
    // Title + given name joins that person ("Captain Mara" = "Mara Voss").
    var g = full.filter(function (x) { return x.split(' ')[0] === b; })[0];
    if (g) return join(n, g);
    var ls = full.filter(function (x) { return x.split(' ').pop() === b && !(NS_FEMALE_TITLE.test(n) && nsNameSex_(x) === 'm') && !(NS_MALE_TITLE.test(n) && nsNameSex_(x) === 'f'); });
    var rivals = names.filter(function (x) { return titleRe.test(x) && bare(x) === b; });
    if (ls.length === 1 && rivals.length === 1) join(n, ls[0]);
  });
  var groups = {};
  names.forEach(function (n) { var r = find(n); (groups[r] = groups[r] || []).push(n); });
  var cast = Object.keys(groups).map(function (r) {
    var al = groups[r], tot = { n: 0, sp: 0 };
    al.forEach(function (n) { tot.n += C[n].n; tot.sp += C[n].sp; });
    var disp = al.slice().sort(function (a, b) { function w(x) { return /\s/.test(x) ? (titleRe.test(x) ? 1 : 2) : 0; } return w(b) - w(a) || C[b].n - C[a].n; })[0];
    return { name: disp, aliases: al, mentions: tot.n, sp: tot.sp };
  }).sort(function (a, b) { return b.mentions + b.sp * 4 - a.mentions - a.sp * 4; }).slice(0, 150);

  // Speaking roles: "said the captain"
  var roles = {}, all = narr.join('\n');
  var rr = new RegExp('\\b(?:' + NS_SPEECH + ')\\s+the\\s+(' + NS_ROLES + ')\\b|\\bthe\\s+(' + NS_ROLES + ')\\s+(?:' + NS_SPEECH + ')\\b', 'gi'), m;
  while ((m = rr.exec(all))) { var ro = (m[1] || m[2]).toLowerCase(); roles[ro] = (roles[ro] || 0) + 1; }
  Object.keys(roles).forEach(function (r) {
    if (roles[r] < 2) return;
    cast.push({ name: 'The ' + r.replace(/\b\p{L}/gu, function (c) { return c.toUpperCase(); }), aliases: [], role: r, mentions: roles[r], sp: roles[r] });
  });
  return cast;
}
function nsNameSex_(n) {
  if (NS_FEMALE_TITLE.test(n)) return 'f'; if (NS_MALE_TITLE.test(n)) return 'm';
  var f = ' ' + n.split(' ')[0].toLowerCase() + ' ';
  return NS_FEM_NAMES.indexOf(f) >= 0 ? 'f' : NS_MASC_NAMES.indexOf(f) >= 0 ? 'm' : '';
}

/** Add only nicknames introduced by an explicit naming phrase in the source. */
function nsNicknames_(text, cast) {
  cast.forEach(function (c) {
    var names = [c.name].concat(c.aliases || []).filter(Boolean).sort(function (a, b) { return b.length - a.length; });
    if (!names.length) return;
    var re = new RegExp("(?<![\\p{L}])(?:" + names.map(nsEsc_).join('|') + ")\\s*(?:,?\\s*(?:also\\s+known\\s+as|known\\s+as|called|nicknamed|aka)\\s+|\\(\\s*(?:known\\s+as|called|nicknamed)\\s+)[“‘\\u0022']?([\\p{Lu}][\\p{L}\\p{M}\\d._’-]*(?:\\s+[\\p{Lu}][\\p{L}\\p{M}\\d._’-]*)?)[”’\\u0022']?", 'gu');
    var m;
    while ((m = re.exec(text))) {
      var alias = m[1].replace(/[.,;:!?]+$/, '').trim();
      if (alias && !NS_STOP[alias] && !names.some(function (n) { return n.toLowerCase() === alias.toLowerCase(); }) && c.aliases.indexOf(alias) < 0) c.aliases.push(alias);
    }
  });
}

/** Apply edited aliases to existing dialogue boxes when their tag names a speaker. */
function nsApplyAliases_(novel, edited, merged, removed) {
  var owners = Object.create(null);
  function root(i) { var n = 0; while (merged && merged[i] != null && n++ < 20) i = merged[i]; return i; }
  novel.characters.forEach(function (c, i) {
    [c.name].concat(c.aliases || [], edited && edited[i] || []).filter(Boolean).forEach(function (a) {
      var key = a.trim().toLocaleLowerCase();
      if (!key) return;
      var who = root(i);
      if (owners[key] == null) owners[key] = who;
      else if (owners[key] !== who) owners[key] = -1;
    });
  });
  (removed || []).forEach(function (a) { var key = a.trim().toLocaleLowerCase(); if (key && owners[key] == null) owners[key] = -1; });
  var keys = Object.keys(owners).sort(function (a, b) { return b.length - a.length; });
  if (!keys.length) return novel;
  novel.chapters.forEach(function (ch) { ch.blocks.forEach(function (b) {
    if (b.t !== 'd') return;
    var tag = (b.s || []).filter(function (s) { return s[0] === 'n'; }).map(function (s) { return s[1]; }).join(' ');
    if (!tag) return;
    var hits = keys.filter(function (k) {
      var n = nsEsc_(k), before = '(?<![\\p{L}])' + n + '(?:,[^,]{2,40},)?\\s+(?:\\p{L}+ly\\s+|then\\s+|had\\s+)?(?:' + NS_SPEECH + ')(?![\\p{L}])', after = '(?<![\\p{L}])(?:' + NS_SPEECH + ')\\s+(?:\\p{L}+ly\\s+)?' + n + '(?![\\p{L}])';
      return new RegExp('(?:' + before + '|' + after + ')', 'iu').test(tag);
    }).map(function (k) { return owners[k]; }).filter(function (i, n, a) { return a.indexOf(i) === n; });
    if (hits.length === 1 && hits[0] >= 0) { b.c = hits[0]; b.k = 0.98; }
    else if (hits.length) { b.c = null; b.k = 0; }
  }); });
  if (novel.stats) {
    var dialogue = 0, tagged = 0, unknown = 0;
    novel.characters.forEach(function (c) { c.lines = 0; });
    novel.chapters.forEach(function (ch) { ch.blocks.forEach(function (b) { if (b.t !== 'd') return; dialogue++; if (b.c == null || !novel.characters[b.c]) unknown++; else { novel.characters[b.c].lines++; if (b.k > 0.65) tagged++; } }); });
    novel.stats.dialogue = dialogue; novel.stats.tagged = tagged; novel.stats.unknown = unknown;
  }
  return novel;
}

/* ---------- description -> portrait traits ---------- */

function nsTraits_(ch, sents) {
  var t = {}, txt = sents.join(' '), m;
  function has(re) { return re.test(txt); }
  if ((m = /\b(black|dark|raven|brown|chestnut|blond|blonde|fair|golden|flaxen|red|auburn|ginger|copper|grey|gray|silver|white|sandy)[\s-]+(?:\p{L}+[\s,-]+){0,2}(?:hair(?:ed)?|curls|locks|braids?|ponytail|mane)\b|\bhair\b[^.;]{0,30}?\b(black|dark|brown|blond|blonde|golden|red|auburn|grey|gray|silver|white)\b/iu.exec(txt))) {
    var hc = (m[1] || m[2]).toLowerCase();
    t.hair = /black|dark|raven|brown|chestnut/.test(hc) ? 'dark' : /grey|gray|silver|white/.test(hc) ? 'grey' : /blond|fair|golden|flaxen|sandy/.test(hc) ? 'light' : 'mid';
  }
  if (!t.hair && has(/\b(?:grey|gray|white|silver)\s+(?:beard|moustache|whiskers)/i)) t.hair = 'grey';
  if (has(/\b(?:bald|balding|hairless|shaved head|shaven head)\b/i)) t.style = 'bald';
  else if (has(/\b(?:braids?|braided|plait(?:ed)?)\b/i)) t.style = 'braid';
  else if (has(/\bponytail\b/i)) t.style = 'pony';
  else if (has(/\b(?:hair|bun)\b[^.]{0,25}\b(?:bun|pinned up|knot(?:ted)?)\b|\bin a bun\b/i)) t.style = 'bun';
  else if (has(/\b(?:curly|curls|curled|frizzy)\b/i)) t.style = 'curly';
  else if (has(/\blong[\s,-]+(?:\p{L}+[\s,-]+){0,2}hair|hair\b[^.]{0,30}\b(?:shoulders?|long|waist|down (?:his|her) back)\b/iu)) t.style = 'long';
  else if (has(/\b(?:short|cropped|close-cut|clipped)[\s,-]+(?:\p{L}+[\s,-]+){0,2}hair|hair\b[^.]{0,20}\b(?:cropped|cut short)\b/iu)) t.style = 'short';
  if (has(/\b(?:beard|bearded|whiskers|whiskered)\b/i)) t.beard = 'full'; else if (has(/\bgoatee\b/i)) t.beard = 'goatee'; else if (has(/\b(?:moustache|mustache|moustached)\b/i)) t.beard = 'moustache'; else if (has(/\b(?:stubble|unshaven)\b/i)) t.beard = 'stubble';
  if (has(/\b(?:spectacles|eyeglasses|monocle|(?:his|her|wire|rimmed|thick) glasses)\b/i)) t.glasses = 1;
  if (has(/\b(?:scar|scarred)\b/i)) t.scar = 1;
  if (has(/\beye-?patch\b/i)) t.patch = 1;
  if (has(/\bfreckle/i)) t.freckles = 1;
  if (has(/\b(?:crown|circlet|tiara)\b/i)) t.hat = 'crown'; else if (has(/\b(?:hood|hooded|cowl)\b/i)) t.hat = 'hood'; else if (has(/\b(?:helmet|helm)\b/i)) t.hat = 'helmet'; else if (has(/\b(?:hat|bowler|fedora|tricorne?)\b/i)) t.hat = 'hat'; else if (has(/\bcap\b/i)) t.hat = 'cap';
  if (has(/\b(?:elderly|aged|wrinkled|weathered|ancient|white-haired|grey-haired|gray-haired)\b|\bold (?:man|woman|lady|sailor|soldier)\b/i)) t.age = 'old';
  else if (has(/\b(?:boy|girl|child|teenager|teenage)\b/i) && ch.mentions > 0 && has(/\b(?:was|only|a|the) (?:\p{L}+ )?(?:boy|girl|child)\b/iu)) t.age = 'young';
  if (has(/\b(?:gaunt|thin|lean|slender|narrow-faced|hollow-cheeked|wiry)\b/i)) t.build = 'thin'; else if (has(/\b(?:broad|burly|stout|heavyset|square-jawed|massive|fat|huge)\b/i)) t.build = 'broad';
  if (has(/\b(?:coat|jacket|collar)\b/i)) t.wear = 'coat'; else if (has(/\b(?:armou?r|breastplate|mail)\b/i)) t.wear = 'armor'; else if (has(/\b(?:suit|tie|waistcoat)\b/i)) t.wear = 'suit'; else if (has(/\b(?:cloak|cape|robe)s?\b/i)) t.wear = 'cloak';
  return t;
}
var NS_LOOK = /\b(?:hair(?:ed)?|eyes?|face|beard(?:ed)?|moustache|mustache|scar(?:red)?|spectacles|glasses|tall|short|thin|broad|gaunt|bald|wrinkled|freckle\w*|braid\w*|shoulders|cheek\w*|jaw|coat|cloak|hat|hood|old man|old woman|young)\b/i;

/* ---------- action ---------- */

var NS_FIG = /\b(?:fell (?:asleep|in love|silent|quiet|ill|sick|back on|to talking)|shot (?:\p{L}+ )?(?:a|an) (?:look|glance|smile)|struck (?:by|me as|him as|her as|up|dumb|a (?:match|deal|bargain|pose))|the clock struck|threw (?:a glance|open|up (?:his|her)|on (?:his|her)|back (?:his|her) head)|ran (?:a|his|her|my) (?:hand|finger|fingers|eyes|thumb)|hit upon|fired from|drew (?:a (?:deep |long |slow )?breath|near|back|closer|up|away|to a)|caught (?:his|her|my|a) (?:eye|breath|glimpse)|slammed the door|kicked off|kicked (?:his|her) (?:shoes|boots|heels)|broke (?:the silence|into a)|charged (?:him|her|me|them) \p{L}+ (?:pounds|dollars)|ran (?:out of|into (?:an )?old)|burst (?:out|into) (?:laughing|tears|crying|laughter)|blocked (?:the (?:view|light|sun))|threw (?:himself|herself) into (?:his|her|the) (?:work|chair))\b/giu;
var NS_ACT = [
  ['explode', 3, /\b(?:explod\w+|explosion|detonat\w+|blew apart|erupted in flames?)\b/gi],
  ['shoot', 3, /\b(?:opened fire|gunshots?|pulled the trigger|squeezed the trigger|(?:he|she|they|who|and|\p{Lu}\p{L}+) fired|fired (?:again|twice|once|at|back|a shot|two|three|into|blind)|shots? (?:was|were|rang|cracked|had been fired)|firing (?:at|into|from)|pistol-shots?|volley|shot (?:him|her|them|at|back|rang|through|the)|muzzle|bullets?)\b/gu],
  ['arrow', 3, /\b(?:loosed (?:an|the|his|her|another)|an arrow|arrows (?:flew|fell|hissed|rained)|crossbow bolt)\b/g],
  ['clash', 3, /\b(?:parried|parry|parries|parrying|clashed|blades? (?:met|locked|rang)|steel (?:met|rang|on steel)|riposte\w*|deflected|warded off|blocked)\b/gi],
  ['thrust', 3, /\b(?:stabbed|stabs|lunged|lunges|lunge|impaled|ran (?:him|her) through|thrust (?:the|his|her|a|at|forward|again)|drove (?:the|his|her) (?:blade|knife|sword|dagger|spear|point))\b/gi],
  ['slash', 3, /\b(?:slashed|slashes|slashing|sliced|hacked|cleaved|swung (?:the|his|her|again|at|hard|low|high|wildly)|swing(?:s|ing)? (?:the|his|her) (?:sword|axe|blade|club)|cut (?:him|her|down the) down|cut down (?:the|him|her|his|two|three)|gave (?:me|him|her) a cut|sword (?:came|swept|flashed|arced)|blade (?:came|swept|flashed|arced|sang|hissed|caught|whistled))\b/gi],
  ['kick', 3, /\b(?:kicked|kicks|knee(?:d)? (?:him|her)|stamped|stomped|swept (?:his|her|the) legs?|boot (?:caught|slammed|connected))\b/gi],
  ['punch', 3, /\b(?:punch(?:ed|es)?|jabbed|uppercut|backhanded|slapped|headbutted|head-butted|elbowed|smashed|pummel\w+|drove (?:the|his|her|an?) (?:elbow|fist|shoulder|knee)|fists? (?:caught|connected|slammed|crashed|cracked|struck|flew|landed|found|drove|met)|hit (?:him|her|the man|back|again)|struck (?:him|her|the|again|out|first|back)|(?:landed|threw) a (?:blow|punch|right|left|hook)|knocked (?:him|her|the))\b/gi],
  ['grapple', 2, /\b(?:grappl\w+|wrestl\w+|tackled|tackles|chok(?:ed|ing) (?:him|her|the)|pinned (?:him|her|the)|strangl\w+|seized (?:him|her) by|grabbed (?:him|her|his|the man|a fistful)|caught (?:his|her) wrist|locked (?:his|her) arm|twisted (?:his|her) arm|headlock|by the throat)\b/gi],
  ['throw', 2, /\b(?:hurled|flung|hurls|threw (?:him|her|the|a|his|himself|herself)|slammed (?:him|her|into|against))\b/gi],
  ['dodge', 2, /\b(?:ducked|ducks|dodged|dodges|sidestepped|rolled (?:away|aside|clear|under|to)|twisted (?:away|aside|clear)|leapt (?:back|aside|away)|jumped (?:back|aside)|dived|dove (?:for|behind|under)|spun (?:away|aside|around|and))\b/gi],
  ['fight', 2, /\b(?:fought|fighting (?:him|her|them|back|hand)|(?:one|a|the|his|her|another|stunning|last|heavy|first|terrible|violent) blow|blows|attacked|beat (?:him|her|them|down)|fell (?:\p{L}+ly )?(?:upon|on) (?:him|her|them|the (?:other|enemy|man))|sprang (?:at|on|upon)|leap(?:t|ed) (?:upon|on) (?:him|her|me)|laid \p{L}+ \p{L}+ (?:senseless|low)|struggled? (?:with|against)|set (?:upon|about) (?:him|her|them))\b/gu],
  ['fall', 2, /\b(?:collapsed|crumpled|staggered|reeled|sprawl\w+|rolled headlong|fell with (?:his|her)|men fell|went down|fell (?:to|back|hard|against|heavily|face|and|on|over|from)|dropped to (?:his|her|one|the)|hit the (?:floor|ground|wall|deck|stones|dirt)|crashed (?:to|into|against|through|down))\b/gi],
  ['run', 1, /\b(?:charged|sprinted|chased|pursued|rushed (?:at|him|her|them|forward)|bolted|raced|ran (?:at|for|after|toward|towards|straight)|leapt (?:at|over|from|onto|forward)|vaulted)\b/gi],
  ['draw', 1, /\b(?:drew (?:his|her|the|a|their) (?:sword|blade|knife|gun|pistol|dagger|revolver|weapon|steel)|swords? (?:drawn|raised)|raised (?:his|her|the) (?:sword|fists?|blade|gun|pistol|axe|rifle|spear))\b/gi]
];
var NS_CTX = /\b(?:blood|bloody|bleeding|sword|blade|knife|dagger|axe|spear|shield|gun|pistol|rifle|revolver|fists?|attackers?|assailants?|adversary|antagonist|foe|opponent|cutlass(?:es)?|hanger|musket|pirates?|mutineers?|steel|enemy|enemies|assassins?|bandits?|raiders?|wound(?:ed)?|scream(?:ed)?|snarl(?:ed)?|throat|ribs|jaw|pain)\b/gi;
var NS_WEAPON = [['sword', /\b(?:swords?|hanger|blades?|sabre|saber|rapier|cutlass|katana|longsword|steel)\b/i], ['knife', /\b(?:knife|dagger|dirk|stiletto|scalpel)\b/i], ['gun', /\b(?:gun|pistol|revolver|handgun|trigger|muzzle|bullets?|fired)\b/i], ['rifle', /\b(?:rifle|shotgun|musket|carbine)\b/i], ['axe', /\b(?:axe|hatchet|mace|hammer|club)\b/i], ['spear', /\b(?:spear|pike|lance|staff|harpoon|boathook)\b/i], ['bow', /\b(?:bow|arrows?|crossbow)\b/i]];
var NS_SET = [['forest', /\b(?:forest|woods?|trees|pines|undergrowth|jungle|grove)\b/gi], ['sea', /\b(?:deck|ship|sea|waves|mast|harbou?r|pier|dock|quay|boat|rigging)\b/gi], ['city', /\b(?:street|alley|rooftop|city|pavement|cobbles|cobblestones|warehouse|market|taxi|car park)\b/gi], ['hall', /\b(?:hall|castle|throne|pillars?|columns?|cathedral|church|temple|courtyard|battlements)\b/gi], ['mountain', /\b(?:mountain|cliff|ridge|rocks?|canyon|pass|peak)\b/gi], ['desert', /\b(?:desert|dunes?|sand)\b/gi], ['field', /\b(?:field|meadow|grass|battlefield|plain|hill|road)\b/gi], ['room', /\b(?:room|kitchen|table|door|window|corridor|floor|staircase|stairs|tavern|bar|inn|library|office|cellar)\b/gi]];

function nsAction_(x) {
  var y = x.replace(NS_FIG, ' '), hard = 0, soft = 0, kinds = [], m;
  NS_ACT.forEach(function (a) {
    a[2].lastIndex = 0;
    while ((m = a[2].exec(y))) { if (a[1] >= 3) hard++; else soft += a[1]; kinds.push([m.index, a[0], a[1]]); }
  });
  var ctx = (y.match(NS_CTX) || []).length;
  var sents = Math.max(1, nsSentences_(x).length), avg = x.length / sents;
  var total = hard * 3 + soft + Math.min(3, ctx);
  if (kinds.length > 1 && avg < 70) total += 1;
  // Dilute long reflective paragraphs that mention one violent verb.
  var density = total / Math.max(1, x.length / 260);
  kinds.sort(function (a, b) { return b[2] - a[2] || a[0] - b[0]; });
  return { hard: hard, total: density < 1.35 ? total * 0.4 : total, kinds: kinds };
}

function nsPanelText_(x) {
  var out = [], cur = '', ss = nsSentences_(x);
  ss.forEach(function (s, i) {
    cur += s;
    var acts = nsAction_(cur).kinds.length, rest = x.length - out.join('').length - cur.length;
    if ((acts && cur.length > 110 && rest > 70) || cur.length > 300) { out.push(cur); cur = ''; }
  });
  if (cur) { if (out.length && cur.length < 60) out[out.length - 1] += cur; else out.push(cur); }
  while (out.length > 4) { var b = 0; for (var i = 1; i < out.length - 1; i++) if (out[i].length + out[i + 1].length < out[b].length + out[b + 1].length) b = i; out.splice(b, 2, out[b] + out[b + 1]); }
  return out;
}

/* ---------- main ---------- */

function parseNovel_(text, hints) {
  hints = hints || {};
  text = nsNormalize_(text);
  var st = nsStructure_(text, hints), flat = [];
  st.chapters.forEach(function (c, ci) { c.paras.forEach(function (p) { p.ci = ci; flat.push(p); }); });
  var style = nsQuoteStyle_(flat.map(function (p) { return p.x; })), open = false;
  flat.forEach(function (p) {
    p.x = p.x.replace(/(^|[^*\w])\*{1,3}([^*\n]+?)\*{1,3}(?!\w|\*)/g, '$1_$2_').replace(/^>\s+/, '');
    p.br = nsBreak_(p.x);
    if (p.br || p.minor) { p.segs = [{ q: 0, x: p.x }]; open = false; return; }
    var s = nsSegments_(p.x, style, open); p.segs = s.segs; p.cont = open && s.segs[0].q; open = s.open;
  });
  var real = flat.filter(function (p) { return !p.br && !p.minor; });
  // People already met in earlier chapters of the same book (see nsAddChapters_).
  var known = Object.create(null);
  (hints.cast || []).forEach(function (c) { if (!c.role) [c.name].concat(c.aliases || []).forEach(function (n) { if (known[n] == null) known[n] = c; if (known[n.toLocaleLowerCase()] == null) known[n.toLocaleLowerCase()] = c; }); });
  var cast = nsCast_(real, known), byPrior = new Map(), unified = [];
  cast.forEach(function (c) {
    var prior = Array.from(new Set([c.name].concat(c.aliases).map(function (n) { return known[n] || known[n.toLocaleLowerCase()]; }).filter(Boolean)));
    var target = prior.length === 1 && byPrior.get(prior[0]);
    if (target) {
      [c.name].concat(c.aliases).forEach(function (n) { if (n && target.aliases.indexOf(n) < 0) target.aliases.push(n); });
      target.name = prior[0].name; target.mentions += c.mentions; target.sp += c.sp;
    } else {
      target = c; unified.push(c); if (prior.length === 1) byPrior.set(prior[0], target);
    }
    if (prior.length === 1) {
      target.name = prior[0].name;
      [prior[0].name].concat(prior[0].aliases || []).forEach(function (n) { if (n && n !== target.name && target.aliases.indexOf(n) < 0) target.aliases.push(n); });
    }
  });
  cast = unified;
  nsNicknames_(text, cast);

  var narrI = 0, narrLen = 0;
  real.forEach(function (p) { p.segs.forEach(function (s) { if (!s.q) { narrLen += s.x.length; narrI += (s.x.match(/\b(?:I|my|me)\b/g) || []).length; } }); });
  var firstPerson = narrI > 6 && narrI / Math.max(1, narrLen) > 0.004;
  if (firstPerson) cast.push({ name: 'Narrator', aliases: [], narrator: true, mentions: narrI, sp: 0 });
  cast.forEach(function (c, i) { c.i = i; c.lines = 0; c.he = 0; c.she = 0; c.sents = []; });

  var alias = Object.create(null), list = [];
  function addAlias(a, i) { var key = a.toLocaleLowerCase(); if (alias[key] == null) alias[key] = i; else if (alias[key] !== i) alias[key] = -1; list.push(a); }
  cast.forEach(function (c) { [c.name].concat(c.aliases).forEach(function (a) { addAlias(a, c.i); }); if (c.role) addAlias('the ' + c.role, c.i); });
  list.sort(function (a, b) { return b.length - a.length; });
  var roleList = cast.filter(function (c) { return c.role; }).map(function (c) { return c.role; }).sort(function (a, b) { return b.length - a.length; });
  var NAME = list.length ? '(?:' + list.map(function (a) { return nsEsc_(a).replace(/\\\. /, '\\.?\\s'); }).join('|') + ')' : '(?!)';
  var ROLE = roleList.length ? '[Tt]he (?:' + roleList.join('|') + ')' : '(?!)';
  var nameRe = new RegExp("(?<![\\p{L}])(" + NAME + '|' + ROLE + ")(?![\\p{L}])", 'giu');
  var SUBJ = '(' + NAME + '|' + ROLE + '|[Hh]e|[Ss]he|I)';
  var tagA = new RegExp('(?<![\\p{L}])(?:' + NS_SPEECH + ')\\s+(?:\\p{L}+ly\\s+)?' + SUBJ + '(?![\\p{L}])', 'iu');
  var tagB = new RegExp('(?<![\\p{L}])' + SUBJ + '(?:,[^,]{2,40},)?\\s+(?:\\p{L}+ly\\s+|then\\s+|had\\s+)?(?:' + NS_SPEECH + ')(?![\\p{L}])', 'iu');
  var lead = new RegExp('^[\\s¦,.—–-]*(?:(?:Then|And|But|As|When|At last|Finally|Slowly|Suddenly),?\\s+)?' + SUBJ + "(?![\\p{L}])(?!['’]s)", 'iu');
  function idOf(s) {
    s = s.replace(/^The /, 'the ').replace(/\s+/g, ' ');
    var key = s.toLocaleLowerCase();
    if (key in alias) return alias[key] < 0 ? null : alias[key];
    var t = s.replace(/^(\p{L}+) /u, '$1. ').toLocaleLowerCase(); return t in alias && alias[t] >= 0 ? alias[t] : null;
  }

  // Pass 1: gender and look
  var last = null, lastP = -1, intro = null, met = {};
  real.forEach(function (p, pi) {
    if (p.ci !== lastP) { last = null; lastP = p.ci; }
    if (p.segs.some(function (s) { return s.q; })) last = null;
    var ss = nsSentences_(p.segs.filter(function (s) { return !s.q; }).map(function (s) { return s.x; }).join(' '));
    ss.forEach(function (s) {
      var ids = {}, m; nameRe.lastIndex = 0;
      while ((m = nameRe.exec(s))) { var id = idOf(m[1]); if (id != null) ids[id] = 1; }
      // "A girl with red hair was wiping a table." The name often comes a few lines later.
      var intr = /^\W*(?:(?:\p{L}+ly|There|Behind|Beside|In|At|On|Near)\b[^.]{0,60}?)?\b(?:[Aa]n?|[Tt]he)\s+(?:[\p{Ll}-]+,?\s+){0,4}(man|woman|girl|boy|figure|lady|gentleman|youth|creature|stranger)\b/u.exec(s);
      nameRe.lastIndex = 0; var fn = nameRe.exec(s);
      if (intr && (!fn || fn.index > intr[0].length) && nsDescribes_(s)) intro = { at: pi, sex: /woman|girl|lady/.test(intr[1]) ? 'f' : /man|boy/.test(intr[1]) ? 'm' : '', s: s.trim() };
      Object.keys(ids).forEach(function (id) { meet(+id, pi); });
      var k = Object.keys(ids), who = k.length === 1 ? cast[k[0]] : (!k.length && /^\W*(?:He|She|His|Her)\b/.test(s)) ? last : null;
      if (who) {
        who.he += (s.match(/\b(?:he|his|him|himself)\b/gi) || []).length; who.she += (s.match(/\b(?:she|her|hers|herself)\b/gi) || []).length;
        var lk = s.search(NS_LOOK);
        nameRe.lastIndex = 0; var nm = nameRe.exec(s);
        if (who.sents.length < 10 && lk >= 0 && (!nm || nm.index < lk) && !/^\W*\p{Ll}/u.test(s) && nsDescribes_(s)) who.sents.push(s.trim());
        last = who;
      } else if (k.length) last = null;
    });
    p.segs.forEach(function (s) { if (!s.q) return; var m; nameRe.lastIndex = 0; while ((m = nameRe.exec(s.x))) { var id = idOf(m[1]); if (id != null) meet(id, pi); } });
  });
  function meet(id, pi) {
    if (met[id]) return; met[id] = 1;
    var c = cast[id], sex = nsNameSex_(c.name);
    if (intro && pi - intro.at <= 4 && (!sex || !intro.sex || sex === intro.sex)) { c.sents.unshift(intro.s); if (intro.sex === 'f') c.she += 2; if (intro.sex === 'm') c.he += 2; intro = null; }
  }
  cast.forEach(function (c) {
    var g = nsNameSex_(c.name);
    if (!g && c.role) g = /queen|princess|woman|girl|waitress|nurse|witch|maid|landlady/.test(c.role) ? 'f' : /king|prince$|man|boy|priest|monk|landlord|butler/.test(c.role) ? 'm' : '';
    if (c.he + c.she > 2 && !NS_FEMALE_TITLE.test(c.name) && !NS_MALE_TITLE.test(c.name)) { var q = g ? 4 : 1.6; if (c.he > c.she * q) g = 'm'; else if (c.she > c.he * q) g = 'f'; }
    if (!g && c.he !== c.she) g = c.he > c.she ? 'm' : 'f';
    var k = known[c.name] || known[c.aliases[0]];
    c.gender = k && k.gender !== 'n' ? k.gender : g || 'n';
  });

  // Pass 2: attribution and blocks
  var chapters = st.chapters.map(function (c, i) { return { i: i, title: c.title, part: c.part || '', blocks: [] }; });
  var sinceD = 99, lastCi = -1, voc = null, lastD = null, unk = 0, tagged = 0, dcount = 0;
  function pron(w) {
    if (w === 'I') return firstPerson ? cast.length - 1 : null;
    var g = /^he$/i.test(w) ? 'm' : 'f';
    // A pronoun is not enough to choose between two people of the same gender.
    // Recent mention and turn order are weak evidence in novels with ensemble casts.
    var candidate = null;
    for (var i = 0; i < cast.length; i++) {
      if (cast[i].gender !== g) continue;
      if (candidate != null) return null;
      candidate = i;
    }
    return candidate;
  }
  function who(w) { return /^(?:he|she|I)$/i.test(w) ? pron(w) : idOf(w); }
  function mentions(x) { var m, out = []; nameRe.lastIndex = 0; while ((m = nameRe.exec(x))) { var id = idOf(m[1]); if (id != null) out.push(id); } return out; }

  flat.forEach(function (p) {
    var B = chapters[p.ci].blocks;
    if (p.ci !== lastCi) { sinceD = 99; voc = null; lastD = null; lastCi = p.ci; }
    if (p.br) { B.push({ t: 'b' }); sinceD = 99; voc = null; lastD = null; return; }
    if (p.minor) { B.push({ t: 'h', x: p.x }); return; }
    var S = p.segs, dia = S.some(function (s) { return s.q; });
    if (!dia) { B.push({ t: 'p', x: p.x }); sinceD++; return; }

    var c = null, conf = 0, m, n;
    for (n = 0; n < S.length && c == null; n++) if (!S[n].q) {
      var near = n && S[n - 1].q ? nsSentences_(S[n].x)[0] || '' : S[n].x.slice(-90);
      if ((m = tagA.exec(near) || tagB.exec(near))) {
        c = who(m[1]); conf = /^(?:he|she)$/i.test(m[1]) ? 0.75 : 0.98;
      }
    }
    if (c == null) for (n = 0; n < S.length && c == null; n++) if (!S[n].q) { // action beat
      var ss = nsSentences_(S[n].x), f = n ? ss[0] : ss[ss.length - 1] || '';
      if ((m = lead.exec(f || ''))) { c = who(m[1]); conf = 0.7; }
      if (c == null && !n) { var mm = mentions(S[0].x); if (mm.length) { c = mm[0]; conf = 0.6; } }
    }
    if (c == null && p.cont && lastD) { c = lastD.c; conf = 0.9; }
    if (c == null && voc != null && sinceD < 1 && (!lastD || voc !== lastD.c)) { c = voc; conf = 0.6; }
    // Turn order alone cannot establish who spoke, even in adjacent paragraphs.
    dcount++; if (c == null) unk++; else if (conf > 0.65) tagged++;

    // Emit: tags stay inside the box, longer narration becomes prose.
    var box = null;
    S.forEach(function (s, k) {
      if (s.q) { if (!box) { box = { t: 'd', c: c, k: conf, s: [] }; B.push(box); } box.s.push(['q', s.x.trim()]); return; }
      if (!s.x.trim()) return;
      if (!k) { // before the first quote
        var tr = s.x.trim();
        if (tr.length < 60 && /[,:]$/.test(tr)) { box = { t: 'd', c: c, k: conf, s: [['n', tr]] }; B.push(box); } else B.push({ t: 'p', x: tr });
        return;
      }
      var parts = nsSentences_(s.x), head = parts.shift() || '', isTag = tagA.test(head) || tagB.test(head) || head.trim().length < 46;
      if (!isTag && !(k < S.length - 1 && /[,—–-]\s*$/.test(s.x) && s.x.length < 160)) { parts.unshift(head); head = ''; }
      if (head && box) box.s.push(['n', head.trim()]);
      var rest = parts.join('').trim();
      if (rest) { B.push({ t: 'p', x: rest }); box = null; }
    });
    voc = null;
    S.forEach(function (s) { if (!s.q) return; var v = mentions(s.x).filter(function (id) { return id !== c && cast[id].aliases.some(function (a) { return new RegExp('(?:^[“‘"«]?|,\\s)' + nsEsc_(a) + '[,.!?”’]', 'u').test(s.x); }); }); if (v.length) voc = v[0]; });
    if (c != null) cast[c].lines++;
    lastD = { c: c }; sinceD = 0;
  });

  // Pass 3: action scenes
  var sc = 0, panels = 0;
  chapters.forEach(function (ch) {
    var B = ch.blocks, A = B.map(function (b) { return b.t === 'p' ? nsAction_(b.x) : null; }), out = [], i = 0;
    while (i < B.length) {
      var warm = A[i] && A[i].total >= 3;
      if (!warm) { out.push(B[i++]); continue; }
      var j = i, end = i, gap = 0, sum = 0, hot = 0, nP = 0, hard = 0;
      for (; j < B.length; j++) {
        if (B[j].t === 'b' || B[j].t === 'h') break;
        if (A[j] && A[j].total >= 3) { end = j; gap = 0; sum += A[j].total; hard += A[j].hard; nP++; if (A[j].hard && A[j].total >= 5) hot++; }
        else if (++gap > (B[j].t === 'd' ? 3 : 1)) break;
      }
      if (!(hot && hard >= 1 && sum >= 9 && (nP >= 2 || sum >= 12))) { for (; i <= end; i++) out.push(B[i]); continue; }
      sc++;
      // setting is read from the scene plus the page before it
      var ctx = '', from = Math.max(0, i - 14);
      for (j = from; j <= end; j++) ctx += ' ' + (B[j].x || '');
      var env = nsEnv_(ctx), place = nsPlace_(B.slice(0, i), env.set), act = [], wLast = null;
      for (j = Math.max(0, i - 4); j < i; j++) if (B[j].x) act = mentions(B[j].x).concat(act); else if (B[j].c != null) act.unshift(B[j].c);
      for (; i <= end; i++) {
        var b = B[i];
        if (b.t === 'd') { b.sc = sc; if (b.c != null) act.unshift(b.c); out.push(b); continue; }
        if (!A[i] || !A[i].kinds.length) { if (b.t === 'p') b.sc = sc; out.push(b); continue; }
        nsPanelText_(b.x).forEach(function (x) {
          var a = nsAction_(x), k = a.kinds[0] ? a.kinds[0][1] : 'stand', at = a.kinds[0] ? a.kinds[0][0] : 0;
          var ids = [], mt; nameRe.lastIndex = 0;
          while ((mt = nameRe.exec(x))) { var id = idOf(mt[1]); if (id != null && !ids.some(function (q) { return q[1] === id; })) ids.push([mt.index, id]); }
          var pr = /\b(He|She|he|she|I)\b/.exec(x), A1 = null, B1 = null;
          var before = ids.filter(function (q) { return q[0] <= at; });
          if (before.length) A1 = before[before.length - 1][1];
          else if (pr && pr.index < at) { var w = pr[1]; if (w === 'I') A1 = firstPerson ? cast.length - 1 : null; else act.some(function (q) { if (cast[q].gender === (/h/.test(w[0].toLowerCase()) ? 'm' : 'f')) { A1 = q; return true; } }); }
          ids.some(function (q) { if (q[1] !== A1) { B1 = q[1]; return true; } });
          // "the second man" is nobody we know: draw an unnamed figure
          var foe = /\b(?:[Tt]he|[Aa]|first|second|third|other|another|One)\s+(?:\p{Ll}+\s+)?(?:man|woman|guard|guards|soldier|raider|bandit|attacker|assassin|thug|figure|stranger|men|creature|beast)\b/u.exec(x);
          if (foe && A1 != null && !before.length && pr && foe.index < pr.index) { if (B1 == null) B1 = A1; A1 = null; }
          else if (foe && B1 == null) B1 = null;
          else if (B1 == null && /\b(?:him|her|his|their)\b/.test(x)) act.some(function (q) { if (q !== A1) { B1 = q; return true; } });
          ids.forEach(function (q) { act.unshift(q[1]); }); act = act.slice(0, 6);
          var w2 = null; NS_WEAPON.some(function (q) { if (q[1].test(x)) { w2 = q[0]; return true; } });
          if (w2) wLast = w2;
          if (k === 'fight') k = w2 || wLast ? (/gun|rifle/.test(w2 || wLast) ? 'grapple' : 'clash') : 'punch';
          if (k === 'shoot' && !/gun|rifle/.test(w2 || '')) w2 = /rifle/.test(wLast || '') ? 'rifle' : 'gun';
          if (/slash|clash|thrust/.test(k) && !w2) w2 = wLast && !/gun|rifle|bow/.test(wLast) ? wLast : (k === 'thrust' ? 'knife' : 'sword');
          if (k === 'arrow') w2 = 'bow';
          var g = { k: k, a: A1, b: B1, w: w2 || wLast, e: env.set, r: env.wx, n: env.night ? 1 : 0, pl: place, s: nsHash_(x) % 100000 };
          if (a.kinds[1] && a.kinds[1][1] !== k) g.k2 = a.kinds[1][1];
          if (/\b(?:eyes? (?:met|narrowed|locked|blazed|widened)|stared (?:him|her) down|gaze)\b/i.test(x) && a.hard < 1) g.k = 'eyes';
          if (/\b(?:three|four|five|six|seven|dozen|crowd|men|soldiers|guards|raiders|bandits|they)\b/i.test(x)) g.m = 1;
          out.push({ t: 'a', x: x.trim(), sc: sc, g: g }); panels++;
        });
      }
    }
    ch.blocks = out;
    ch.chars = out.reduce(function (n, b) { return n + (b.x ? b.x.length : b.s ? b.s.reduce(function (q, s) { return q + s[1].length; }, 0) : 0); }, 0);
  });

  // Keep people who matter; renumber.
  var used = {}, remap = {}, chars = [];
  chapters.forEach(function (c) { c.blocks.forEach(function (b) { if (b.t === 'd' && b.c != null) used[b.c] = 1; if (b.g) { if (b.g.a != null) used[b.g.a] = 1; if (b.g.b != null) used[b.g.b] = 1; } }); });
  cast.forEach(function (c) { if (c.lines || used[c.i] || (c.mentions >= 8 && c.he + c.she > 3 && !c.role && !c.narrator)) chars.push(c); });
  chars.sort(function (a, b) { return b.lines - a.lines || b.mentions - a.mentions; });
  chars.forEach(function (c, i) { remap[c.i] = i; });
  chapters.forEach(function (c) { c.blocks.forEach(function (b) { if (b.t === 'd') { b.c = b.c == null ? null : remap[b.c]; b.k = Math.round(b.k * 100) / 100; } if (b.g) { b.g.a = b.g.a == null ? null : remap[b.g.a]; b.g.b = b.g.b == null ? null : remap[b.g.b]; } }); });
  var words = 0; flat.forEach(function (p) { words += p.x.split(/\s+/).length; });
  var result = {
    v: 1,
    meta: { title: st.meta.title.slice(0, 200), author: (st.meta.author || '').slice(0, 120), words: words, firstPerson: firstPerson },
    credits: st.credits,
    chapters: chapters,
    characters: chars.map(function (c, i) {
      return { id: i, name: c.name, aliases: c.aliases.filter(function (a) { return a !== c.name; }), gender: c.gender, lines: c.lines, mentions: c.mentions, traits: nsTraits_(c, c.sents), desc: nsBestDesc_(c.sents), look: nsLook_(c.sents), seed: nsHash_(c.name) % 100000 };
    }),
    stats: { dialogue: dcount, tagged: tagged, unknown: unk, scenes: sc, panels: panels }
  };
  nsApplyAliases_(result, {});
  return result;
}
/* ---------- more chapters for a book that is already in the library ---------- */

function nsChapNo_(t) { var m = /^(?:chapter|chap\.?|episode)\s+(\d{1,4})\b[\s.:—–\-]*(.*)$/i.exec(t); return m ? { n: +m[1], sub: nsKey_(m[2]) } : null; }
function nsChapText_(c) { return c.blocks.map(function (b) { return b.x || (b.s ? b.s.map(function (s) { return s[1]; }).join(' ') : ''); }).join(' ').replace(/[^\p{L}\d]+/gu, ''); }
/**
 * Puts the chapters of `more` into `old` without disturbing what the reader already has.
 * clash: what to do with a chapter that is in both but reads differently: 'new', 'old' or 'both'.
 * Returns { novel, map, added, replaced, same, clash }. map[old chapter] is its new place, or -1 once replaced:
 * reading positions, corrections and pictures are stored by chapter number and follow it.
 */
function nsAddChapters_(old, more, clash) {
  var chars = old.characters.map(function (c) { return Object.assign({}, c, { aliases: c.aliases.slice() }); }), byName = Object.create(null), id = {};
  function names(c) { return [c.name].concat(c.aliases); }
  function learn(c) { names(c).forEach(function (n) { if (byName[n] == null) byName[n] = c.id; }); }
  chars.forEach(learn);
  more.characters.forEach(function (c) {
    var hit = names(c).sort(function (a, b) { return b.length - a.length; }).map(function (n) { return byName[n]; }).filter(function (i) { return i != null && (chars[i].gender === c.gender || chars[i].gender === 'n' || c.gender === 'n'); })[0];
    if (hit == null) { hit = chars.length; chars.push(Object.assign({}, c, { id: hit, aliases: c.aliases.slice() })); }
    else {
      var o = chars[hit]; o.mentions += c.mentions; if (o.gender === 'n') o.gender = c.gender;
      names(c).forEach(function (n) { if (n !== o.name && o.aliases.indexOf(n) < 0) o.aliases.push(n); });
      if (!o.look && c.look) { o.look = c.look; o.desc = c.desc; o.traits = c.traits; }
    }
    id[c.id] = hit; learn(chars[hit]);
  });
  function at(i) { return i == null ? null : id[i]; }
  var scenes = 0; old.chapters.forEach(function (c) { c.blocks.forEach(function (b) { if (b.sc > scenes) scenes = b.sc; }); });
  function bring(c) { return { i: 0, title: c.title, part: c.part, chars: c.chars, blocks: c.blocks.map(function (b) { b = Object.assign({}, b); if (b.t === 'd') b.c = at(b.c); if (b.g) b.g = Object.assign({}, b.g, { a: at(b.g.a), b: at(b.g.b) }); if (b.sc) b.sc += scenes; return b; }) }; }

  // The same chapter: same number, and the same name unless one of them has none.
  var list = old.chapters.map(function (c, i) { return { c: c, was: i, no: nsChapNo_(c.title), key: nsKey_(c.title) }; }), overlap = false;
  var fresh = [], res = { added: 0, replaced: 0, same: 0, clash: [] };
  more.chapters.forEach(function (c) {
    var no = nsChapNo_(c.title), key = nsKey_(c.title), text = nsChapText_(c);
    var hits = list.filter(function (e) { return e.was != null && (no && e.no ? no.n === e.no.n && (!no.sub || !e.no.sub || no.sub === e.no.sub) && (!c.part || !e.c.part || c.part === e.c.part) : !no && !e.no && key === e.key && (!c.part || !e.c.part || c.part === e.c.part)); });
    if (no && list.some(function (e) { return e.was != null && e.no && e.no.n === no.n; })) overlap = true;
    if (hits.some(function (e) { return nsChapText_(e.c) === text; })) { res.same++; return; }
    if (hits.length) {
      res.clash.push(c.title);
      if (clash === 'old') return;
      if (clash === 'new') { hits.forEach(function (e, n) { if (n) e.drop = true; }); hits[0].c = bring(c); hits[0].was = null; hits[0].swap = true; res.replaced++; return; }
    }
    fresh.push({ c: bring(c), was: null, no: no, key: key }); res.added++;
  });
  // Numbers the book does not have yet go in order. When they start again (a new volume), everything goes last.
  if (overlap && clash !== 'new' && clash !== 'old') list = list.concat(fresh);
  else {
    var after = -1;
    fresh.forEach(function (e) {
      if (e.no) { after = -1; list.forEach(function (o, i) { if (o.no && o.no.n <= e.no.n) after = i; }); if (after < 0) { after = list.findIndex(function (o) { return o.no; }) - 1; if (after < -1) after = list.length - 1; } }
      else if (after < 0) after = list.length - 1;
      list.splice(++after, 0, e);
    });
  }
  list = list.filter(function (e) { return !e.drop; });
  var map = old.chapters.map(function () { return -1; }); list.forEach(function (e, i) { if (e.was != null) map[e.was] = i; });
  var st = { dialogue: 0, tagged: 0, unknown: 0, scenes: 0, panels: 0 }, words = 0; chars.forEach(function (c) { c.lines = 0; });
  var chapters = list.map(function (e, i) {
    var seen = {};
    e.c.blocks.forEach(function (b) {
      words += (b.x || (b.s || []).map(function (s) { return s[1]; }).join(' ')).split(/\s+/).filter(Boolean).length;
      if (b.t === 'd') { st.dialogue++; if (b.c == null) st.unknown++; else { chars[b.c].lines++; if (b.k > 0.65) st.tagged++; } }
      if (b.t === 'a') st.panels++; if (b.sc && !seen[b.sc]) { seen[b.sc] = 1; st.scenes++; }
    });
    return Object.assign({}, e.c, { i: i });
  });
  var credits = {}; Object.keys(old.credits).forEach(function (k) { credits[k] = old.credits[k].concat((more.credits[k] || []).filter(function (x) { return old.credits[k].indexOf(x) < 0; })); });
  res.novel = Object.assign({}, old, { meta: Object.assign({}, old.meta, { words: words }), credits: credits, chapters: chapters, characters: chars, stats: st });
  res.map = map; return res;
}
/** True when a sentence says what somebody looks like, not what happens to them. */
function nsDescribes_(s) {
  if (nsAction_(s).hard || /\b(?:gone|lost|vanished|missing|closed|opened|shut|rang|turned|shook (?:his|her) head|eyes? (?:met|fell|followed|went|moved|filled))\b/i.test(s)) return false;
  return /\b(?:hair(?:ed)?|beard(?:ed)?|moustache|mustache|spectacles|glasses|bald|freckle\w*|braid\w*|scar(?:red)?|wrinkled|gaunt|lean|burly|slender|stout|curls)\b|\b(?:tall|short|thin|broad|old|young|large|small|pale|dark|handsome|beautiful|ugly|plump|bony|slim|big|heavy)\b[^.]{0,40}\b(?:man|woman|girl|boy|face|eyes|shoulders|figure|features|build|hands|jaw|nose|chin)\b|\b(?:face|eyes|nose|jaw|features|shoulders|skin|complexion)\s+(?:was|were|had|is|are)\b|\b(?:wore|wearing|dressed in|clad in)\b/i.test(s);
}
/** The sentences that say what someone looks like, for the image model. */
function nsLook_(s) {
  var seen = {}, out = '';
  s.forEach(function (x) { x = x.replace(/_/g, ''); if (!seen[x] && x.length < 420 && out.length + x.length < 800) { seen[x] = 1; out += (out ? ' ' : '') + x; } });
  return out;
}
function nsBestDesc_(s) {
  var best = '', bs = 0;
  s.forEach(function (x) { if (x.length > 220) return; var n = (x.match(new RegExp(NS_LOOK.source, 'gi')) || []).length; if (n > bs) { bs = n; best = x; } });
  return best;
}
/** The latest sentences before a fight that describe where it happens. */
function nsPlace_(blocks, set) {
  var re = NS_SET.filter(function (s) { return s[0] === set; })[0][1], best = [];
  for (var i = blocks.length - 1, n = 0; i >= 0 && n < 40; i--, n++) {
    if (blocks[i].t !== 'p' && blocks[i].t !== 'a') continue;
    nsSentences_(blocks[i].x).forEach(function (s) { var k = {}; (s.match(re) || []).forEach(function (w) { k[w.toLowerCase()] = 1; }); k = Object.keys(k).length; if (k && s.length < 230 && !nsDescribes_(s) && !nsAction_(s).kinds.length) best.push([k - n * .05, i, s.trim().replace(/_/g, '')]); });
  }
  var out = best.sort(function (a, b) { return b[0] - a[0]; }).slice(0, 2).sort(function (a, b) { return b[1] - a[1]; }).map(function (x) { return x[2]; });
  return out.reverse().join(' ');
}
function nsEnv_(t) {
  var best = 'field', bs = 0;
  NS_SET.forEach(function (s) { var n = (t.match(s[1]) || []).length; if (n > bs) { bs = n; best = s[0]; } });
  return { set: best, wx: /\b(?:rain|raining|downpour|storm)\b/i.test(t) ? 'rain' : /\b(?:snow|snowing|blizzard)\b/i.test(t) ? 'snow' : /\b(?:fog|mist|smoke)\b/i.test(t) ? 'fog' : '', night: /\b(?:night|moon|moonlight|midnight|dark|darkness|lantern|torch(?:es)?|stars)\b/i.test(t) };
}

if (typeof module !== 'undefined') module.exports = { parseNovel_, nsAddChapters_, nsApplyAliases_, nsTraits_, nsHtmlToText_, nsDocxToText_, nsDecode_, nsHeading_ };
