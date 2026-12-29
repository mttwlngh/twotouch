// Spiele lesen (öffentlich) und schreiben (nur mit EINTRAGE_CODE). Speicher: Upstash Redis.
import { createHash, timingSafeEqual } from 'node:crypto';
const P = ['Matthieu', 'Moreno', 'Santiago'], KEY = 'twotouch:games';
const START = {
  'start-moreno': { a: 'Matthieu', b: 'Moreno', ga: 3, gb: 0, day: '', at: 1 },
  'start-santiago': { a: 'Matthieu', b: 'Santiago', ga: 3, gb: 0, day: '', at: 2 },
};
const out = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (status, error) => out({ error }, status);

async function redis(...cmd) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Speicher ist nicht verbunden');
  const r = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error('Speicherfehler');
  return j.result;
}
const hash = s => createHash('sha256').update(String(s)).digest();

// Gibt null zurück, wenn der Code stimmt, sonst die Fehlerantwort. Bremst Raten: 10 Fehlversuche je 10 Minuten.
async function denied(req) {
  const code = process.env.EINTRAGE_CODE;
  if (!code) return fail(503, 'Auf Vercel ist noch kein EINTRAGE_CODE gesetzt.');
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const k = 'twotouch:fail:' + hash(ip).toString('hex').slice(0, 16);
  if (Number(await redis('GET', k)) >= 10) return fail(429, 'Zu viele falsche Versuche. Bitte 10 Minuten warten.');
  if (timingSafeEqual(hash(decodeURIComponent(req.headers.get('x-code') || '')), hash(code))) return null;
  await redis('INCR', k); await redis('EXPIRE', k, 600);
  return fail(401, 'Der Code stimmt nicht.');
}
const wrap = fn => async req => {
  try { return await fn(req); }
  catch (e) { console.error(e); return fail(500, 'Der Speicher ist gerade nicht erreichbar.'); }
};
export const GET = wrap(async () => {
  if (await redis('SET', 'twotouch:seeded', '1', 'NX'))
    await redis('HSET', KEY, ...Object.entries(START).flatMap(([id, g]) => [id, JSON.stringify(g)]));
  const flat = await redis('HGETALL', KEY) || [], games = [];
  for (let i = 0; i < flat.length; i += 2) games.push({ id: flat[i], ...JSON.parse(flat[i + 1]) });
  return out(games);
});
export const PUT = wrap(async req => {
  const no = await denied(req); if (no) return no;
  const { id, a, b, ga, gb, day, at, art = '' } = await req.json().catch(() => ({})) || {};
  // art '' = Spiel bis 3 (zählt für die Tabelle), 'punkte' = Punktespiel wie 11:9 (eigene Wertung)
  const [lo, hi] = [ga, gb].sort((x, y) => x - y);
  const passt = art === 'punkte' ? [lo, hi].every(n => Number.isInteger(n) && n >= 0 && n < 100) && lo !== hi
    : art === '' && [0, 1, 2].includes(lo) && hi === 3;
  if (!/^[\w-]{1,40}$/.test(id || '') || !P.includes(a) || !P.includes(b) || a === b || !passt
    || !(day === '' || /^\d{4}-\d\d-\d\d$/.test(day)) || !Number.isFinite(at)) return fail(400, 'Ungültiges Ergebnis.');
  await redis('HSET', KEY, id, JSON.stringify({ a, b, ga, gb, day, at, ...(art && { art }) }));
  return out({ ok: true });
});
export const DELETE = wrap(async req => {
  const no = await denied(req); if (no) return no;
  const { id } = await req.json().catch(() => ({})) || {};
  if (!/^[\w-]{1,40}$/.test(id || '')) return fail(400, 'Ungültiges Spiel.');
  await redis('HDEL', KEY, id);
  return out({ ok: true });
});
