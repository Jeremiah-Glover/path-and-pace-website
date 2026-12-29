// The House: the computer opponent. Works as a worker (own thread) or as a plain script.
(function (root) {
const VAL = [0, 100, 320, 332, 500, 920, 20000];        // pawn knight bishop rook queen king
const T = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
const HOP = { 2: [-33, -31, -18, -14, 14, 18, 31, 33], 3: [-17, -15, 15, 17], 4: [-16, -1, 1, 16], 5: [-17, -16, -15, -1, 1, 15, 16, 17], 6: [-17, -16, -15, -1, 1, 15, 16, 17] };
const B = new Int8Array(128), PST = [];
for (let t = 0; t < 7; t++) { PST[t] = [new Int16Array(128), new Int16Array(128)];
  for (let s = 0; s < 128; s++) if (!(s & 0x88)) {
    const c = s & 7, up = 7 - (s >> 4), d = Math.abs(c - 3.5) + Math.abs(up - 3.5), mid = 3.5 - Math.abs(c - 3.5);
    PST[t][0][s] = PST[t][1][(7 - (s >> 4)) * 16 + c] = [0, up * up * 1.7 + (c > 1 && c < 6 ? up * 4 : 0) - (up === 1 && (c === 3 || c === 4) ? 18 : 0), 34 - d * 11, 18 - d * 5 - (up === 0 ? 11 : 0), (up === 6 ? 17 : 0) + mid * 2, 7 - d * 2, up === 0 ? 23 - mid * 11 : -up * 19 - mid * 5][t];
  } }
let kings = [0, 0], nodes = 0, stop = 0, killers = [], out = false;
const sq = (n) => (8 - +n[1]) * 16 + n.charCodeAt(0) - 97;
function hit(s, by) {                                    // is s attacked by colour by (0 white, 1 black)
  const g = by ? -1 : 1, f = by ? -16 : 16;
  if (!((s + f - 1) & 0x88) && B[s + f - 1] === g) return true;
  if (!((s + f + 1) & 0x88) && B[s + f + 1] === g) return true;
  for (const h of HOP[2]) if (!((s + h) & 0x88) && B[s + h] === 2 * g) return true;
  for (const h of HOP[6]) { let x = s + h, n = 1; const line = h === 1 || h === -1 || h === 16 || h === -16;
    while (!(x & 0x88)) { const p = B[x] * g; if (B[x]) { if (p === 5 || p === (line ? 4 : 3) || (p === 6 && n === 1)) return true; break; } x += h; n++; } }
  return false;
}
function gen(c, caps) {
  const g = c ? -1 : 1, L = [];
  for (let s = 0; s < 120; s++) { if (s & 0x88) { s += 7; continue; } const p = B[s] * g; if (p <= 0) continue;
    if (p === 1) { const f = c ? 16 : -16, last = c ? 7 : 0, home = c ? 1 : 6;
      for (const d of [f - 1, f + 1]) { const x = s + d; if (!(x & 0x88) && B[x] * g < 0) L.push([s, x, x >> 4 === last ? 5 : 0]); }
      if (!B[s + f]) { const q = (s + f) >> 4 === last; if (!caps || q) L.push([s, s + f, q ? 5 : 0]); if (!caps && s >> 4 === home && !B[s + 2 * f]) L.push([s, s + 2 * f, 0]); }
      continue; }
    for (const h of HOP[p]) { let x = s + h; while (!(x & 0x88)) { if (B[x]) { if (B[x] * g < 0) L.push([s, x, 0]); break; } if (!caps) L.push([s, x, 0]); if (p === 2 || p === 6) break; x += h; } }
  }
  return L;
}
function make(m, c) { const p = B[m[0]], t = B[m[1]]; B[m[1]] = m[2] ? (c ? -m[2] : m[2]) : p; B[m[0]] = 0; if (p === 6 || p === -6) kings[c] = m[1]; return [p, t]; }
function undo(m, c, u) { B[m[0]] = u[0]; B[m[1]] = u[1]; if (u[0] === 6 || u[0] === -6) kings[c] = m[0]; }
function evalu(c) {
  let s = 0, heavy = 0, bw = 0, bb = 0; const pf = [new Int8Array(10), new Int8Array(10)];
  for (let i = 0; i < 120; i++) { if (i & 0x88) { i += 7; continue; } const p = B[i]; if (!p) continue; const a = p > 0 ? p : -p, w = p > 0 ? 0 : 1;
    if (a > 1 && a < 6) heavy += VAL[a]; if (a === 1) pf[w][(i & 7) + 1]++; if (a === 3) w ? bb++ : bw++;
    if (a !== 6) s += w ? -(VAL[a] + PST[a][1][i]) : VAL[a] + PST[a][0][i]; }
  const end = heavy < 2700;
  for (const w of [0, 1]) { const k = kings[w], mid = 7 - Math.abs((k & 7) - 3.5) - Math.abs((k >> 4) - 3.5), v = end ? mid * 9 : PST[6][w][k]; s += w ? -v : v;
    let q = 0; for (let f = 1; f < 9; f++) if (pf[w][f]) { if (pf[w][f] > 1) q -= 13; if (!pf[w][f - 1] && !pf[w][f + 1]) q -= 11; if (!pf[1 - w][f] && !pf[1 - w][f - 1] && !pf[1 - w][f + 1]) q += end ? 29 : 13; } s += w ? -q : q; }
  s += (bw > 1 ? 29 : 0) - (bb > 1 ? 29 : 0);
  if (end && Math.abs(s) > 300) { const d = Math.abs((kings[0] & 7) - (kings[1] & 7)) + Math.abs((kings[0] >> 4) - (kings[1] >> 4)), l = s > 0 ? kings[1] : kings[0]; s += (s > 0 ? 1 : -1) * ((14 - d) * 3 + (Math.abs((l & 7) - 3.5) + Math.abs((l >> 4) - 3.5)) * 9); }
  return (c ? -s : s) + 7;
}
const rank = (m, k) => (B[m[1]] ? 1e5 + VAL[Math.abs(B[m[1]])] * 10 - Math.abs(B[m[0]]) : 0) + (m[2] ? 9e4 : 0) + (k && k[0] === m[0] && k[1] === m[1] ? 5e4 : 0) + PST[Math.abs(B[m[0]])][B[m[0]] > 0 ? 0 : 1][m[1]] - PST[Math.abs(B[m[0]])][B[m[0]] > 0 ? 0 : 1][m[0]];
function order(L, k) { for (const m of L) m[3] = rank(m, k); return L.sort((a, b) => b[3] - a[3]); }
function quiet(c, a, b, n) {
  if ((++nodes & 1023) === 0 && Date.now() > stop) out = true; if (out) return 0;
  const e = evalu(c); if (e >= b) return e; if (e > a) a = e; if (n > 7) return a;
  for (const m of order(gen(c, true))) { if (e + VAL[Math.abs(B[m[1]])] + 200 < a && !m[2]) continue; const u = make(m, c); if (hit(kings[c], 1 - c)) { undo(m, c, u); continue; } const v = -quiet(1 - c, -b, -a, n + 1); undo(m, c, u); if (out) return 0; if (v >= b) return v; if (v > a) a = v; }
  return a;
}
function search(c, d, a, b, ply) {
  if ((++nodes & 1023) === 0 && Date.now() > stop) out = true; if (out) return 0;
  const chk = hit(kings[c], 1 - c); if (chk && ply < 12) d++; if (d <= 0) return quiet(c, a, b, 0);
  let any = false, n = 0;
  for (const m of order(gen(c), killers[ply])) { const cap = B[m[1]], u = make(m, c); if (hit(kings[c], 1 - c)) { undo(m, c, u); continue; } any = true; n++;
    let v; if (n > 5 && d > 2 && !cap && !m[2] && !chk) { v = -search(1 - c, d - 2, -a - 1, -a, ply + 1); if (v > a) v = -search(1 - c, d - 1, -b, -a, ply + 1); } else v = -search(1 - c, d - 1, -b, -a, ply + 1);
    undo(m, c, u); if (out) return 0; if (v >= b) { if (!cap) killers[ply] = m; return v; } if (v > a) a = v; }
  return any ? a : chk ? ply - 19000 : 0;
}
// moves come in already legal: [{san,from,to,flags,promotion,rep}]; level 0 easy, 1 medium, 2 hard
function pick({ fen, moves, level }) {
  const [rows, side] = fen.split(' '), c = side === 'w' ? 0 : 1; B.fill(0);
  rows.split('/').forEach((r, y) => { let x = 0; for (const ch of r) { if (+ch) x += +ch; else { const t = T[ch.toLowerCase()], w = ch < 'a'; B[y * 16 + x] = w ? t : -t; if (t === 6) kings[w ? 0 : 1] = y * 16 + x; x++; } } });
  const depth = [1, 2, 23][level], noise = [150, 29, 3][level]; stop = Date.now() + [300, 500, 1100][level]; out = false; killers = [];
  let L = moves.map((m) => ({ m, v: 0, n: (Math.random() - .5) * noise, mv: [sq(m.from), sq(m.to), m.promotion ? T[m.promotion] : 0] }));
  for (let d = 1; d <= depth && !out; d++) { let best = -1e6;
    for (const r of L) { const { from, to } = r.m, u = make(r.mv, c), ex = []; const put = (s, v) => { ex.push([s, B[s]]); B[s] = v; };
      if (r.m.flags.includes('e')) put(sq(to[0] + from[1]), 0);
      if (r.m.flags.includes('k')) { put(sq('h' + from[1]), 0); put(sq('f' + from[1]), c ? -4 : 4); }
      if (r.m.flags.includes('q')) { put(sq('a' + from[1]), 0); put(sq('d' + from[1]), c ? -4 : 4); }
      let v = -search(1 - c, d - 1, -1e6, -(best - noise), 1);
      for (const [s, p] of ex.reverse()) B[s] = p; undo(r.mv, c, u); if (out) break;
      if (/[kq]/.test(r.m.flags)) v += 31; if (r.m.rep) v = Math.min(v, -20); r.v = v; if (v > best) best = v; r.done = d; }
    if (!out || L[0].done === d) { const k = (r) => (out && r.done !== d ? -1e7 : r.v + (Math.abs(r.v) > 15000 ? 0 : r.n)); L.sort((a, b) => k(b) - k(a)); if (!out && L[0].v > 18000) break; }
  }
  return L[0].m.san;
}
if (typeof document === 'undefined' && root.postMessage) root.onmessage = (e) => root.postMessage({ id: e.data.id, san: pick(e.data) });
else root.HousePick = pick;
})(typeof self !== 'undefined' ? self : globalThis);
