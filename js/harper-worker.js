'use strict';
/* NovelScape: harper-worker.js
 * Runs the Harper grammar and spelling checker (vendor/harper) off the main thread. Nothing leaves the device.
 * First: { module }, the compiled engine, so that several workers share one download.
 * In:  { n, dialect, items: [{ id, text }] }
 * Out: { n, lints: [{ id, at, old, to: [..], rule, kind, why }] } or { n, error, load }. After an error the engine must be started again.
 */
importScripts('../vendor/harper/harper_wasm.js');
let ready, linter = null, spoken = null;

/** _text_ marks emphasis in the stored prose. Harper sees the text without the marks; map[i] is the original place of character i. */
function unmark(text) {
  const map = []; let out = '', last = 0;
  const put = (from, to) => { for (let i = from; i < to; i++) { map.push(i); out += text[i]; } };
  for (const m of text.matchAll(/(?<![\p{L}\d])_([^_]+)_(?![\p{L}\d])/gu)) { put(last, m.index); put(m.index + 1, m.index + m[0].length - 1); last = m.index + m[0].length; }
  put(last, text.length); map.push(text.length); return { out, map };
}
/** All items go to Harper as one document of separate paragraphs: every call has a fixed cost that is far larger than that of one paragraph. */
function check(items) {
  const parts = [], found = []; let doc = '';
  for (const item of items) { const { out, map } = unmark(item.text); parts.push({ item, out, map, from: doc.length }); doc += out + '\n\n'; }
  const part = i => { let a = 0, b = parts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (parts[m].from <= i) a = m; else b = m - 1; } return parts[a]; };
  for (const g of linter.organized_lints(doc, wasm_bindgen.Language.Plain, false, undefined, true, false)) {
    const rule = g.group, lints = g.lints; g.free();
    for (const l of lints) {
      const span = l.span(), p = part(span.start), a = span.start - p.from, b = span.end - p.from; span.free();
      if (b > a && b <= p.out.length) {
        const at = p.map[a], old = p.item.text.slice(at, p.map[b - 1] + 1);
        if (old === p.out.slice(a, b)) { // not when an emphasis mark falls inside it
          const to = l.suggestions().map(s => { const k = s.kind(), t = s.get_replacement_text(); s.free(); return k === 0 ? t : k === 1 ? '' : old + t; });
          found.push({ id: p.item.id, at, old, to, rule, kind: l.lint_kind(), why: l.message() });
        }
      }
      l.free();
    }
  }
  return found;
}
self.onmessage = async e => {
  if (e.data.module) { ready = wasm_bindgen({ module_or_path: e.data.module }); ready.catch(() => {}); return; } // a failure is reported with the first request
  const { n, dialect, items } = e.data;
  try { await ready; } catch (err) { return postMessage({ n, load: true, error: String((err && err.message) || err) }); }
  try {
    if (!linter || spoken !== dialect) { if (linter) linter.free(); linter = wasm_bindgen.Linter.new(wasm_bindgen.Dialect[dialect]); spoken = dialect; }
    postMessage({ n, lints: check(items) });
  } catch (err) { postMessage({ n, error: String((err && err.message) || err) }); }
};
