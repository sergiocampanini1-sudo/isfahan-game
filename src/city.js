import * as THREE from 'three';
import { M, mesh, solid } from './util.js';
import { SQ } from './square.js';
import { nearRiver, SIO, KHAJU } from './river.js';
import geo from './geo.json';

// The city around the monuments: mapped streets near the square, Chahar Bagh avenue down to Si-o-se-pol,
// a road to Khaju, and low brick-and-plaster houses filling the blocks (houses are generic, not mapped).
const CELL = 6.5, blocked = new Set();
const key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
const block = (x, z, r) => { for (let a = x - r; a <= x + r; a += CELL) for (let b = z - r; b <= z + r; b += CELL) blocked.add(key(a, b)); };
const free = (x, z, hw, hd) => { for (let a = x - hw; a <= x + hw + 0.01; a += CELL / 2) for (let b = z - hd; b <= z + hd + 0.01; b += CELL / 2) if (blocked.has(key(a, b))) return false; return true; };

function facade() {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = 256; return c; };
  const c = mk(), e = mk(), x = c.getContext('2d'), y = e.getContext('2d');
  x.fillStyle = '#d8cbb0'; x.fillRect(0, 0, 256, 256); y.fillStyle = '#000'; y.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${90 + Math.random() * 60},${70 + Math.random() * 50},40,${Math.random() * 0.07})`; x.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 14, 2 + Math.random() * 5); }
  x.fillStyle = '#b9a988'; x.fillRect(0, 0, 256, 10); x.fillRect(0, 124, 256, 6); x.fillStyle = '#a8977a'; x.fillRect(0, 236, 256, 20);
  const win = (wx, wy, w, h, lit) => { x.fillStyle = '#5a4026'; x.beginPath(); x.moveTo(wx - 3, wy + h); x.lineTo(wx - 3, wy + 10); x.quadraticCurveTo(wx + w / 2, wy - 14, wx + w + 3, wy + 10); x.lineTo(wx + w + 3, wy + h); x.fill();
    x.fillStyle = '#22323c'; x.beginPath(); x.moveTo(wx, wy + h - 3); x.lineTo(wx, wy + 11); x.quadraticCurveTo(wx + w / 2, wy - 8, wx + w, wy + 11); x.lineTo(wx + w, wy + h - 3); x.fill();
    x.strokeStyle = '#6b4e30'; x.lineWidth = 2; x.beginPath(); x.moveTo(wx + w / 2, wy); x.lineTo(wx + w / 2, wy + h); x.moveTo(wx, wy + h / 2); x.lineTo(wx + w, wy + h / 2); x.stroke();
    if (lit) { y.fillStyle = '#ffc070'; y.fillRect(wx, wy + 6, w, h - 9); } };
  [[28, 36, 1], [108, 36, 0], [188, 36, 1], [28, 156, 0], [188, 156, 1]].forEach(([a, b, l]) => win(a, b, 40, 62, l));
  x.fillStyle = '#4a3220'; x.fillRect(106, 150, 44, 86); x.fillStyle = '#2f7f95'; x.fillRect(102, 144, 52, 6);
  const t = new THREE.CanvasTexture(c), g = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return [t, g];
}

function strip(out, pts, w, y) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.5) continue;
    const nx = (-(bz - az) / l) * w / 2, nz = ((bx - ax) / l) * w / 2, ex = ((bx - ax) / l) * w * 0.35, ez = ((bz - az) / l) * w * 0.35;
    const k = out.pos.length / 3;
    out.pos.push(ax + nx - ex, y, az + nz - ez, ax - nx - ex, y, az - nz - ez, bx + nx + ex, y, bz + nz + ez, bx - nx + ex, y, bz - nz + ez);
    out.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    for (let d = 0; d <= l; d += 5) block(ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l, w / 2 + 5);
  }
}
const toMesh = (o, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setIndex(o.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; };

export const AVENUE = [[-623, -497], [-719, -200], [-901, 359], [-1152, 1132]];
export function buildCity(scene) {
  const { W, N, S } = SQ;
  const asphalt = { pos: [], idx: [] }, walk = { pos: [], idx: [] };
  const inSquare = (x, z) => Math.abs(x) < W + 14 && z > N - 14 && z < S + 110;
  const WIDTH = { secondary: 12, tertiary: 9, residential: 6, service: 4.5, pedestrian: 5, footway: 2.6 };
  for (const r of geo.roads) { const p = r.p.filter(([x, z]) => !inSquare(x, z)); if (p.length > 1) strip(r.t === 'footway' || r.t === 'pedestrian' ? walk : asphalt, p, WIDTH[r.t] || 5, r.t === 'footway' ? 0.03 : 0.02); }
  // main routes: out of the two street gates, Chahar Bagh to Si-o-se-pol, and the road south to Khaju
  strip(asphalt, [[-W - 10, -200], [-719, -200]], 10, 0.04); strip(asphalt, [[W + 10, -200], [150, -200], [150, 2296], [112, 2302]], 10, 0.04);
  for (const s of [-1, 1]) strip(asphalt, AVENUE.map(([x, z]) => [x + s * 0.951 * 13, z + s * 0.309 * 13]), 9, 0.04);
  strip(walk, AVENUE, 15, 0.05);
  const chan = { pos: [], idx: [] }; strip(chan, AVENUE, 1.6, 0.09);
  scene.add(toMesh(asphalt, new THREE.MeshLambertMaterial({ color: 0x47474a })), toMesh(walk, new THREE.MeshLambertMaterial({ color: 0xcbbfa6 })), toMesh(chan, M.water));
  // keep the monuments, river and bridge approaches clear
  for (let z = N - 30; z < S + 130; z += 6) for (let x = -W - 30; x <= W + 60; x += 6) blocked.add(key(x, z));
  for (const b of [SIO, KHAJU]) for (let t = -b.L / 2 - 70; t <= b.L / 2 + 70; t += 5) block(b.x + Math.cos(b.rot) * t, b.z - Math.sin(b.rot) * t, 24);
  // avenue trees: two rows of plane trees along the central walk
  const tr = [];
  for (let i = 0; i < AVENUE.length - 1; i++) { const [ax, az] = AVENUE[i], [bx, bz] = AVENUE[i + 1], l = Math.hypot(bx - ax, bz - az); for (let d = 6; d < l; d += 13) for (const s of [-1, 1]) tr.push([ax + ((bx - ax) * d) / l + s * 0.951 * 5.6, az + ((bz - az) * d) / l + s * 0.309 * 5.6, 1.5]); }
  // houses
  const [ft, fg] = facade();
  const wallM = new THREE.MeshLambertMaterial({ map: ft, emissiveMap: fg, emissive: 0xffb060, emissiveIntensity: 0 }), roofM = new THREE.MeshLambertMaterial({ color: 0xc9bda2 });
  M.house = wallM;
  const H = [], domes = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let z = -640; z < 2290; z += 24) for (let x = -1380; x < 520; x += 24) {
    const w = 12 + rnd() * 9, d = 12 + rnd() * 9, h = rnd() < 0.55 ? 3.6 + rnd() : 6.6 + rnd() * 1.6, cx = x + 12 + (rnd() - 0.5) * 3, cz = z + 12 + (rnd() - 0.5) * 3, pick = rnd();
    if (pick < 0.16 || !free(cx, cz, w / 2 + 1, d / 2 + 1) || nearRiver(cx, cz, 26)) { if (pick < 0.5 && free(cx, cz, 1, 1) && !nearRiver(cx, cz, 8)) tr.push([cx, cz, 0.9 + rnd() * 0.5]); continue; }
    H.push([cx, cz, w, d, h, rnd()]); solid(cx, cz, w / 2, d / 2);
    if (rnd() < 0.12) domes.push([cx, h, cz, Math.min(w, d) * 0.3]);
  }
  const bg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const hm = new THREE.InstancedMesh(bg, [wallM, wallM, roofM, roofM, wallM, wallM], H.length), o = new THREE.Object3D(), col = new THREE.Color();
  H.forEach(([x, z, w, d, h, t], i) => { o.position.set(x, 0, z); o.scale.set(w, h, d); o.updateMatrix(); hm.setMatrixAt(i, o.matrix); hm.setColorAt(i, col.setHSL(0.09 + t * 0.03, 0.25 + t * 0.2, 0.62 + t * 0.2)); });
  hm.receiveShadow = true; scene.add(hm);
  const dm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), roofM, domes.length);
  domes.forEach(([x, y, z, r], i) => { o.position.set(x, y, z); o.scale.set(r, r * 0.85, r); o.updateMatrix(); dm.setMatrixAt(i, o.matrix); }); scene.add(dm);
  const crown = new THREE.IcosahedronGeometry(1, 0), trunk = new THREE.CylinderGeometry(0.16, 0.24, 3.4, 5).translate(0, 1.7, 0);
  const cm = new THREE.InstancedMesh(crown, M.leaf, tr.length), tm = new THREE.InstancedMesh(trunk, M.wood, tr.length);
  tr.forEach(([x, z, s], i) => { o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = i; o.updateMatrix(); tm.setMatrixAt(i, o.matrix); o.position.y = 3.4 * s + 1.6 * s; o.scale.set(2.6 * s, 3 * s, 2.6 * s); o.updateMatrix(); cm.setMatrixAt(i, o.matrix); cm.setColorAt(i, col.setHSL(0.25 + (i % 9) / 130, 0.42, 0.2 + (i % 5) / 55)); });
  o.rotation.y = 0; cm.castShadow = true; scene.add(cm, tm);
  return { houses: H.length, trees: tr.length };
}
