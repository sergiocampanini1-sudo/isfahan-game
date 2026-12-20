import * as THREE from 'three';
import { M, mesh, solid, crownGeo, leafy, noiseTex, tex } from './util.js';
import { SQ } from './square.js';
import { nearRiver, SIO, KHAJU } from './river.js';
import geo from './geo.json';

// The city around the monuments: mapped streets near the square, Chahar Bagh avenue down to Si-o-se-pol,
// a road to Khaju, and low brick-and-plaster houses filling the blocks (houses are generic, not mapped).
const CELL = 6.5, blocked = new Set();
const key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
const block = (x, z, r) => { for (let a = x - r; a <= x + r; a += CELL) for (let b = z - r; b <= z + r; b += CELL) blocked.add(key(a, b)); };
const free = (x, z, hw, hd) => { for (let a = x - hw; a <= x + hw + 0.01; a += CELL / 2) for (let b = z - hd; b <= z + hd + 0.01; b += CELL / 2) if (blocked.has(key(a, b))) return false; return true; };

// One storey of house front, two bays wide (12 m x 3.3 m); the shader repeats it to fit each house, so windows keep their real size.
function facade() {
  const mk = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; return c; };
  const c = mk(), e = mk(), x = c.getContext('2d'), y = e.getContext('2d');
  const draw = (bg) => {
  if (bg) { for (let i = 0; i < 4; i++) x.drawImage(bg, i * 256, 0, 256, 256); x.fillStyle = 'rgba(232,214,180,0.5)'; x.fillRect(0, 0, 1024, 256); } else { x.fillStyle = '#ddd0b6'; x.fillRect(0, 0, 1024, 256); } y.fillStyle = '#000'; y.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 2600; i++) { const d = Math.random() < 0.5; x.fillStyle = d ? `rgba(70,52,30,${Math.random() * 0.06})` : `rgba(255,250,235,${Math.random() * 0.07})`; x.fillRect(Math.random() * 1024, Math.random() * 256, 3 + Math.random() * 26, 2 + Math.random() * 7); }
  for (let i = 0; i < 26; i++) { const sx = Math.random() * 1024, g = x.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, 'rgba(60,45,28,0.16)'); g.addColorStop(1, 'rgba(60,45,28,0)'); x.fillStyle = g; x.fillRect(sx, 14, 5 + Math.random() * 14, 120 + Math.random() * 80); }
  // string course at the floor line, brick-coloured
  x.fillStyle = '#b08a62'; x.fillRect(0, 0, 1024, 14); x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, 14, 1024, 5);
  for (let i = 0; i < 1024; i += 22) { x.fillStyle = 'rgba(60,35,15,0.35)'; x.fillRect(i, 0, 2, 14); }
  const win = (wx, wy, w, h, kind, lit) => {
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(wx - 9, wy - 9, w + 22, h + 24);                       // shadow of the reveal
    x.fillStyle = '#efe6d2'; x.fillRect(wx - 11, wy - 12, w + 22, h + 22);                                // plaster frame
    x.fillStyle = '#6a4a2c'; x.fillRect(wx - 4, wy - 4, w + 8, h + 8);                                    // timber frame
    const g = x.createLinearGradient(wx, wy, wx + w, wy + h); g.addColorStop(0, '#31434f'); g.addColorStop(0.5, '#1b262e'); g.addColorStop(1, '#3d5563'); x.fillStyle = g; x.fillRect(wx, wy, w, h);
    x.fillStyle = 'rgba(255,255,255,0.10)'; x.beginPath(); x.moveTo(wx, wy + h * 0.7); x.lineTo(wx + w * 0.6, wy); x.lineTo(wx + w * 0.85, wy); x.lineTo(wx, wy + h); x.fill();
    x.fillStyle = '#6a4a2c'; x.fillRect(wx + w / 2 - 3, wy, 6, h); if (kind) x.fillRect(wx, wy + h * 0.33, w, 5);
    x.fillStyle = '#c9bca2'; x.fillRect(wx - 16, wy + h + 6, w + 32, 9); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(wx - 16, wy + h + 15, w + 32, 4);   // sill
    if (kind === 2) { x.strokeStyle = '#2c2c2c'; x.lineWidth = 3; for (let i = 0; i <= w + 20; i += 12) { x.beginPath(); x.moveTo(wx - 10 + i, wy + h * 0.5); x.lineTo(wx - 10 + i, wy + h + 6); x.stroke(); } x.strokeRect(wx - 10, wy + h * 0.5, w + 20, h * 0.5 + 6); }
    if (lit) { y.fillStyle = '#ffbe6e'; y.fillRect(wx, wy, w, h); y.fillStyle = '#000'; y.fillRect(wx + w / 2 - 3, wy, 6, h); }
  };
  win(86, 78, 100, 118, 1, 1); win(330, 78, 100, 118, 2, 0); win(598, 78, 100, 118, 1, 0); win(842, 78, 100, 118, 0, 1);
  x.fillStyle = '#9a9a96'; x.fillRect(470, 150, 54, 40); x.fillStyle = '#6e6e6a'; for (let i = 0; i < 5; i++) x.fillRect(474, 156 + i * 7, 46, 3);                     // a cooler on a bracket
  };
  draw(null);
  const t = new THREE.CanvasTexture(c), g = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  for (const k of [t, g]) k.wrapS = k.wrapT = THREE.RepeatWrapping;
  const im = new Image(); im.src = `${import.meta.env.BASE_URL}tex/plaster_diff.jpg`; im.onload = () => { draw(im); t.needsUpdate = g.needsUpdate = true; };
  return [t, g];
}

