import * as THREE from 'three';
import { M, mesh, box, archWall, solidIn, rad } from './util.js';

// Zayandeh Rud with Si-o-se-pol and Khaju, placed from OpenStreetMap footprints (see NOTES.md).
// The river bed is 6 m below street level; both bridge decks are at street level.
const DEPTH = 6;
export const SIO = { x: -1193, z: 1260, rot: rad(72), L: 294, W: 13.75, N: 33 };
export const KHAJU = { x: 100, z: 2383, rot: -Math.PI / 2, L: 133, W: 12, N: 23 };
const PTS = [[-4426, 209], [-1478, 1167], [-1193, 1260], [-908, 1353], [-560, 1600], [-340, 1950], [-200, 2260], [-60, 2365], [100, 2383], [350, 2383], [900, 2330], [4500, 2000]];
const halfWidth = (x) => (x < -908 ? 140 : x < -60 ? 140 - (80 * (x + 908)) / 848 : x < 350 ? 60 : Math.min(110, 60 + (x - 350) * 0.09));
const curve = new THREE.CatmullRomCurve3(PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
const SAMPLES = curve.getSpacedPoints(420).map((p) => ({ x: p.x, z: p.z, hw: halfWidth(p.x) }));

const local = (f, x, z) => { const c = Math.cos(f.rot), s = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; return [dx * c - dz * s, dx * s + dz * c]; };
/** True where the player may not stand: in the river and not on a bridge deck. */
export function inRiver(x, z) {
  if (z < 150) return false;
  for (const b of [SIO, KHAJU]) { const [lx, lz] = local(b, x, z); if (Math.abs(lx) < b.L / 2 + 12 && Math.abs(lz) < b.W / 2) return false; }
  let best = 1e9, hw = 0;
  for (const s of SAMPLES) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; hw = s.hw; } }
  return Math.sqrt(best) < hw + 0.8;
}

/** True within m metres of the river's edge (or in it). */
export function nearRiver(x, z, m) {
  let best = 1e9, hw = 0;
  for (const s of SAMPLES) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; hw = s.hw; } }
  return Math.sqrt(best) < hw + m;
}

