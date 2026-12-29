// Shared helpers for House Glover Chess. No route handlers live here.
export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

// Each player has a private key in their own link; only its SHA-256 is stored.
export async function player(request, env) {
  const key = request.headers.get('x-chess-key') || '';
  if (!/^[\w-]{16,64}$/.test(key)) return null;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return env.CHESS.prepare('SELECT name, seen FROM players WHERE key_hash = ?').bind(h).first();
}
