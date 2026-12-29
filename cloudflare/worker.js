/*
 * NovelScape image and proofreading relay for Cloudflare Workers.
 * Needs a Workers AI binding named AI, and a secret named PASSWORD.
 */
const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const PROOFREAD_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Password', 'Access-Control-Max-Age': '86400' };
const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'POST') return new Response('NovelScape picture relay is running.', { headers: CORS });
    if (!env.PASSWORD) return reply(500, { code: 'setup', error: 'The PASSWORD secret is missing in the Worker settings.' });
    if (!env.AI) return reply(500, { code: 'setup', error: 'The Workers AI binding named AI is missing in the Worker settings.' });
    if (request.headers.get('X-Password') !== env.PASSWORD) return reply(401, { code: 'password', error: 'Wrong password.' });
    try {
      const body = await request.json();
      const { prompt, wide, seed, refs = [], check, proofread, items } = body;
      if (check) return reply(200, { ok: true });
      if (proofread) {
        if (!Array.isArray(items) || !items.length || items.length > 160 || items.some(x => !x || typeof x.id !== 'string' || x.id.length > 60 || typeof x.kind !== 'string' || x.kind.length > 32 || typeof x.text !== 'string') || items.reduce((n, x) => n + x.text.length, 0) > 30000) {
          return reply(400, { error: 'The proofreading batch is invalid or too large.' });
        }
        const messages = [
          { role: 'system', content: 'You are NovelScape\'s literary proofreader. Spelling and ordinary grammar have already been checked by another tool, so leave them alone. Look only for wrong or confusing pronouns (he, she, it, they and their other forms, judged from the context of the surrounding items) and for sentences whose meaning is unclear or broken. Work in the original language of each text. Preserve the author\'s meaning, story facts, names, voice, register, regional spelling, formatting, and intentional punctuation. Do not modernize deliberate archaic language or dialogue, and do not rewrite for taste or smoothness. Keep underscore emphasis markers. Return only a JSON object with one array, "review". Each entry has exactly: id (the supplied id), text (the full corrected text for that item), reason (a brief explanation). Include only changed items; return an empty array when nothing is wrong. Never invent, omit, or reorder story content.' },
          { role: 'user', content: JSON.stringify(items) }
        ];
        const out = await env.AI.run(PROOFREAD_MODEL, { messages, max_tokens: 12000, temperature: 0.15, response_format: { type: 'json_object' } });
        return reply(200, out);
      }
      if (typeof prompt !== 'string' || !prompt || prompt.length > 6000) return reply(400, { error: 'The description is missing or too long.' });
      const form = new FormData();
      form.append('prompt', prompt);
      form.append('width', wide ? '1408' : '1024');
      form.append('height', wide ? '704' : '1024');
      if (Number.isInteger(seed)) form.append('seed', String(seed));
      refs.slice(0, 4).forEach((r, i) => form.append('input_image_' + i, new Blob([Uint8Array.from(atob(r), c => c.charCodeAt(0))], { type: 'image/jpeg' }), 'ref' + i + '.jpg'));
      const packed = new Response(form);
      const out = await env.AI.run(MODEL, { multipart: { body: packed.body, contentType: packed.headers.get('content-type') } });
      return reply(200, { image: out.image });
    } catch (e) {
      const m = String((e && e.message) || e);
      if (/neurons|daily free|4006/i.test(m)) return reply(429, { code: 'daily', error: 'The free allowance for today is used up.' });
      return reply(/capacity|429|3040/i.test(m) ? 503 : 502, { error: m.slice(0, 200) });
    }
  }
};
