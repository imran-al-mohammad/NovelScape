/*
 * NovelScape picture relay for Cloudflare Workers (free plan).
 * Needs a Workers AI binding named AI, and a secret named PASSWORD.
 */
const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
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
      const { prompt, wide, seed, refs = [], check } = await request.json();
      if (check) return reply(200, { ok: true });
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
