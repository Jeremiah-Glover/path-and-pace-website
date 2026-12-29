// Web push (RFC 8291 message encryption, RFC 8292 sender identity), done with the Workers' own crypto.
const te = new TextEncoder();
export const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };
const hkdf = async (ikm, salt, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));

// only the real push services, so a saved address can never point anywhere else
export function realPushAddress(u) {
  try { const x = new URL(u); return x.protocol === 'https:' && !x.port && u.length < 1000 && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; }
}

export async function seal(sub, text) {
  const theirs = unb64(sub.p256dh), auth = unb64(sub.auth), salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(shared, auth, join(te.encode('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(ikm, salt, te.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const nonce = await hkdf(ikm, salt, te.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(te.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}

export async function identity(env) {
  const r = await env.CHESS.prepare("SELECT v FROM settings WHERE k = 'vapid'").first();
  return r ? JSON.parse(r.v) : null;   // { public, jwk }
}
async function pass(id, endpoint) {
  const part = (o) => b64(te.encode(JSON.stringify(o)));
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'mailto:support@path-and-pace.com' })}`;
  const key = await crypto.subtle.importKey('jwk', id.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `${head}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(head)))}`;
}

// Sends to every device this player turned notifications on for. Returns the push services' answers.
export async function notify(env, name, message, only) {
  const id = await identity(env); if (!id) return [];
  const { results } = await env.CHESS.prepare('SELECT endpoint, p256dh, auth FROM push WHERE name = ?').bind(name).all();
  return Promise.all(results.filter((s) => !only || s.endpoint === only).map(async (s) => {
    try {
      const r = await fetch(s.endpoint, { method: 'POST', redirect: 'manual', headers: { authorization: `vapid t=${await pass(id, s.endpoint)}, k=${id.public}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'high' }, body: await seal(s, JSON.stringify(message)) });
      if (r.status === 404 || r.status === 410) await env.CHESS.prepare('DELETE FROM push WHERE endpoint = ?').bind(s.endpoint).run();   // that phone turned it off
      if (r.status >= 300) console.error('push', r.status, (await r.text()).slice(0, 200));
      return r.status;
    } catch (e) { console.error('push', e?.message); return 0; }
  }));
}
