import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const rad = (d) => (d * Math.PI) / 180;

// ---------- collision registry (oriented boxes in the XZ plane) ----------
export const colliders = [];
/** Solid box: centre (x,z), half sizes (hw,hd), rotation about Y in radians. */
const GRID = new Map(), GC = 40, gk = (cx, cz) => (cx + 2000) * 4000 + cz + 2000;
export function solid(x, z, hw, hd, rot = 0) {
  const b = { x, z, hw, hd, c: Math.cos(rot), s: Math.sin(rot) }; colliders.push(b);
  const R = Math.hypot(hw, hd) + 3;   // spatial hash: register in every 40 m cell the box may touch
  for (let cx = Math.floor((x - R) / GC); cx <= Math.floor((x + R) / GC); cx++) for (let cz = Math.floor((z - R) / GC); cz <= Math.floor((z + R) / GC); cz++) { const k = gk(cx, cz); let l = GRID.get(k); if (!l) GRID.set(k, (l = [])); l.push(b); }
}
/** Add a solid in a rotated local frame (frame = {x,z,rot}). */
export function solidIn(f, lx, lz, hw, hd, lrot = 0) {
  const c = Math.cos(f.rot), s = Math.sin(f.rot);
  solid(f.x + lx * c + lz * s, f.z - lx * s + lz * c, hw, hd, f.rot + lrot);
}
/** A solid too low to block the view (pool rim, hedges, posts, tree trunks). */
export function lowSolid(x, z, hw, hd, rot = 0) { solid(x, z, hw, hd, rot); colliders[colliders.length - 1].low = true; }
/** Is this point inside something tall enough to hide the camera's view? */
export function blocked(x, z) {
  for (const b of GRID.get(gk(Math.floor(x / GC), Math.floor(z / GC))) || []) { if (b.low) continue; const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) < b.hw + 0.3 && Math.abs(lz) < b.hd + 0.3) return true; }
  return false;
}
export function collide(p, r) {
  for (let k = 0; k < 2; k++) {
    for (const b of GRID.get(gk(Math.floor(p.x / GC), Math.floor(p.z / GC))) || []) {
      const dx = p.x - b.x, dz = p.z - b.z;
      if (Math.abs(dx) > b.hw + b.hd + r + 1 || Math.abs(dz) > b.hw + b.hd + r + 1) continue;
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
      let ex = lx - qx, ez = lz - qz;
      const d2 = ex * ex + ez * ez;
      if (d2 >= r * r) continue;
      let nx, nz, pen;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = ex / d; nz = ez / d; pen = r - d; }
      else {
        const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz);
        if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; pen = px + r; } else { nx = 0; nz = Math.sign(lz) || 1; pen = pz + r; }
      }
      p.x += (nx * b.c + nz * b.s) * pen;
      p.z += (-nx * b.s + nz * b.c) * pen;
    }
  }
}

