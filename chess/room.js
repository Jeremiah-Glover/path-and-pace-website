// The 3D room: table, board, pieces, light and camera. The page decides what happens; this only shows it.
import * as THREE from './three.js';

const KINDS = 'kqbnrp', BIG = 1.13, STILL = matchMedia('(prefers-reduced-motion:reduce)').matches;
const LOOK = [
  { key: 0xffdcae, power: 330, from: [-3.5, 11, 3.5], rim: 0x7fd8e8, rimPower: 1.5, env: 1.25, metal: 0xe9dcb4, bg: 1.0, lift: .02,
    w: { metalness: 0, roughness: .42, clearcoat: .55, clearcoatRoughness: .22 }, b: { metalness: 0, roughness: .34, clearcoat: .8, clearcoatRoughness: .16 }, top: { roughness: .55, clearcoat: .25 } },
  { key: 0xffe2bd, power: 370, from: [4, 11, 4], rim: 0xff9a5c, rimPower: 1.7, env: .8, metal: 0xe6e2dd, bg: .95, lift: .16,
    w: { metalness: 0, roughness: .36, clearcoat: .7, clearcoatRoughness: .16 }, b: { metalness: .1, roughness: .28, clearcoat: 1, clearcoatRoughness: .1 }, top: { roughness: .3, clearcoat: 1 } },
  { key: 0xffd9b8, power: 330, from: [-5, 9.5, -2.5], rim: 0xff7f66, rimPower: 1.4, env: .85, metal: 0xf0b48a, bg: .95, lift: .03,
    w: { metalness: .85, roughness: .3, clearcoat: .2, clearcoatRoughness: .2 }, b: { metalness: .35, roughness: .4, clearcoat: .4, clearcoatRoughness: .25 }, top: { roughness: .6, clearcoat: .15 } },
  { key: 0xffe0b0, power: 400, from: [5.5, 10, -2], rim: 0xbfe6b0, rimPower: 1.2, env: .95, metal: 0xe8c47c, bg: .92, lift: .07,
    w: { metalness: .8, roughness: .3, clearcoat: .25, clearcoatRoughness: .2 }, b: { metalness: .45, roughness: .36, clearcoat: .5, clearcoatRoughness: .2 }, top: { roughness: .34, clearcoat: .8 } },
];
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export function createRoom(canvas, onTap) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1; gl.autoClear = false;
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  const ANISO = Math.min(8, gl.capabilities.getMaxAnisotropy());
  let ratio = Math.min(devicePixelRatio || 1, 2);

  const scene = new THREE.Scene(), back = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 2, 60), far = new THREE.PerspectiveCamera(60, 1, .1, 90);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 64, 40), new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, transparent: true, depthWrite: false }));
  sky.scale.x = -1; sky.rotation.y = -Math.PI / 2; back.add(sky);

  const key = new THREE.SpotLight(0xffffff, 300, 40, .74, .7, 2), rim = new THREE.DirectionalLight(0xffffff, 1);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .02;
  key.shadow.camera.near = 4; key.shadow.camera.far = 24;
  scene.add(key, key.target, rim, rim.target);

  /* ---- table and board ---- */
  const loader = new THREE.TextureLoader();
  const tex = (url, srgb = true) => new Promise((ok, no) => loader.load(url, (t) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; ok(t); }, undefined, no));
  const topMat = new THREE.MeshPhysicalMaterial({ clearcoatRoughness: .14 }), frameMat = new THREE.MeshPhysicalMaterial({ roughness: .32, clearcoat: 1, clearcoatRoughness: .09, color: 0xbdbdbd });
  const metal = new THREE.MeshStandardMaterial({ metalness: 1, roughness: .24 });
  const tileMat = new THREE.MeshPhysicalMaterial({ roughness: .3, clearcoat: .9, clearcoatRoughness: .07, bumpScale: .4 });
  const TABLE = 9.4, LOW = -.42;
  const shape = [[0, 0], [TABLE - .35, 0], [TABLE - .16, -.03], [TABLE - .04, -.12], [TABLE, -.24]];
  const tg = new THREE.LatheGeometry(shape.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 128);
  { const p = tg.attributes.position, u = tg.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 9, p.getZ(i) / 9); }
  const table = new THREE.Mesh(tg, topMat); table.position.y = LOW; table.receiveShadow = true;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(TABLE + .02, TABLE - .06, .34, 128, 1, true), metal); band.position.y = LOW - .41;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(TABLE - .1, TABLE - 1.6, .9, 96, 1, true), topMat); skirt.position.y = LOW - 1.03;
  scene.add(table, band, skirt);

  const box = (r, k) => { const s = new THREE.Shape(), a = r - k; s.moveTo(-a, -r); s.lineTo(a, -r); s.quadraticCurveTo(r, -r, r, -a); s.lineTo(r, a); s.quadraticCurveTo(r, r, a, r); s.lineTo(-a, r); s.quadraticCurveTo(-r, r, -r, a); s.lineTo(-r, -a); s.quadraticCurveTo(-r, -r, -a, -r); return s; };
  const ring = (outer, inner, k, depth, bevel, mat, y) => {
    const s = box(outer, k); s.holes.push(box(inner, .02));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 10 });
    g.rotateX(-Math.PI / 2); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 6 + p.getY(i) * .1, p.getZ(i) / 6 + p.getY(i) * .1);
    const m = new THREE.Mesh(g, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  ring(4.66, 4.2, .2, .28, .09, frameMat, LOW + .09);
  ring(4.84, 4.5, .24, .05, .03, metal, LOW + .03);
  ring(4.1, 4.03, .03, .03, .012, metal, -.01);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(8.5, .2, 8.5), new THREE.MeshStandardMaterial({ color: 0x120a07, roughness: .8 })); bed.position.y = -.135; bed.receiveShadow = true; scene.add(bed);

  // sixty-four tiles, each with its own cut edge
  { const P = [], N = [], U = [], I = []; const e = .022, h = .02;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = c - 4, z = r - 4, tx = (((r + c) % 2 ? 5 : 0) + (c % 3)) / 8, ty = 1 - ((r * 3 + c) % 8 + 1) / 8;
      const uv = (px, pz) => U.push(tx + (px - x) / 8 * .985 + .001, ty + (1 - (pz - z)) / 8);
      const quad = (pts, n) => { const b = P.length / 3; pts.forEach((p) => { P.push(...p); N.push(...n); uv(p[0], p[2]); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
      const a = x + e, b = x + 1 - e, d = z + e, f = z + 1 - e, X = x + 1, Z = z + 1, k = Math.SQRT1_2;
      quad([[a, 0, f], [b, 0, f], [b, 0, d], [a, 0, d]], [0, 1, 0]);
      quad([[x, -h, Z], [X, -h, Z], [b, 0, f], [a, 0, f]], [0, k, k]); quad([[X, -h, z], [x, -h, z], [a, 0, d], [b, 0, d]], [0, k, -k]);
      quad([[X, -h, Z], [X, -h, z], [b, 0, d], [b, 0, f]], [k, k, 0]); quad([[x, -h, z], [x, -h, Z], [a, 0, f], [a, 0, d]], [-k, k, 0]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, tileMat); m.receiveShadow = true; scene.add(m); }

  // the polished board shows the pieces standing on it
  const mirror = new THREE.WebGLRenderTarget(4, 4, { samples: 0 }), size = new THREE.Vector2();
  tileMat.onBeforeCompile = (s) => {
    s.uniforms.uMirror = { value: mirror.texture }; s.uniforms.uSize = { value: size };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMirror; uniform vec2 uSize;')
      .replace('#include <opaque_fragment>', `
        vec2 q = gl_FragCoord.xy / uSize, o = vec2(.0022, .0016); vec4 mr = texture2D(uMirror, q) * .28;
        mr += (texture2D(uMirror, q + o) + texture2D(uMirror, q - o) + texture2D(uMirror, q + vec2(o.x, -o.y)) + texture2D(uMirror, q + vec2(-o.x, o.y))) * .18;
        float fr = .16 + .6 * pow(1. - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0., 1.), 2.4);
        outgoingLight = mix(outgoingLight, mr.rgb / max(mr.a, .001), mr.a * fr);
        #include <opaque_fragment>`);
  };

  // letters and numbers set into the frame
  const marks = document.createElement('canvas'); marks.width = marks.height = 1024;
  const markTex = new THREE.CanvasTexture(marks); markTex.anisotropy = ANISO;
  const markMat = new THREE.MeshStandardMaterial({ metalness: .9, roughness: .3, alphaMap: markTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const markPlane = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.4), markMat); markPlane.rotation.x = -Math.PI / 2; markPlane.position.y = LOW + .465; scene.add(markPlane);
  function letters(flip) {
    const g = marks.getContext('2d'), S = 1024, u = S / 9.4; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.fillStyle = '#fff'; g.font = '600 27px Jost, "Century Gothic", Futura, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) { const c = 'abcdefgh'[flip ? 7 - i : i], n = String(flip ? i + 1 : 8 - i), p = (i + .5 - 4 + 4.7) * u;
      g.fillText(c, p, (4.7 + 4.43) * u); g.fillText(n, (4.7 - 4.43) * u, p); }
    markTex.needsUpdate = true;
  }

  /* ---- pieces ---- */
  const crew = new THREE.Group(); scene.add(crew);
  const mats = { w: new THREE.MeshPhysicalMaterial(), b: new THREE.MeshPhysicalMaterial() }, glowMats = {};
  let geos = null, theme = -1, men = {}, gone = [], taken = [], flip = false, anims = [], fallen = null;
  const cache = {};
  async function fetchTheme(i) {
    return cache[i] ??= (async () => {
      const [set, room, top, tiles, skin, bumps] = await Promise.all([import(`./set${i}.js`), tex(`room${i}.jpg`), tex(`top${i}.jpg`), tex(`m${i + 1}.jpg`), tex(`set${i}.jpg`), tex(`set${i}n.jpg`, false)]);
      const G = set.default.map((d) => {
        const p = new Int16Array(bytes(d.p)), u = new Uint16Array(bytes(d.u)), g = new THREE.BufferGeometry(), f = new Float32Array(p.length), v = new Float32Array(u.length);
        for (let k = 0; k < p.length; k++) f[k] = p[k] / 16000 * BIG; for (let k = 0; k < u.length; k++) v[k] = u[k] / 65535;
        g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('uv', new THREE.BufferAttribute(v, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.i)), 1));
        g.computeVertexNormals(); weld(g); g.userData = { h: d.h * BIG, r: d.r * BIG }; return g; });
      bumps.channel = 1; room.wrapS = room.wrapT = THREE.ClampToEdgeWrapping; skin.wrapS = skin.wrapT = bumps.wrapS = bumps.wrapT = THREE.ClampToEdgeWrapping;
      return { G, room, top, tiles, skin, bumps };
    })().catch((e) => { delete cache[i]; throw e; });
  }
  // the seam up the back of a turned piece should not show as a crease
  function weld(g) {
    const p = g.attributes.position, n = g.attributes.normal, m = new Map();
    for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 4000)},${Math.round(p.getY(i) * 4000)},${Math.round(p.getZ(i) * 4000)}`; (m.get(k) || m.set(k, []).get(k)).push(i); }
    for (const L of m.values()) if (L.length > 1) { let x = 0, y = 0, z = 0; for (const i of L) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } const l = Math.hypot(x, y, z) || 1; for (const i of L) n.setXYZ(i, x / l, y / l, z / l); }
  }
  // the room itself lights the pieces: its bright spots are lifted so they throw real highlights
  const pm = new THREE.PMREMGenerator(gl);
  function envFrom(map) {
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: map } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ vec3 c = texture2D(t, v).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * (1. + 7. * smoothstep(.55, 1., l)), 1.); }' });
    const b = new THREE.Mesh(new THREE.SphereGeometry(20, 64, 40), m); b.scale.x = -1; b.rotation.y = -Math.PI / 2; s.add(b); const rt = pm.fromScene(s, .012, .1, 100); m.dispose(); return rt.texture;
  }
  let fade = 0;
  async function setTheme(i) {
    const t = await fetchTheme(i); if (i === theme) return;
    t.env ??= envFrom(t.room);
    theme = i; geos = t.G; const L = LOOK[i]; gu.tint.value.set(...TINT[i]);
    sky.material.map = t.room; sky.material.color.setScalar(L.bg); sky.material.needsUpdate = true; fade = STILL ? 1 : 0;
    scene.environment = t.env; scene.environmentIntensity = L.env; scene.environmentRotation.y = 0;
    key.color.set(L.key); key.intensity = L.power; key.position.set(...L.from); rim.color.set(L.rim); rim.intensity = L.rimPower; rim.position.set(-L.from[0], 4, -7);
    for (const c of 'wb') { Object.assign(mats[c], L[c]); mats[c].map = t.skin; mats[c].normalMap = t.bumps; mats[c].normalScale.set(.9, .9); }
    Object.assign(topMat, L.top); topMat.map = t.top; frameMat.map = t.top; metal.color.set(L.metal); markMat.color.set(L.metal); tileMat.map = t.tiles; tileMat.bumpMap = t.tiles;
    for (const m of [mats.w, mats.b, topMat, frameMat, tileMat]) m.needsUpdate = true;
    for (const m of crew.children) { m.geometry = shapeFor(m.userData.type, m.userData.color); }
    wake();
  }
  const variants = new WeakMap();
  function shapeFor(type, color) {   // both sides share the sculpt; the dark side reads the lower half of the skin
    const base = geos[KINDS.indexOf(type)]; let v = variants.get(base);
    if (!v) { v = {}; for (const c of 'wb') { const g = base.clone(); g.userData = base.userData; const u = g.attributes.uv.clone(), n = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, u.getY(i) * .5 + (c === 'w' ? .5 : 0)); g.setAttribute('uv', u); g.setAttribute('uv1', n); v[c] = g; } variants.set(base, v); }
    return v[color];
  }
  function man(type, color) {
    const m = new THREE.Mesh(shapeFor(type, color), mats[color]); m.castShadow = true; m.userData = { type, color, turn: type === 'n' ? (color === 'w' ? -.32 : .32) : 0 }; m.rotation.y = m.userData.turn; crew.add(m); return m;
  }

  /* ---- the person across the table ---- */
  const TINT = [[.86, .9, .9], [.96, .87, .8], [1, .87, .79], [1, .96, .89]], guest = new THREE.Group(), WIDE = 10.8;
  const gu = { A: { value: null }, B: { value: null }, k: { value: 0 }, t: { value: 0 }, show: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) } };
  const body = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, WIDE, 24, 24).translate(0, WIDE / 2, 0), new THREE.ShaderMaterial({ uniforms: gu, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float t, k; varying vec2 v; void main() { v = uv; vec3 p = position; float up = smoothstep(.12, .95, uv.y), side = (uv.x - .5) * 2.;
      p.z += .7 * (1. - smoothstep(.0, .2, uv.y)) - side * side * 1.3 + .5 * smoothstep(.45, .7, uv.y) + k * .25 * up;
      p.y += up * .05 * sin(t * 1.15); p.x += up * up * .07 * sin(t * .43); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform sampler2D A, B; uniform float k, show; uniform vec3 tint; varying vec2 v; void main() { vec4 a = texture2D(A, v), b = texture2D(B, v); float al = mix(a.a, b.a, k); if (al * show < .004) discard;
      vec3 c = mix(a.rgb * a.a, b.rgb * b.a, k) / max(al, .001); c *= tint * mix(.72, 1., smoothstep(0., .16, v.y)); gl_FragColor = vec4(c, al * show);\n#include <colorspace_fragment>\n }` }));
  body.renderOrder = 2; body.frustumCulled = false; guest.add(body); guest.position.set(0, LOW, -7.5); guest.visible = false; scene.add(guest);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 1.22, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, color: 0, polygonOffset: true, polygonOffsetFactor: -2 })); under.renderOrder = 1; under.position.set(0, LOW + .015, -7.1); under.visible = false; scene.add(under);
  let rival = null, deep = 0, mood = 0;

  /* ---- where things stand ---- */
  const at = (sq) => { let c = sq.charCodeAt(0) - 97, r = 8 - +sq[1]; if (flip) { c = 7 - c; r = 7 - r; } return new THREE.Vector3(c - 3.5, 0, r - 3.5); };
  const sqAt = (x, z) => { let c = Math.floor(x + 4), r = Math.floor(z + 4); if (c < 0 || r < 0 || c > 7 || r > 7) return null; if (flip) { c = 7 - c; r = 7 - r; } return 'abcdefgh'[c] + (8 - r); };
  const tray = (color, n) => { const near = (color === 'w') === flip, k = n % 15; return new THREE.Vector3((-4.2 + k * .6) * (near ? 1 : -1), LOW, near ? 5.5 : -5.5); };
  const ORDER = 'qrbnp', SMALL = .66;

  // state: { flip, board: {sq:{type,color}}, last:{from,to,flags}, taken:[{type,color}], sel, to:{sq:1}, mated:sq|null }
  let state = null;
  function show(next, animate) {
    if (!geos) { state = next; return; }
    const was = state; state = next;
    if (!was || was.flip !== next.flip || !marksDone) { flip = next.flip; letters(flip); marksDone = true; animate = false; }
    const want = {}, have = men; men = {};
    for (const [sq, p] of Object.entries(next.board)) want[sq] = p;
    const spare = []; for (const [sq, m] of Object.entries(have)) { const p = want[sq]; if (p && p.type === m.userData.type && p.color === m.userData.color) { men[sq] = m; m.userData.sq = sq; delete want[sq]; } else spare.push(m); }
    if (!animate) anims = [];
    const arrivals = [];
    for (const [sq, p] of Object.entries(want)) {
      const near = (m) => m.position.distanceTo(at(sq));
      let i = -1; spare.forEach((m, k) => { const u = m.userData; if (u.color === p.color && (u.type === p.type || (u.type === 'p' && next.last && next.last.to === sq) || (p.type === 'p' && was?.last?.to === u.sq)) && (i < 0 || near(m) < near(spare[i]))) i = k; });
      const m = i < 0 ? man(p.type, p.color) : spare.splice(i, 1)[0];
      if (i < 0) { m.position.copy(at(sq)); if (animate && !STILL) { m.position.y = 2.4; } }
      if (m.userData.type !== p.type) { m.userData.type = p.type; m.geometry = shapeFor(p.type, p.color); }
      men[sq] = m; m.userData.sq = sq; arrivals.push([m, sq]);
    }
    // captured pieces line up beside the board
    const old = taken; taken = [];
    const sorted = [...next.taken].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type)), n = { w: 0, b: 0 };
    for (const p of sorted) {
      const match = (L) => { const k = L.findIndex((m) => m.userData.color === p.color && m.userData.type === p.type); return k < 0 ? null : L.splice(k, 1)[0]; };
      const m = match(old) || match(spare) || man(p.type, p.color); taken.push(m); m.userData.sq = null; m.userData.home = tray(p.color, n[p.color]++);
    }
    for (const m of [...old, ...spare]) crew.remove(m);
    const go = (m, to, lift, delay, len, scale = 1, knock = false) => {
      anims = anims.filter((a) => a.m !== m);
      if (!animate || STILL) { m.position.copy(to); m.scale.setScalar(scale); m.rotation.set(0, m.userData.turn, 0); return; }
      anims.push({ m, a: m.position.clone(), b: to, lift, t: -delay, len, s0: m.scale.x, s1: scale, knock });
    };
    for (const [sq, m] of Object.entries(men)) { const p = at(sq); if (sq === next.sel) p.y = .3; if (m.position.distanceTo(p) > .001 || m.scale.x !== 1 || m.rotation.x || m.rotation.z) { const d = Math.hypot(m.position.x - p.x, m.position.z - p.z), big = arrivals.some((a) => a[0] === m); go(m, p, d > .1 ? .55 + Math.min(d, 5) * .1 : 0, 0, big ? .34 + d * .04 : .16, 1, big); } }
    for (const m of taken) if (m.position.distanceTo(m.userData.home) > .001 || Math.abs(m.scale.x - SMALL) > .001) go(m, m.userData.home, 1.7, .16, .62, SMALL);
    fallen = next.mated ? { m: men[next.mated], t: animate && !STILL ? -.75 : 9 } : null;
    paint(); wake();
  }
  let marksDone = false;

  /* ---- glowing squares ---- */
  const glow = new THREE.Group(); scene.add(glow);
  under.material.map = null;
  const spotTex = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  under.material.alphaMap = spotTex((g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.translate(64, 64); g.scale(1, .8); const q = g.createRadialGradient(0, 0, 8, 0, 0, 62); q.addColorStop(0, '#b0b0b0'); q.addColorStop(.6, '#8a8a8a'); q.addColorStop(1, '#000'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 63, 0, 7); g.fill(); });
  const frameT = (col, fill) => spotTex((g) => { g.shadowColor = col; g.shadowBlur = 15; g.strokeStyle = col; g.lineWidth = 7; g.fillStyle = fill; g.beginPath(); g.roundRect(13, 13, 102, 102, 9); g.fill(); g.stroke(); });
  const KIND = {
    last: frameT('#ffd27a', '#ffd27a30'), sel: frameT('#ffffff', '#ff6a3c70'), take: frameT('#ff5a36', '#ff3a1a66'), check: frameT('#ff3b2a', '#ff1a0a99'),
    dot: spotTex((g) => { g.shadowColor = '#ff6a3c'; g.shadowBlur = 17; g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 21, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#f2532b'; g.beginPath(); g.arc(64, 64, 16, 0, 7); g.fill(); }) };
  const gmat = Object.fromEntries(Object.entries(KIND).map(([k, t]) => [k, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })]));
  const pane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function paint() {
    glow.clear(); const add = (k, sq) => { const m = new THREE.Mesh(pane, gmat[k]); m.position.copy(at(sq)); m.position.y = .02; m.renderOrder = 3; glow.add(m); };
    const { last, sel, to = {}, board, check } = state;
    if (last) { add('last', last.from); if (!sel || last.to !== sel) add('last', last.to); } if (check) add('check', check); if (sel) add('sel', sel); for (const s of Object.keys(to)) add(board[s] ? 'take' : 'dot', s);
  }

  /* ---- motes in the light ---- */
  const N = 61, mp = new Float32Array(N * 3), seed = [...Array(N)].map(() => [Math.random() * 13 - 6.5, Math.random() * 5 + .3, Math.random() * 13 - 7.5, Math.random() * 6.3]);
  const motes = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(mp, 3)), new THREE.PointsMaterial({ size: .05, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe3b5, map: spotTex((g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }) }));
  motes.frustumCulled = false; if (!STILL) scene.add(motes);

  /* ---- camera: a seat at the table, or straight down ---- */
  let W = 1, H = 1, pad = { top: 60, bottom: 130 }, seat = true, across = false, blend = 1, yaw = 0, pitch = null, zoom = 1, yawV = 0;
  const target = new THREE.Vector3();
  const homePitch = () => (across ? (W / H < .8 ? .6 : .36) : W / H < .8 ? .97 : .5);
  function fit() {
    const box = canvas.parentElement.getBoundingClientRect(); W = Math.max(1, box.width); H = Math.max(1, box.height);
    gl.setPixelRatio(ratio); gl.setSize(W, H, false); gl.getDrawingBufferSize(size); mirror.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2)); wake();
  }
  const corner = new THREE.Vector3();
  function place(dt) {
    const goal = seat ? 1 : 0; blend = STILL ? goal : Math.abs(goal - blend) < .001 ? goal : mix(blend, goal, 1 - Math.exp(-dt * 7));
    const dg = seat && across ? 1 : 0; deep = STILL ? dg : Math.abs(dg - deep) < .001 ? dg : mix(deep, dg, 1 - Math.exp(-dt * 5.5));
    const tall = W / H < .8, p0 = pitch ?? mix(tall ? .97 : .5, tall ? .6 : .36, deep), p = mix(1.5607, p0, blend), y = yaw * blend, fov = mix(24, mix(tall ? 36 : 31, tall ? 50 : 40, deep), blend);
    cam.fov = fov; cam.aspect = W / H; cam.clearViewOffset(); cam.updateProjectionMatrix();
    // stand back exactly far enough that the whole board sits in the free part of the screen
    const freeH = H - pad.top - pad.bottom, wide = 4.86, dir = corner.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).clone();
    let lo = 6, hi = 70, bx;
    for (let i = 0; i < 17; i++) { const d = (lo + hi) / 2; cam.position.copy(dir).multiplyScalar(d); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); bx = bounds(wide);
      const ok = (bx.x1 - bx.x0) / 2 * W <= W - 14 && (bx.y1 - bx.y0) / 2 * H <= freeH * mix(seat ? .9 : .98, tall ? .6 : .47, deep) && (deep < .02 || (corner.set(0, WIDE * .97, -7.5).project(cam).y - bx.y0) / 2 * H <= mix(H * 3, H - pad.bottom - 12, deep * deep)); if (ok) hi = d; else lo = d; }
    cam.position.copy(dir).multiplyScalar(hi / zoom); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); bx = bounds(wide);
    const low = blend * (freeH - (bx.y1 - bx.y0) / 2 * H) * (zoom > 1.01 ? 0 : mix(.36, .49, deep)), cy = pad.top + freeH / 2 + low, px = (1 - (bx.y0 + bx.y1) / 2) / 2 * H, dx = ((bx.x0 + bx.x1) / 2) / 2 * W;
    cam.setViewOffset(W, H, dx, px - cy, W, H); cam.updateMatrixWorld();
    // the room uses a wider eye and a gentler tilt, so there is always a room to see above the table
    const edge = new THREE.Vector3(-Math.sin(y) * TABLE, LOW, -Math.cos(y) * TABLE).project(cam), top = (1 - edge.y) / 2 * H;
    far.fov = W / H < .8 ? 84 : 66; far.aspect = W / H; if (sky.material.map) { const k = W / H < .8 ? 1.62 : 1.37; sky.material.map.repeat.set(k, k); sky.material.map.offset.set(.5 - k / 2, .5 - k / 2 - LOOK[theme].lift); } const f = H / 2 / Math.tan(far.fov * Math.PI / 360), tilt = Math.atan((H / 2 - top * (W / H < 1.1 ? .93 : 1.9)) / f);
    far.rotation.set(-clamp(tilt, -.3, .75) - (p - p0) * .55, y * .8, 0, 'YXZ'); far.updateProjectionMatrix();
  }
  function bounds(w) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, yy, z] of [[-w, 0, w], [w, 0, w], [-w, 0, -w], [w, 0, -w], [-3.5, 1.5 * blend, -3.6], [3.5, 1.5 * blend, -3.6]]) { corner.set(x, yy, z).project(cam); x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y); } return { x0, x1, y0, y1 }; }

  /* ---- touch ---- */
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3(), touches = new Map(); let moved = 0, pinch = 0;
  function pick(x, y) {
    const b = canvas.getBoundingClientRect(); ray.setFromCamera(v2.set((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), cam);
    const floor = ray.ray.intersectPlane(ground, hitP) ? sqAt(hitP.x, hitP.z) : null;
    if (blend < .5 || !state) return floor;
    // everything under the finger that would do something; the one whose middle is closest to the finger wins
    const o = ray.ray.origin, d = ray.ray.direction, spots = [], px = (sq, y) => { const p = at(sq); p.y = y; p.project(cam); return Math.hypot((p.x + 1) / 2 * b.width - (x - b.left), (1 - p.y) / 2 * b.height - (y0 - b.top)); }, y0 = y;
    if (floor && state.to?.[floor]) spots.push([floor, px(floor, 0)]);
    for (const [sq, m] of Object.entries(men)) {
      if (!state.to?.[sq] && !state.can?.[sq]) continue; const { r, h } = m.geometry.userData, c = m.position; let on = floor === sq;
      for (const [k, lo, hi] of [[.95, 0, .45], [.68, .45, 1.04]]) { const R = r * k, ox = o.x - c.x, oz = o.z - c.z, A = d.x * d.x + d.z * d.z, B = 2 * (ox * d.x + oz * d.z), D = B * B - 4 * A * (ox * ox + oz * oz - R * R); if (D < 0) continue; const y1 = o.y + d.y * (-B - Math.sqrt(D)) / 2 / A, y2 = o.y + d.y * (-B + Math.sqrt(D)) / 2 / A; if (Math.max(y1, y2) >= lo * h && Math.min(y1, y2) <= hi * h) on = true; }
      if (on) spots.push([sq, px(sq, h * .62)]);
    }
    spots.sort((p, q) => p[1] - q[1]);
    if (spots.length > 1 && spots[0][0] === state.sel) return spots[1][0];   // tap again to reach the one behind
    if (spots.length) return spots[0][0];
    return floor;
  }
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture?.(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 1) moved = 0; else moved = 99; pinch = 0; });
  canvas.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId); if (!t) return; const dx = e.clientX - t[0], dy = e.clientY - t[1];
    if (touches.size === 1) { moved += Math.hypot(dx, dy); if (moved < 9) { t[0] = e.clientX; t[1] = e.clientY; return; } if (seat) { yaw = clamp(yaw - dx * .006, across ? -.6 : -1.25, across ? .6 : 1.25); yawV = -dx * .006; pitch = clamp((pitch ?? homePitch()) + dy * .004, .33, 1.35); wake(); } }
    t[0] = e.clientX; t[1] = e.clientY;
    if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom = clamp(zoom * d / pinch, 1, 2.3); pinch = d; wake(); }
  });
  const up = (e) => { if (touches.delete(e.pointerId) && !touches.size && moved < 9 && e.type === 'pointerup') { const s = pick(e.clientX, e.clientY); s && onTap(s); } };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });   // no ghost click on whatever opens next
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom * Math.exp(-e.deltaY * .0012), 1, 2.3); wake(); }, { passive: false });

  /* ---- draw ---- */
  let awake = 0, then = 0, slow = 0, count = 0, onKnock = null, lost = false;
  const wake = () => { awake = performance.now() + 900; };
  function step(now) {
    requestAnimationFrame(step); if (document.hidden || lost || !geos || !state) return;
    const busy = now < awake || anims.length || (fallen && fallen.t < 1.2) || Math.abs(blend - (seat ? 1 : 0)) > .001 || Math.abs(deep - (seat && across ? 1 : 0)) > .001 || (rival && deep > .5 && Math.abs(mood - (state.think ? 1 : 0)) > .01) || fade < 1;
    if (!busy && (STILL || now - then < 46)) return;           // when nothing moves, only the light drifts
    const dt = Math.min(.05, (now - then) / 1000);
    if (busy && now - then < 400) { slow = mix(slow, now - then, .08); if (++count > 50 && slow > 31 && ratio > 1.05) { ratio = Math.max(1, ratio - .35); count = 0; slow = 0; fit(); } }
    then = now; frame(now, dt);
  }
  function frame(now, dt) {
    if (!touches.size && Math.abs(yawV) > .0004) { yaw = clamp(yaw + yawV, across ? -.6 : -1.25, across ? .6 : 1.25); yawV *= .9; } else if (!touches.size) yawV = 0;
    let shadows = anims.length > 0;
    anims = anims.filter((a) => { a.t += dt; const t = clamp(a.t / a.len, 0, 1), k = ease(t); a.m.position.lerpVectors(a.a, a.b, k); a.m.position.y += Math.sin(Math.PI * k) * a.lift; a.m.scale.setScalar(mix(a.s0, a.s1, k)); a.m.rotation.set(0, a.m.userData.turn, 0); if (t === 1 && a.knock) onKnock?.(); return t < 1; });
    if (fallen?.m && fallen.t < 1.2 || fallen?.t === 9) { const first = fallen.t === 9; fallen.t = first ? 8 : fallen.t + dt; const t = first ? 1 : clamp(fallen.t / .62, 0, 1), k = t < .8 ? Math.pow(t / .8, 2.4) : 1 - Math.sin((t - .8) / .2 * Math.PI) * .045, m = fallen.m; if (fallen.t > 0) { m.rotation.set(0, 0, -k * 1.5); m.position.y = Math.sin(k * 1.5) * m.geometry.userData.r * .9; m.position.x = at(state.mated).x - k * .5; if (!first && fallen.t > .5 && fallen.t - dt <= .5) onKnock?.(); } shadows = true; }
    if (fade < 1) { fade = Math.min(1, fade + dt * 1.7); } sky.material.opacity = ease(Math.min(1, fade));
    for (let i = 0; i < N; i++) { const s = seed[i], t = now / 1000; mp[i * 3] = s[0] + Math.sin(t * .11 + s[3]) * .9; mp[i * 3 + 1] = s[1] + Math.sin(t * .17 + s[3] * 3) * .5; mp[i * 3 + 2] = s[2] + Math.cos(t * .09 + s[3]) * .9; } motes.geometry.attributes.position.needsUpdate = true;
    gmat.dot.opacity = gmat.take.opacity = STILL ? 1 : .8 + Math.sin(now / 260) * .2;
    place(dt);
    const here = !!rival && deep > .02; guest.visible = under.visible = here;
    if (here) { mood = STILL ? +!!state.think : mix(mood, state.think ? 1 : 0, 1 - Math.exp(-dt * 4.5)); gu.k.value = ease(clamp(mood, 0, 1)); gu.t.value = STILL ? 0 : now / 1000; gu.show.value = ease(deep); under.material.opacity = .8 * deep; guest.rotation.y = yaw * .55; }
    // reflections first: the same pieces, upside down, seen by the same eye
    const others = scene.children.filter((c) => c !== crew && c !== guest && c.visible && !c.isLight);
    others.forEach((c) => { c.visible = false; }); crew.scale.y = guest.scale.y = -1; guest.position.y = -LOW; const ky = key.position.y; key.position.y = -ky; key.castShadow = false; scene.environmentRotation.x = Math.PI;
    const tm = gl.toneMapping; gl.toneMapping = THREE.NoToneMapping; gl.setRenderTarget(mirror); gl.setClearColor(0, 0); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null); gl.toneMapping = tm;
    others.forEach((c) => { c.visible = true; }); crew.scale.y = guest.scale.y = 1; guest.position.y = LOW; key.position.y = ky; key.castShadow = true; scene.environmentRotation.x = 0;
    if (shadows || now < awake) gl.shadowMap.needsUpdate = true;
    gl.setClearColor(0x1b0f0a, 1); gl.clear(); gl.render(back, far); gl.clearDepth(); gl.render(scene, cam);
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
  addEventListener('resize', fit); new ResizeObserver(fit).observe(canvas.parentElement); document.addEventListener('visibilitychange', wake);
  document.fonts?.load('600 27px Jost').then(() => { if (marksDone) { letters(flip); wake(); } }).catch(() => {});
  fit(); requestAnimationFrame(step);

  return {
    setTheme, show: (s, animate) => show(s, animate),
    refresh() { if (state) { const s = state; marksDone = false; show(s, false); } },
    view(v) { seat = v > 0; across = v === 2; if (seat) { yaw = 0; pitch = null; } zoom = 1; wake(); },   // 0 above, 1 the board, 2 face to face
    // pictures of whoever sits across: looking up, and studying the board
    async rival(look, think) { if (!look) { rival = null; return wake(); } const [a, b] = await Promise.all([tex(look), tex(think)]); for (const t of [a, b]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; gu.A.value = a; gu.B.value = b; rival = true; mood = state?.think ? 1 : 0; wake(); },
    pads(top, bottom) { pad = { top, bottom }; wake(); },
    knock(f) { onKnock = f; },
    // a still of the scene, used to make the page's own pictures
    still(type, color) { const s = new THREE.Scene(); s.environment = scene.environment; s.environmentIntensity = scene.environmentIntensity; const m = new THREE.Mesh(shapeFor(type, color), mats[color]), k = new THREE.DirectionalLight(0xffeedd, 3); m.rotation.y = type === 'n' ? -.3 : 0; k.position.set(3, 5, 5); s.add(m, k);
      const c = new THREE.PerspectiveCamera(20, 216 / 258, .1, 50); c.position.set(0, 2.9, 6.6); c.lookAt(0, .8, 0); gl.setPixelRatio(1); gl.setSize(216, 258, false); gl.setClearColor(0, 0); gl.clear(); gl.render(s, c); const u = canvas.toDataURL('image/png'); fit(); return u; },
    where(sq, up) { const p = at(sq); p.y = up && men[sq] && blend > .5 ? men[sq].geometry.userData.h * .7 : 0; p.project(cam); const b = canvas.getBoundingClientRect(); return [b.left + (p.x + 1) / 2 * b.width, b.top + (1 - p.y) / 2 * b.height]; },
    busy: () => anims.length > 0,
  };
}
