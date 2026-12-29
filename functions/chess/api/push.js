// Turn notifications on or off for one device.
import { json, player } from '../lib/core.js';
import { identity, notify, realPushAddress } from '../lib/push.js';

export async function onRequest({ request, env }) {
  try {
    const p = env.CHESS && await player(request, env);
    if (!p) return json({ error: 'No seat for this link.' }, 401);
    if (request.method === 'GET') return json({ key: (await identity(env))?.public || null });
    const d = await request.json().catch(() => null), at = d?.endpoint;
    if (!realPushAddress(at)) return json({ error: 'Not a push address.' }, 400);
    if (request.method === 'DELETE') { await env.CHESS.prepare('DELETE FROM push WHERE endpoint = ? AND name = ?').bind(at, p.name).run(); return json({ ok: true }); }
    if (request.method !== 'POST') return json({ error: 'Not allowed.' }, 405);
    if (!/^[\w-]{80,100}$/.test(d.keys?.p256dh) || !/^[\w-]{20,30}$/.test(d.keys?.auth)) return json({ error: 'Not a push address.' }, 400);
    await env.CHESS.prepare('INSERT OR REPLACE INTO push (endpoint, name, p256dh, auth, created) VALUES (?, ?, ?, ?, ?)').bind(at, p.name, d.keys.p256dh, d.keys.auth, Date.now()).run();
    await env.CHESS.prepare('DELETE FROM push WHERE name = ? AND endpoint NOT IN (SELECT endpoint FROM push WHERE name = ? ORDER BY created DESC LIMIT 7)').bind(p.name, p.name).run();
    const [status = 0] = d.hello ? await notify(env, p.name, { title: 'House Glover Chess', body: "You're set. This is how you'll know it's your move." }, at) : [201];
    return json({ ok: status >= 200 && status < 300, status });
  } catch (e) { console.error(e?.stack || e); return json({ error: 'Something went wrong.' }, 500); }
}