function strip(out, pts, w, y) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.5) continue;
    const nx = (-(bz - az) / l) * w / 2, nz = ((bx - ax) / l) * w / 2, ex = ((bx - ax) / l) * w * 0.35, ez = ((bz - az) / l) * w * 0.35;
    const k = out.pos.length / 3;
    out.pos.push(ax + nx - ex, y, az + nz - ez, ax - nx - ex, y, az - nz - ez, bx + nx + ex, y, bz + nz + ez, bx - nx + ex, y, bz - nz + ez);
    out.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    for (let d = 0; d <= l; d += 5) block(ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l, w / 2 + 3);
  }
}
const toMesh = (o, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); { const uv = []; for (let i = 0; i < o.pos.length; i += 3) uv.push(o.pos[i], o.pos[i + 2]); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); } g.setIndex(o.idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; };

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
  scene.add(toMesh(asphalt, M.asphalt), toMesh(walk, M.walk), toMesh(chan, M.water));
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
  wallM.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    #ifdef USE_INSTANCING
      float sw = abs(normal.x) > 0.5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
      vMapUv = vec2(uv.x * max(1.0, floor(sw / 12.0 + 0.5)) + floor(instanceMatrix[3].x) * 0.5, uv.y * max(1.0, floor(length(instanceMatrix[1].xyz) / 3.3 + 0.5)));
      vEmissiveMapUv = vMapUv;
    #endif`); };
  const H = [], domes = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let z = -640; z < 2290; z += 24) for (let x = -1380; x < 520; x += 24) {
    const w = 16 + rnd() * 7, d = 16 + rnd() * 7, h = rnd() < 0.55 ? 3.6 + rnd() : 6.6 + rnd() * 1.6, cx = x + 12 + (rnd() - 0.5) * 3, cz = z + 12 + (rnd() - 0.5) * 3, pick = rnd();
    if (pick < 0.09 || !free(cx, cz, w / 2 + 1, d / 2 + 1) || nearRiver(cx, cz, 26)) {
      // a big house does not fit here: try small ones in the four corners of the plot, so streets stay lined with buildings
      let n = 0;
      if (pick >= 0.09) for (const [qx, qz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { const sw = 8 + rnd() * 3, sd = 8 + rnd() * 3, px = x + 12 + qx, pz = z + 12 + qz; if (free(px, pz, sw / 2 + 0.3, sd / 2 + 0.3) && !nearRiver(px, pz, 22)) { H.push([px, pz, sw, sd, rnd() < 0.6 ? 3.5 + rnd() * 0.6 : 6.7 + rnd(), rnd()]); solid(px, pz, sw / 2, sd / 2); n++; } }
      if (!n && pick < 0.5 && free(cx, cz, 1, 1) && !nearRiver(cx, cz, 8)) tr.push([cx, cz, 0.9 + rnd() * 0.5]); continue; }
    H.push([cx, cz, w, d, h, rnd()]); solid(cx, cz, w / 2, d / 2);
    if (rnd() < 0.12) domes.push([cx, h, cz, Math.min(w, d) * 0.3]);
  }
  const bg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const hm = new THREE.InstancedMesh(bg, [wallM, wallM, roofM, roofM, wallM, wallM], H.length), o = new THREE.Object3D(), col = new THREE.Color();
  H.forEach(([x, z, w, d, h, t], i) => { o.position.set(x, 0, z); o.scale.set(w, h, d); o.updateMatrix(); hm.setMatrixAt(i, o.matrix); hm.setColorAt(i, col.setHSL(0.09 + t * 0.03, 0.25 + t * 0.2, 0.62 + t * 0.2)); });
  hm.receiveShadow = true; hm.castShadow = true; scene.add(hm);
  // cornice round each roof, and the evaporative coolers and water tanks that sit on Isfahan's roofs
  const capM = new THREE.MeshLambertMaterial({ color: 0xb79a78 }), cap = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), capM, H.length);
  const kit = [];
  H.forEach(([x, z, w, d, h, t], i) => { o.position.set(x, h + 0.22, z); o.scale.set(w + 0.5, 0.5, d + 0.5); o.updateMatrix(); cap.setMatrixAt(i, o.matrix); if (t < 0.75) kit.push([x + (t - 0.4) * w * 0.7, h + 0.95, z + (0.4 - t) * d * 0.6, t]); if (t > 0.3) kit.push([x - (t - 0.6) * w * 0.6, h + 1.0, z + (t - 0.5) * d * 0.7, -t]); });
  scene.add(cap);
  const kitM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), kit.length);
  kit.forEach(([x, y, z, t], i) => { o.position.set(x, y, z); if (t > 0) { o.scale.set(1.1, 1.0, 1.1); col.setHex(0x9aa3a6); } else { o.scale.set(1.5, 1.1, 1.0); col.setHex(0xd9d6cc); } o.rotation.y = t * 9; o.updateMatrix(); kitM.setMatrixAt(i, o.matrix); kitM.setColorAt(i, col); });
  o.rotation.y = 0; scene.add(kitM);
  const dm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), roofM, domes.length);
  domes.forEach(([x, y, z, r], i) => { o.position.set(x, y, z); o.scale.set(r, r * 0.85, r); o.updateMatrix(); dm.setMatrixAt(i, o.matrix); }); scene.add(dm);
  const crown = crownGeo('ball', 11), trunk = new THREE.CylinderGeometry(0.16, 0.24, 3.4, 5).translate(0, 1.7, 0);
  const cm = new THREE.InstancedMesh(crown, M.leaf, tr.length), tm = new THREE.InstancedMesh(trunk, M.bark, tr.length);
  tr.forEach(([x, z, s], i) => { o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = i; o.updateMatrix(); tm.setMatrixAt(i, o.matrix); o.position.y = 3.4 * s + 1.6 * s; o.scale.set(2.6 * s, 3 * s, 2.6 * s); o.updateMatrix(); cm.setMatrixAt(i, o.matrix); cm.setColorAt(i, col.setHSL(0.25 + (i % 9) / 130, 0.42, 0.2 + (i % 5) / 55)); });
  o.rotation.y = 0; leafy(cm); scene.add(cm, tm);
  return { houses: H.length, trees: tr.length };
}