// ---------- shapes ----------
/** Persian (four-centred, pointed) arch outline added to a path, from left spring to right spring. */
function archCurve(path, cx, w, ySpring, rise) {
  const h = w / 2;
  path.bezierCurveTo(cx - h, ySpring + rise * 0.55, cx - h * 0.45, ySpring + rise * 0.86, cx, ySpring + rise);
  path.bezierCurveTo(cx + h * 0.45, ySpring + rise * 0.86, cx + h, ySpring + rise * 0.55, cx + h, ySpring);
}
/** Arch-shaped hole: base at y0, vertical jambs up to spring, pointed top. */
export function archHole(cx, y0, w, jamb, rise) {
  const p = new THREE.Path();
  p.moveTo(cx - w / 2, y0); p.lineTo(cx - w / 2, y0 + jamb);
  archCurve(p, cx, w, y0 + jamb, rise);
  p.lineTo(cx + w / 2, y0); p.closePath();
  return p;
}
export function archShape(w, jamb, rise) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2, jamb);
  archCurve(s, 0, w, jamb, rise);
  s.lineTo(w / 2, 0); s.closePath();
  return s;
}
/** Rectangular wall (x from -w/2..w/2, y 0..h) with arch holes, extruded back by depth (towards -z). */
export function archWall(w, h, depth, holes = [], seg = 8) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  for (const o of holes) s.holes.push(archHole(o.x || 0, o.y || 0, o.w, o.jamb, o.rise));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: seg });
  g.translate(0, 0, -depth);
  return g;
}
export function box(w, h, d, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z);
  // world-scale UVs so brick textures keep their size
  const uv = g.attributes.uv, n = g.attributes.normal;
  const pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    if (ny > 0.5) uv.setXY(i, pos.getX(i), pos.getZ(i));
    else if (nx > 0.5) uv.setXY(i, pos.getZ(i), pos.getY(i));
    else uv.setXY(i, pos.getX(i), pos.getY(i));
  }
  return g;
}
export function lathe(profile, seg = 24, uScale = 1, vScale = 1) {
  const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), seg);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  return g;
}
/** Bulbous Persian dome profile: radius r at base, slight swell, pointed top; total height h. */
export function domeProfile(r, h, bulge = 1.06, n = 18) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * Math.PI * 0.5;
    let rr = r * Math.cos(a) ** 0.82;
    rr *= 1 + (bulge - 1) * Math.sin(Math.min(1, t * 3.2) * Math.PI);
    const y = h * (0.72 * Math.sin(a) + 0.28 * t ** 2.2);
    pts.push([Math.max(rr, 0.001), y]);
  }
  return pts;
}
export const merge = (arr) => mergeGeometries(arr.map((g) => (g.index ? g.toNonIndexed() : g)), false);
export function place(g, x = 0, y = 0, z = 0, ry = 0) {
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}
export function mesh(g, mat, shadow = true) {
  const m = new THREE.Mesh(g, mat);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}

// ---------- procedural textures (stand-ins until real tile photos/generated panels are supplied) ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export function tex(c, metres, metresV) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metres, 1 / (metresV || metres));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function brickTex() {
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#b89f78'; x.fillRect(0, 0, 256, 256);
  const bw = 32, bh = 8;
  for (let r = 0; r < 32; r++) for (let q = -1; q < 9; q++) {
    const l = 58 + rnd() * 12, s = 30 + rnd() * 12, h = 30 + rnd() * 8;
    x.fillStyle = `hsl(${h},${s}%,${l}%)`;
    x.fillRect(q * bw + (r % 2 ? bw / 2 : 0) + 1, r * bh + 1, bw - 2, bh - 1.5);
  }
  return tex(c, 2.4);
}
function paveTex() {
  const c = canvas(256, 256), x = c.getContext('2d');
  x.fillStyle = '#8f8a80'; x.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) {
    x.fillStyle = `hsl(${32 + rnd() * 10},${8 + rnd() * 8}%,${58 + rnd() * 12}%)`;
    x.fillRect(q * 32 + 1, r * 32 + 1, 30, 30);
  }
  return tex(c, 4);
}
function grassTex() {
  const c = canvas(128, 128), x = c.getContext('2d');
  x.fillStyle = '#4f7d36'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2500; i++) { x.fillStyle = `hsl(${92 + rnd() * 25},${38 + rnd() * 20}%,${26 + rnd() * 18}%)`; x.fillRect(rnd() * 128, rnd() * 128, 1.5, 2.5); }
  return tex(c, 3);
}
/** Haft-rang style tile field: a lattice of cartouches and medallions with fine scrolling stems and small blossoms,
 *  mirrored four ways so it tiles. Stand-in until real panels are supplied. */
