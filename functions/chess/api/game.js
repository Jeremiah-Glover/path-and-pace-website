// House Glover Chess: the one shared game. Each player has a private key in their own link;
// only its SHA-256 is stored, in the CHESS database (tables: players, game).
import { json, player } from '../lib/core.js';
import { notify } from '../lib/push.js';

const SAN = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/;
const count = (n) => Number.isInteger(n) && n >= 0 && n < 100000;

const PIECE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };
// what the other phone shows on its lock screen
function news(me, before, d) {
  const san = d.moves[d.moves.length - 1];
  if (!d.moves.length && before.moves.length) return d.white === me ? `${me} set up a new game and moves first.` : `${me} set up a new game. You move first.`;
  if (d.moves.length !== before.moves.length + 1) return null;
  if (san.endsWith('#')) return `Checkmate. ${me} wins.`;
  const to = (san.match(/[a-h][1-8](?=[^a-h1-8]*$)/) || [])[0], what = san.startsWith('O') ? 'castled' : `${san.includes('x') ? 'captured on' : `moved a ${PIECE[san[0]] || 'pawn'} to`} ${to}`;
  return `${me} ${what}. ${san.endsWith('+') ? "You're in check." : 'Your move.'}`;
}
async function current(env) {
  const r = await env.CHESS.prepare('SELECT rev, white, moves, jg, jo FROM game WHERE id = 1').first();
  return r && { rev: r.rev, white: r.white, moves: JSON.parse(r.moves), JG: r.jg, Jo: r.jo };
}

export async function onRequest(context) {
  const { request, env } = context, waitUntil = (p) => context.waitUntil(p);
  try {
    if (!env.CHESS) return json({ error: 'The chess table is not set up yet.' }, 503);
    const p = await player(request, env), me = p?.name;
    if (!me) return json({ error: 'No seat for this link.' }, 401);
    if (request.method === 'GET') {
      if (request.headers.get('x-chess-looking') && Date.now() - (p.seen || 0) > 5000) waitUntil(env.CHESS.prepare('UPDATE players SET seen = ? WHERE name = ?').bind(Date.now(), me).run());
      const game = await current(env), rev = new URL(request.url).searchParams.get('rev');
      return json(rev !== null && game && +rev === game.rev ? { me } : { me, game });
    }
    if (request.method === 'PUT') {
      const d = await request.json().catch(() => null);
      if (!d || !count(d.rev) || d.rev < 1 || !['JG', 'Jo'].includes(d.white) || !count(d.JG) || !count(d.Jo) || !Array.isArray(d.moves) || d.moves.length > 1200 || !d.moves.every((m) => typeof m === 'string' && SAN.test(m))) return json({ error: 'That is not a chess game.' }, 400);
      const before = await current(env);
      // only lands if nobody moved in between
      const r = await env.CHESS.prepare('UPDATE game SET rev = ?, white = ?, moves = ?, jg = ?, jo = ?, updated = ? WHERE id = 1 AND rev = ?').bind(d.rev, d.white, JSON.stringify(d.moves), d.JG, d.Jo, Date.now(), d.rev - 1).run();
      if (r.meta.changes) waitUntil((async () => {
        const text = news(me, before, d), rival = me === 'JG' ? 'Jo' : 'JG'; if (!text) return;
        const them = await env.CHESS.prepare('SELECT seen FROM players WHERE name = ?').bind(rival).first();
        if (Date.now() - (them?.seen || 0) > 8000) await notify(env, rival, { title: 'House Glover Chess', body: text });   // no buzz while they're at the board
      })().catch((e) => console.error(e?.stack || e)));
      return r.meta.changes ? json({ me }) : json({ me, game: await current(env) }, 409);
    }
    return json({ error: 'Not allowed.' }, 405);
  } catch (e) { console.error(e?.stack || e); return json({ error: 'Something went wrong.' }, 500); }
}
