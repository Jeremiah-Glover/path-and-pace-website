// House Glover Chess: the one shared game. Each player has a private key in their own link;
// only its SHA-256 is stored, in the CHESS database (tables: players, game).
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const SAN = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/;
const count = (n) => Number.isInteger(n) && n >= 0 && n < 100000;

async function player(request, env) {
  const key = request.headers.get('x-chess-key') || '';
  if (!/^[\w-]{16,64}$/.test(key)) return null;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  return (await env.CHESS.prepare('SELECT name FROM players WHERE key_hash = ?').bind(h).first())?.name || null;
}
async function current(env) {
  const r = await env.CHESS.prepare('SELECT rev, white, moves, jg, jo FROM game WHERE id = 1').first();
  return r && { rev: r.rev, white: r.white, moves: JSON.parse(r.moves), JG: r.jg, Jo: r.jo };
}

export async function onRequest({ request, env }) {
  try {
    if (!env.CHESS) return json({ error: 'The chess table is not set up yet.' }, 503);
    const me = await player(request, env);
    if (!me) return json({ error: 'No seat for this link.' }, 401);
    if (request.method === 'GET') {
      const game = await current(env), rev = new URL(request.url).searchParams.get('rev');
      return json(rev !== null && game && +rev === game.rev ? { me } : { me, game });
    }
    if (request.method === 'PUT') {
      const d = await request.json().catch(() => null);
      if (!d || !count(d.rev) || d.rev < 1 || !['JG', 'Jo'].includes(d.white) || !count(d.JG) || !count(d.Jo) || !Array.isArray(d.moves) || d.moves.length > 1200 || !d.moves.every((m) => typeof m === 'string' && SAN.test(m))) return json({ error: 'That is not a chess game.' }, 400);
      // only lands if nobody moved in between
      const r = await env.CHESS.prepare('UPDATE game SET rev = ?, white = ?, moves = ?, jg = ?, jo = ?, updated = ? WHERE id = 1 AND rev = ?').bind(d.rev, d.white, JSON.stringify(d.moves), d.JG, d.Jo, Date.now(), d.rev - 1).run();
      return r.meta.changes ? json({ me }) : json({ me, game: await current(env) }, 409);
    }
    return json({ error: 'Not allowed.' }, 405);
  } catch (e) { console.error(e?.stack || e); return json({ error: 'Something went wrong.' }, 500); }
}
