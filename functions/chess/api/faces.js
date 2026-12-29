// The key that opens the two locked portraits, for people with a seat only.
import { json, player } from '../lib/core.js';
export async function onRequestGet({ request, env }) {
  const p = env.CHESS && await player(request, env);
  if (!p) return json({ error: 'No seat for this link.' }, 401);
  const r = await env.CHESS.prepare("SELECT v FROM settings WHERE k = 'faces'").first();
  return json({ key: r?.v || null });
}