function arabesque(ground, stem, petals, size = 512, accent = '#2fb3c6') {
  const c = canvas(size, size), x = c.getContext('2d');
  x.fillStyle = ground; x.fillRect(0, 0, size, size);
  const h = size / 2;
  const blossom = (px, py, r, i) => {
    for (let p = 0; p < 8; p++) { x.fillStyle = petals[(i + (p & 1)) % petals.length]; x.beginPath(); x.ellipse(px + Math.cos(p * TAU / 8) * r * 0.6, py + Math.sin(p * TAU / 8) * r * 0.6, r * 0.42, r * 0.2, p * TAU / 8, 0, TAU); x.fill(); }
    x.fillStyle = petals[(i + 2) % petals.length]; x.beginPath(); x.arc(px, py, r * 0.26, 0, TAU); x.fill();
  };
  const quad = () => {
    // medallion at the tile centre (shared by the four mirrored quadrants) and a quarter cartouche at the corner
    x.fillStyle = accent; x.beginPath(); x.moveTo(h, h * 0.42); x.quadraticCurveTo(h * 0.78, h * 0.78, h * 0.42, h); x.lineTo(h, h); x.closePath(); x.fill();
    x.strokeStyle = stem; x.lineWidth = size / 170; x.beginPath(); x.moveTo(h, h * 0.36); x.quadraticCurveTo(h * 0.74, h * 0.74, h * 0.36, h); x.stroke();
    x.fillStyle = accent; x.globalAlpha = 0.55; x.beginPath(); x.moveTo(0, 0); x.lineTo(h * 0.3, 0); x.quadraticCurveTo(h * 0.22, h * 0.22, 0, h * 0.3); x.closePath(); x.fill(); x.globalAlpha = 1;
    // fine scrolling stems
    x.lineWidth = size / 220; x.strokeStyle = stem; x.lineCap = 'round';
    const sp = [[0.3, 0.3, 0.24, 0], [0.7, 0.22, 0.17, 2], [0.22, 0.7, 0.17, 4], [0.6, 0.6, 0.15, 1], [0.86, 0.5, 0.1, 3], [0.5, 0.86, 0.1, 5]];
    for (const [sx, sy, sr, ph] of sp) { x.beginPath(); for (let a = 0; a < 7.5; a += 0.12) { const r = h * sr * (1 - a / 8.2); x.lineTo(sx * h + Math.cos(a + ph) * r, sy * h + Math.sin(a + ph) * r); } x.stroke(); }
    // leaves along the stems and small blossoms
    for (let i = 0; i < 26; i++) { const lx = h * (0.06 + 0.9 * ((i * 0.618) % 1)), ly = h * (0.06 + 0.9 * ((i * 0.381 + 0.17) % 1)); x.fillStyle = i % 3 ? stem : accent; x.beginPath(); x.ellipse(lx, ly, h * 0.035, h * 0.013, i * 1.3, 0, TAU); x.fill(); }
    [[0.3, 0.3, 0.085], [0.7, 0.22, 0.06], [0.22, 0.7, 0.06], [0.6, 0.6, 0.05], [0.86, 0.5, 0.04], [0.5, 0.86, 0.04], [0.92, 0.92, 0.07], [0.1, 0.5, 0.035], [0.5, 0.1, 0.035]].forEach(([fx, fy, fr], i) => blossom(fx * h, fy * h, fr * h, i));
  };
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.save(); x.translate(h, h); x.scale(sx, sy); x.translate(-h, -h); x.beginPath(); x.rect(0, 0, h, h); x.clip(); quad(); x.restore(); }
  // faint glaze variation and tile joints (24 cm tiles at the usual 2 m repeat)
  for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(0,10,40,0.16)'; x.fillRect((i * size) / 8 - 0.5, 0, 1, size); x.fillRect(0, (i * size) / 8 - 0.5, size, 1); }
  for (let i = 0; i < 64; i++) { x.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,30'},${rnd() * 0.07})`; x.fillRect(((i % 8) * size) / 8, (((i / 8) | 0) * size) / 8, size / 8, size / 8); }
  return c;
}
function bandTex() {
  // White thuluth-style inscription on cobalt with a turquoise scroll behind it, as on the portal frames.
  const W = 2048, H = 256, c = canvas(W, H), x = c.getContext('2d');
  x.fillStyle = '#14246a'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#3fb7c4'; x.lineWidth = 5; x.lineCap = 'round';
  for (let i = 0; i < 17; i++) { const cx = i * 128, up = i % 2 ? 1 : -1; x.beginPath(); x.arc(cx, H / 2 + up * 26, 62, 0, TAU); x.stroke(); x.fillStyle = '#e6c24e'; x.beginPath(); x.arc(cx + 62, H / 2 + up * 26, 9, 0, TAU); x.fill(); x.fillStyle = '#3fb7c4'; x.beginPath(); x.ellipse(cx + 20, H / 2 - up * 40, 16, 7, up * 0.6, 0, TAU); x.fill(); }
  x.fillStyle = '#e9c85a'; x.fillRect(0, 0, W, 10); x.fillRect(0, H - 10, W, 10); x.fillStyle = '#f4f1e6'; x.fillRect(0, 14, W, 5); x.fillRect(0, H - 19, W, 5);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
  const font = '"Diwan Thuluth","Mishafi","DecoType Naskh","Geeza Pro","Noto Naskh Arabic","Traditional Arabic",serif';
  x.font = `150px ${font}`; x.lineWidth = 9; x.strokeStyle = '#0c1648'; x.lineJoin = 'round';
  const txt = 'بسم الله الرحمن الرحیم  ·  الله نور السماوات والأرض';
  x.strokeText(txt, W / 2, H / 2 + 6, W - 60); x.fillStyle = '#fbf8ee'; x.fillText(txt, W / 2, H / 2 + 6, W - 60);
  const t = tex(c, 1, 1); t.repeat.set(1, 1); t.anisotropy = 8; return t;
}

