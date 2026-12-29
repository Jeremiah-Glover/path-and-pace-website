// The page says when it's put away, so the next move sends a notification instead of assuming it was seen.
import { json, player } from '../lib/core.js';
export async function onRequestPost({ request, env }) {
  const p = env.CHESS && await player(request, env);
  if (!p) return json({ error: 'No seat for this link.' }, 401);
  await env.CHESS.prepare('UPDATE players SET seen = 0 WHERE name = ?').bind(p.name).run();
  return json({ ok: true });
}