function ribbon(a, b, ya, yb) {
  const pos = [], idx = [], uv = [];
  a.forEach((p, i) => { pos.push(p[0], ya, p[1], b[i][0], yb, b[i][1]); uv.push(i * 4, 0, i * 4, 1); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildRiver(scene) {
  const N = [], S = [], Ni = [], Si = [];
  SAMPLES.forEach((s, i) => {
    const a = SAMPLES[Math.max(0, i - 1)], b = SAMPLES[Math.min(SAMPLES.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
    N.push([s.x + tz * s.hw, s.z - tx * s.hw]); S.push([s.x - tz * s.hw, s.z + tx * s.hw]);
    Ni.push([s.x + tz * (s.hw - 7), s.z - tx * (s.hw - 7)]); Si.push([s.x - tz * (s.hw - 7), s.z + tx * (s.hw - 7)]);
  });
  // the city ground, split in two by the river
  const gm = new THREE.MeshLambertMaterial({ color: 0xa39a86 });
  const half = (edge, corners) => { const sh = new THREE.Shape([...edge, ...corners].map(([x, z]) => new THREE.Vector2(x, -z))); const g = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2); const m = mesh(g, gm, false); m.position.y = -0.05; m.receiveShadow = true; scene.add(m); };
  half(N, [[4600, -4600], [-4600, -4600]]); half(S, [[4600, 4600], [-4600, 4600]]);
  const bankM = new THREE.MeshLambertMaterial({ color: 0xb9ae98, side: THREE.DoubleSide });
  scene.add(mesh(ribbon(N, Ni, -0.05, -DEPTH), bankM, false), mesh(ribbon(S, Si, -0.05, -DEPTH), bankM, false));
  const water = mesh(ribbon(N, S, -DEPTH + 1.2, -DEPTH + 1.2), M.water, false); water.material.side = THREE.DoubleSide; scene.add(water);
  const bed = mesh(ribbon(N, S, -DEPTH, -DEPTH), new THREE.MeshLambertMaterial({ color: 0x6f6a58, side: THREE.DoubleSide }), false); scene.add(bed);
  // riverside trees and a stone kerb line
  const crown = new THREE.IcosahedronGeometry(1, 1), trunk = new THREE.CylinderGeometry(0.2, 0.3, 4, 6).translate(0, 2, 0);
  const spots = []; SAMPLES.forEach((s, i) => { if (i % 2 || Math.abs(s.x) > 2300) return; for (const e of [N, S]) { const o = e === N ? -1 : 1, k = 10 + (i % 3) * 5; spots.push([e[i][0], e[i][1] + o * k]); } });
  const ok = spots.filter(([x, z]) => [SIO, KHAJU].every((b) => { const [lx, lz] = local(b, x, z); return Math.abs(lz) > 22 || Math.abs(lx) > b.L / 2 + 60; }));
  const cr = new THREE.InstancedMesh(crown, M.leaf, ok.length), tr = new THREE.InstancedMesh(trunk, M.wood, ok.length), d = new THREE.Object3D(), col = new THREE.Color();
  ok.forEach(([x, z], i) => { d.position.set(x, 0, z); d.scale.setScalar(1); d.updateMatrix(); tr.setMatrixAt(i, d.matrix); const sc = 3 + (i % 5) * 0.5; d.position.y = 4 + sc * 0.5; d.scale.set(sc, sc * 1.15, sc); d.rotation.y = i; d.updateMatrix(); cr.setMatrixAt(i, d.matrix); cr.setColorAt(i, col.setHSL(0.26 + (i % 7) / 110, 0.42, 0.22 + (i % 4) / 60)); });
  cr.castShadow = tr.castShadow = true; scene.add(cr, tr);
  buildSio(scene); buildKhaju(scene);
}

function frame(scene, f) { const g = new THREE.Group(); g.position.set(f.x, 0, f.z); g.rotation.y = f.rot; scene.add(g); return g; }
const side = (g, geo, mat, z, flip) => { const m = mesh(geo, mat); m.position.z = z; if (flip) m.rotation.y = Math.PI; g.add(m); return m; };

/** Si-o-se-pol: 33 arches below, a walled roadway above with an arcaded gallery on each side. */
function buildSio(scene) {
  const { L, W, N } = SIO, g = frame(scene, SIO), pitch = L / N, UH = 5.4, GW = 2.3;
  const low = [], up = [], inner = [];
  for (let i = 0; i < N; i++) {
    const x = -L / 2 + pitch * (i + 0.5);
    low.push({ x, w: 5.6, jamb: 2.7, rise: 2.3 });
    for (const o of [-pitch / 4, pitch / 4]) up.push({ x: x + o, y: 0.9, w: 2.5, jamb: 2.0, rise: 1.3 });
    inner.push({ x, w: 3.2, jamb: 2.4, rise: 1.5 });
  }
  const lower = mesh(archWall(L, DEPTH, W, low, 6), M.brick); lower.position.set(0, -DEPTH, W / 2); g.add(lower);
  const deck = mesh(box(L + 24, 0.3, W), M.pave, false); deck.position.y = -0.14; deck.receiveShadow = true; g.add(deck);
  const outer = archWall(L, UH, 0.7, up, 5), inn = archWall(L, UH, 0.6, inner, 5);
  for (const s of [1, -1]) {
    side(g, outer, M.brick, s * (W / 2), s < 0); side(g, inn, M.brick, s * (W / 2 - GW), s > 0);
    const roof = mesh(box(L, 0.35, GW + 0.3), M.brick); roof.position.set(0, UH + 0.17, s * (W / 2 - GW / 2)); g.add(roof);
    const glow = mesh(new THREE.PlaneGeometry(L, UH - 0.9), M.window, false); glow.position.set(0, 0.9 + (UH - 0.9) / 2, s * (W / 2 - GW / 2)); glow.material.side = THREE.DoubleSide; g.add(glow);
    solidIn(SIO, 0, s * (W / 2 - GW / 2), L / 2, GW / 2);
    for (const e of [-1, 1]) { const t = mesh(box(4.5, UH + 2.2, GW + 0.9), M.brick); t.position.set(e * (L / 2 + 1.2), (UH + 2.2) / 2, s * (W / 2 - GW / 2)); g.add(t); solidIn(SIO, e * (L / 2 + 1.2), s * (W / 2 - GW / 2), 2.25, GW / 2 + 0.45); }
  }
}

/** Khaju: 23 bays, two storeys, an octagonal pavilion in the middle and stepped sluices on the downstream side. */
function buildKhaju(scene) {
  const { L, W, N } = KHAJU, g = frame(scene, KHAJU), pitch = L / N, UH = 6.2, GW = 2.2;
  const low = [], up = [];
  for (let i = 0; i < N; i++) { const x = -L / 2 + pitch * (i + 0.5); low.push({ x, w: 3.2, jamb: 2.6, rise: 1.7 }); if (Math.abs(x) > 9) up.push({ x, y: 0.5, w: 3.9, jamb: 3.0, rise: 1.9 }); }
  const lower = mesh(archWall(L, DEPTH, W, low, 6), M.brick); lower.position.set(0, -DEPTH, W / 2); g.add(lower);
  const deck = mesh(box(L + 24, 0.3, W), M.pave, false); deck.position.y = -0.14; deck.receiveShadow = true; g.add(deck);
  const wall = archWall(L, UH, 0.7, up, 5);
  for (const s of [1, -1]) {
    side(g, wall, M.brick, s * (W / 2), s < 0); side(g, wall, M.brick, s * (W / 2 - GW), s > 0);
    const band = mesh(box(L, 0.55, 0.12), M.tileBlue, false); band.position.set(0, UH - 0.45, s * (W / 2 + 0.07)); g.add(band);
    const roof = mesh(box(L, 0.35, GW + 0.4), M.brick); roof.position.set(0, UH + 0.17, s * (W / 2 - GW / 2)); g.add(roof);
    const glow = mesh(new THREE.PlaneGeometry(L, UH - 0.5), M.window, false); glow.position.set(0, 0.5 + (UH - 0.5) / 2, s * (W / 2 - GW / 2)); glow.material.side = THREE.DoubleSide; g.add(glow);
    for (const e of [-1, 1]) solidIn(KHAJU, e * (L / 4 + 5), s * (W / 2 - GW / 2), L / 4 - 5, GW / 2);
    // central pavilion: half an octagon standing out from the bridge, two storeys above the deck
    const PH = 11.5, out = 5.2, fw = 8.4, cw = out * Math.SQRT2;
    const face = (w) => archWall(w, PH + DEPTH, 0.7, [{ w: w * 0.42, jamb: 2.6, rise: 1.6, y: 0.4 }, { w: w * 0.62, jamb: 3.0, rise: 2.0, y: DEPTH + 0.5 }, { w: w * 0.62, jamb: 2.4, rise: 1.8, y: DEPTH + 6.4 }], 6);
    const P = new THREE.Group(); P.position.set(0, -DEPTH, s * (W / 2)); if (s < 0) P.rotation.y = Math.PI; g.add(P);
    const f0 = mesh(face(fw), M.brick); f0.position.z = out; P.add(f0);
    for (const e of [-1, 1]) { const c = mesh(face(cw), M.brick); c.position.set(e * (fw / 2 + out / 2), 0, out / 2); c.rotation.y = e * Math.PI / 4; P.add(c); }
    const sh = new THREE.Shape([[-fw / 2 - out, 0], [-fw / 2, out], [fw / 2, out], [fw / 2 + out, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const [y, m] of [[DEPTH - 0.1, M.pave], [DEPTH + 5.8, M.brick], [DEPTH + PH, M.brick]]) { const fl = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }).rotateX(Math.PI / 2), m); fl.position.y = y + 0.3; P.add(fl); }
    for (const yy of [DEPTH + 5.2, DEPTH + PH - 0.7]) { const tb = mesh(box(fw, 0.6, 0.12), M.tileYellow, false); tb.position.set(0, yy, out + 0.07); P.add(tb); }
    const pg = mesh(new THREE.PlaneGeometry(fw + out, PH - 0.6), M.window, false); pg.position.set(0, DEPTH + PH / 2, 0.4); pg.material.side = THREE.DoubleSide; P.add(pg);
    // end pavilions
    for (const e of [-1, 1]) { const t = mesh(archWall(7.5, UH + 2.6, 0.7, [{ w: 3.6, jamb: 3.2, rise: 2, y: 0.5 }], 6), M.brick); t.position.set(e * (L / 2 + 3.2), 0, s * (W / 2 + 0.9)); if (s < 0) t.rotation.y = Math.PI; g.add(t);
      const tm = mesh(box(7.5, UH + 2.6, GW + 0.6), M.brick); tm.position.set(e * (L / 2 + 3.2), (UH + 2.6) / 2, s * (W / 2 - GW / 2 + 0.1)); g.add(tm); solidIn(KHAJU, e * (L / 2 + 3.2), s * (W / 2 - GW / 2), 3.75, GW / 2 + 0.6); }
  }
  // stepped stone platform on the downstream (east) face, where people sit by the sluices
  for (let k = 0; k < 5; k++) { const st = mesh(box(L, 0.6, 1.6), M.stone); st.position.set(0, -DEPTH + 0.9 + k * 0.6, -W / 2 - 8.2 + k * 1.6); g.add(st); }
}