const TL = new THREE.TextureLoader();
function photo(name, metres, srgb = true) {
  const t = TL.load(`${import.meta.env.BASE_URL}tex/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Back wall of one arcade bay: an open shop below (goods, carpets, copper, a lamp) and a plastered niche with a lattice window above. */
function photoM(name, mU, mV) {
  const t = TL.load(`${import.meta.env.BASE_URL}tex/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(1 / mU, 1 / (mV || mU)); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
export function noiseTex(base, amp, n) {
  const c = canvas(256, 256), x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < n; i++) { const v = Math.random() < 0.5 ? 0 : 255; x.fillStyle = `rgba(${v},${v},${v},${(Math.random() * amp) / 255})`; const r = 1 + Math.random() * 9; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, r, r * (0.4 + Math.random()), Math.random() * 3, 0, TAU); x.fill(); }
  return c;
}
/** A cluster of leaves on a transparent ground; one card of a tree crown. */
function leafTex() {
  const c = canvas(256, 256), x = c.getContext('2d');
  const leaf = (px, py, r, a, col) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(0, -r); x.quadraticCurveTo(r * 0.62, -r * 0.2, 0, r); x.quadraticCurveTo(-r * 0.62, -r * 0.2, 0, -r); x.fill(); x.restore(); };
  for (let i = 0; i < 1500; i++) {
    const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 112, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d, l = 118 + Math.random() * 120 - d * 0.25;
    leaf(px, py, 5 + Math.random() * 5, Math.random() * TAU, `rgb(${l * 0.86 | 0},${l | 0},${l * 0.62 | 0})`);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  // Replace the drawn leaves with photographs of real ones (Poly Haven scan) as soon as the atlas has loaded.
  const img = new Image(); img.src = `${import.meta.env.BASE_URL}tex/leaves.jpg`;
  img.onload = () => {
    const a = canvas(1024, 1024), ax = a.getContext('2d'); ax.drawImage(img, 0, 0, 1024, 1024);
    const d = ax.getImageData(0, 0, 1024, 1024), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const m = Math.max(p[i], p[i + 1], p[i + 2]); p[i + 3] = Math.max(0, Math.min(255, (m - 22) * 14)); p[i] = Math.min(255, p[i] * 1.5); p[i + 1] = Math.min(255, p[i + 1] * 1.5); p[i + 2] = Math.min(255, p[i + 2] * 1.4); }
    ax.putImageData(d, 0, 0);
    const R = [[10, 16, 148, 400], [164, 16, 184, 390], [364, 28, 136, 350], [524, 40, 144, 332], [706, 16, 136, 410], [10, 638, 180, 370], [215, 590, 152, 420], [426, 614, 156, 400]];
    x.clearRect(0, 0, 256, 256); c.width = c.height = 512; x.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 150; i++) {
      const [sx, sy, sw, sh] = R[(Math.random() * R.length) | 0], an = Math.random() * TAU, dd = Math.sqrt(Math.random()) * 205, L = 78 + Math.random() * 40;
      x.save(); x.translate(256 + Math.cos(an) * dd, 256 + Math.sin(an) * dd); x.rotate(an + Math.PI / 2 + (Math.random() - 0.5) * 1.6); x.globalAlpha = 1; x.filter = `brightness(${0.7 + Math.random() * 0.5})`;
      x.drawImage(a, sx, sy, sw, sh, (-L * sw) / sh / 2, -L / 2, (L * sw) / sh, L); x.restore();
    }
    t.needsUpdate = true;
  };
  return t;
}
/** Leafy crown made of many leaf cards with outward normals, so it shades like one soft volume. kind: 'ball' (unit radius) or 'cypress' (7.4 tall). */
export function crownGeo(kind = 'ball', seed = 1) {
  let sd = seed * 7919; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const pos = [], nor = [], uv = [], idx = [], n = (kind === 'ball' ? 72 : 80) * (PHONE ? 0.55 : 1) | 0;
  const prof = (y) => (y < 1.6 ? 0.25 + 0.6 * (y / 1.6) : 0.85 * (1 - ((y - 1.6) / 5.8) ** 1.4)) + 0.05;
  const c = new THREE.Vector3(), nn = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    let size;
    if (kind === 'ball') { const th = R() * TAU, ph = Math.acos(1 - R() * 1.8), r = 0.6 + R() * 0.4; c.set(Math.sin(ph) * Math.cos(th) * r, Math.cos(ph) * r * 0.85, Math.sin(ph) * Math.sin(th) * r); nn.copy(c).normalize(); size = 0.44 + R() * 0.22; }
    else { const y = 0.3 + R() * 6.9, th = R() * TAU, r = prof(y) * 0.8; c.set(Math.cos(th) * r, y, Math.sin(th) * r); nn.set(Math.cos(th), 0.35, Math.sin(th)).normalize(); size = 0.5 + R() * 0.25; }
    u.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(nn).normalize(); v.crossVectors(nn, u); u.addScaledVector(nn, (R() - 0.5) * 0.9).normalize(); v.addScaledVector(nn, (R() - 0.5) * 0.9).normalize();
    const k = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.copy(c).addScaledVector(u, a * size).addScaledVector(v, b * size); pos.push(q.x, q.y, q.z); q.sub(kind === 'ball' ? c.clone().multiplyScalar(0) : new THREE.Vector3(0, q.y, 0)).normalize(); nor.push(q.x, Math.max(q.y, -0.2) + 0.25, q.z); uv.push((a + 1) / 2, (b + 1) / 2); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // dark core so the sky does not show through the middle
  const core = kind === 'ball' ? new THREE.IcosahedronGeometry(0.6, 1) : new THREE.CylinderGeometry(0.12, 0.6, 6.2, 6).translate(0, 3.3, 0);
  const cp = core.toNonIndexed().attributes.position, k0 = pos.length / 3;
  for (let i = 0; i < cp.count; i++) { pos.push(cp.getX(i), cp.getY(i) * (kind === 'ball' ? 0.85 : 1), cp.getZ(i)); nor.push(cp.getX(i) * 0.5, cp.getY(i) * 0.5 - 0.35, cp.getZ(i) * 0.5); uv.push(0.5, 0.5); idx.push(k0 + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** Instanced leafy crowns cast leaf-shaped shadows. */
export const leafy = (m) => { m.customDepthMaterial = M.leafDepth; m.castShadow = true; return m; };
/** Tiling ripple normal map for water. */
function rippleTex() {
  const N = 128, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  for (let o = 0; o < 14; o++) { const fx = ((Math.random() * 7) | 0) + 1, fy = ((Math.random() * 7) | 0) + 1, ph = Math.random() * TAU, am = 1 / (fx + fy); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] += Math.sin((x / N) * fx * TAU + (y / N) * fy * TAU * (o % 2 ? 1 : -1) + ph) * am; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x], l = Math.hypot(dx * 3, dy * 3, 1), i = (y * N + x) * 4; d[i] = (-dx * 3 / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy * 3 / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** Map a flat geometry's UVs to world metres, so tiling textures keep their scale. */
export function worldUV(g, metres) { const p = g.attributes.position, uv = []; for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / metres, p.getZ(i) / metres); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g; }
function shopTex(v) {
  const W = 512, H = 880, c = canvas(W, H), x = c.getContext('2d');
  const mid = H * 0.5;
  // upper storey: cream plaster niche with a wooden lattice window
  x.fillStyle = ['#d9cdb2', '#cfc2a4', '#ddd2ba', '#c9bb9c'][v]; x.fillRect(0, 0, W, mid);
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(90,70,40,${rnd() * 0.06})`; x.fillRect(rnd() * W, rnd() * mid, 3 + rnd() * 8, 2 + rnd() * 5); }
  x.fillStyle = '#4a3320'; const ww = 150, wx = (W - ww) / 2; x.beginPath(); x.moveTo(wx, mid - 60); x.lineTo(wx, mid - 250); x.quadraticCurveTo(W / 2, mid - 360, wx + ww, mid - 250); x.lineTo(wx + ww, mid - 60); x.closePath(); x.fill();
  x.strokeStyle = '#8a6a44'; x.lineWidth = 4; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(wx + (i * ww) / 6, mid - 60); x.lineTo(wx + (i * ww) / 6, mid - 290); x.stroke(); }
  for (let j = 1; j < 7; j++) { x.beginPath(); x.moveTo(wx, mid - 60 - j * 34); x.lineTo(wx + ww, mid - 60 - j * 34); x.stroke(); }
  x.fillStyle = v % 2 ? '#2f7f95' : '#2a5ba8'; x.fillRect(0, mid - 30, W, 26);   // tile dado
  // lower storey: the shop
  const g = x.createLinearGradient(0, mid, 0, H); g.addColorStop(0, '#2a1c12'); g.addColorStop(1, '#5a3d24'); x.fillStyle = g; x.fillRect(0, mid, W, H - mid);
  const cols = [['#8f1d1d', '#1d3f7a', '#c9a24a', '#f0e6d0'], ['#b56a2a', '#d08a3c', '#8a4a1c', '#e8b66a'], ['#1f6f8a', '#2a4fa0', '#e9e2cf', '#3aa0a8'], ['#7a2a4a', '#2a6a4a', '#c8922e', '#efe4c8']][v];
  if (v === 0 || v === 3) {       // carpets hung at the back and rolled at the sides
    for (let k = 0; k < 3; k++) { const cx = 40 + k * 150, cw = 130; x.fillStyle = cols[k % 2]; x.fillRect(cx, mid + 50, cw, 250); x.strokeStyle = cols[2]; x.lineWidth = 8; x.strokeRect(cx + 10, mid + 60, cw - 20, 230);
      x.fillStyle = cols[3]; x.beginPath(); x.moveTo(cx + cw / 2, mid + 110); x.lineTo(cx + cw - 30, mid + 175); x.lineTo(cx + cw / 2, mid + 240); x.lineTo(cx + 30, mid + 175); x.closePath(); x.fill(); }
  } else {                        // shelves of copper, tiles or enamel
    for (let r = 0; r < 4; r++) { x.fillStyle = '#3a2616'; x.fillRect(20, mid + 60 + r * 70, W - 40, 8);
      for (let k = 0; k < 9; k++) { x.fillStyle = cols[(k + r) % 4]; const bx = 40 + k * 50, bw = 26 + rnd() * 14, bh = 30 + rnd() * 24; x.beginPath(); x.ellipse(bx + 14, mid + 60 + r * 70 - bh / 2, bw / 2, bh / 2, 0, 0, TAU); x.fill(); } }
  }
  // counter and goods at the front, hanging lamp
  x.fillStyle = '#6b4a2c'; x.fillRect(0, H - 110, W, 110); x.fillStyle = '#8a6238'; x.fillRect(0, H - 118, W, 12);
  for (let k = 0; k < 7; k++) { x.fillStyle = cols[k % 4]; x.fillRect(20 + k * 70, H - 160, 52, 44); }
  x.fillStyle = '#ffd98a'; x.beginPath(); x.arc(W / 2, mid + 34, 16, 0, TAU); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const M = {};
export function initMaterials() {
  const L = (o) => new THREE.MeshLambertMaterial(o);
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const bn = photo('yellow_brick_nor_gl', 2.2, false);
  M.brick = L({ map: photo('yellow_brick_diff', 2.2), normalMap: bn, color: 0xffffff });
  M.brickDark = L({ map: M.brick.map, normalMap: bn, color: 0xcdbfa8 });
  M.pave = L({ map: paveTex(), normalMap: photo('precast_stone_paving_nor_gl', 3, false) });
  M.grass = L({ map: photo('leafy_grass_diff', 4), color: 0xb9d98a });
  M.stone = L({ color: 0xcfc6b4 });
  M.wood = L({ color: 0x6b4a2c });
  M.woodLight = L({ color: 0x9a7448 });
  M.plaster = L({ color: 0xe6dcc6 });
  M.dark = L({ color: 0x1d1a17 });
  M.gold = S({ color: 0xd9b24a, metalness: 0.8, roughness: 0.35 });
  M.hedge = L({ map: photo('leafy_grass_diff', 1.6), color: 0x6f9a55 });
  M.tileBlue = S({ map: photoM('tile_blue', 3.4), roughness: 0.32 });
  M.tileTurq = S({ map: photoM('tile_turq', 9, 4.5), roughness: 0.28 });
  M.tileCream = S({ map: photoM('tile_cream', 7), roughness: 0.34 });
  M.tileNavy = S({ map: photoM('tile_navy', 4.5), roughness: 0.34 });
  M.tileYellow = S({ map: photoM('tile_panel', 4, 3.1), roughness: 0.38 });
  M.kufic = S({ map: photoM('tile_kufic', 1, 1), roughness: 0.35 });
  M.band = S({ map: bandTex(), roughness: 0.4 });
  M.window = new THREE.MeshLambertMaterial({ color: 0x15110d, emissive: 0xc9843c, emissiveIntensity: 0 });
  M.shops = [0, 1, 2, 3].map((v) => { const t = shopTex(v); return new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffc98a, emissiveIntensity: 0.12 }); });
  // straightened photographs of the real facades, mapped in metres (see tools/warp.py and CREDITS.md)
  const fac = (name, w, h, extra = {}) => { const t = TL.load(`${import.meta.env.BASE_URL}tex/${name}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (w) { t.repeat.set(1 / w, 1 / h); t.offset.set(0.5, 0); } return new THREE.MeshLambertMaterial({ map: t, ...extra }); };
  M.bay = fac('bay', 5.6, 11.2);
  M.bayBack = fac('bay'); M.bayBack.emissiveMap = M.bayBack.map; M.bayBack.emissive = new THREE.Color(0xffc98a); M.bayBack.emissiveIntensity = 0.1; M.shops.push(M.bayBack);
  M.shahPortal = fac('shah_portal', 20, 27.5, { color: new THREE.Color(2.1, 2.1, 2.1) }); M.shahPortal.emissiveMap = M.shahPortal.map; M.shahPortal.emissive = new THREE.Color(0x8090b0); M.shahPortal.emissiveIntensity = 0.25; M.lotfPortal = fac('lotf_portal', 14.6, 11.25);
  M.lotfDome = fac('lotf_dome', 0, 0, { color: new THREE.Color(1.35, 1.3, 1.2) }); M.lotfDrum = fac('lotf_drum');
  for (const m of [M.lotfDome, M.lotfDrum]) m.map.wrapS = THREE.MirroredRepeatWrapping;
  const lt = leafTex();
  M.leaf = new THREE.MeshLambertMaterial({ map: lt, alphaTest: 0.45, side: THREE.DoubleSide, color: new THREE.Color(1.05, 1.12, 0.82) });
  M.leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: 0.45 });
  M.mountain = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  M.ground = S({ map: photo('sand_diff', 7), normalMap: photo('sand_nor', 7, false), roughness: 1, color: new THREE.Color(1.55, 1.42, 1.22) });
  M.asphalt = S({ map: photo('asphalt_diff', 6), normalMap: photo('asphalt_nor', 6, false), roughness: 0.92, color: new THREE.Color(0.8, 0.8, 0.82) });
  M.walk = S({ map: photo('walk_diff', 3.2), normalMap: photo('walk_nor', 3.2, false), roughness: 0.9, color: new THREE.Color(1.25, 1.18, 1.05) });
  { const b = photo('bark_diff', 1); b.repeat.set(2, 2); M.bark = new THREE.MeshLambertMaterial({ map: b, color: new THREE.Color(1.5, 1.35, 1.2) }); }
  M.lamp = new THREE.MeshLambertMaterial({ color: 0x777066, emissive: 0xffd9a0, emissiveIntensity: 0 });
  M.water = S({ color: 0x2c6f7c, roughness: 0.07, metalness: 0.15, transparent: true, opacity: 0.9, normalMap: rippleTex(), normalScale: new THREE.Vector2(0.5, 0.5) });
  return M;
}
/** A flat panel carrying the inscription band, w metres wide, h high, facing +z. */
export function bandPanel(w, h) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv; const reps = Math.max(1, Math.round(w / (h * 8)));
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * reps);
  return g;
}
