import * as THREE from 'three';
import { lowSolid, crownGeo, leafy, worldUV, M, archWall, box, merge, mesh, place, solid, lathe, rad } from './util.js';
import geo from './geo.json';

// Naqsh-e Jahan, inside the arcade fronts: 520 m x 160 m (see NOTES.md for the source disagreement).
export const SQ = { W: 80, N: -262, S: 258, BAY: 5.6, H1: 5.6, H: 11.2, DEPTH: 12 };

function bayGeometry() {
  // openings measured off the photograph that is mapped onto the front (M.bay): shop arch below, balconied niche above
  const { BAY, H } = SQ;
  const wall = archWall(BAY, H, 0.9, [
    { w: 4.3, jamb: 2.8, rise: 1.47, y: 0 },
    { w: 4.2, jamb: 2.76, rise: 1.68, y: 6.2 },
  ], 8);
  return { wall, trim: box(BAY, 0.5, 1.1, 0, H, -0.45) };
}

function sideBays(list, x0, z0, dx, dz, n, rot, skip) {
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * SQ.BAY;
    const x = x0 + dx * t, z = z0 + dz * t;
    if (skip(x, z)) continue;
    list.push({ x, z, rot });
  }
}

export function buildSquare(scene) {
  const g = new THREE.Group();
  const { W, N, S, BAY, H, H1, DEPTH } = SQ;

  // ground
  const paving = mesh(new THREE.PlaneGeometry(2 * W + 60, S - N + 60).rotateX(-Math.PI / 2), M.pave, false);
  paving.geometry.attributes.uv.array.forEach((v, i, a) => (a[i] = v * (i % 2 ? S - N + 60 : 2 * W + 60)));
  paving.position.set(0, 0, (N + S) / 2);
  g.add(paving);

  // lawns and hedges from the mapped layout
  const lawnG = [], hedgeG = [];
  for (const poly of geo.lawns) {
    const sh = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    let per = 0, longest = 0;
    for (let i = 0; i < poly.length - 1; i++) { const d = Math.hypot(poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1]); per += d; longest = Math.max(longest, d); }
    const area = Math.abs(THREE.ShapeUtils.area(sh.getPoints()));
    if (area / longest < 5) {
      const e = new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: false }); e.rotateX(-Math.PI / 2); hedgeG.push(e);
    } else {
      const s = new THREE.ShapeGeometry(sh); s.rotateX(-Math.PI / 2); s.translate(0, 0.05, 0); lawnG.push(s);
    }
  }
  g.add(mesh(merge(lawnG), M.grass, false));
  const hedges = mesh(merge(hedgeG), M.hedge); g.add(hedges);

  // central pool (mapped: about 80 x 29.5 m)
  const xs = geo.pool.map((p) => p[0]), zs = geo.pool.map((p) => p[1]);
  const px = (Math.min(...xs) + Math.max(...xs)) / 2, pz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const pw = 29.5, pl = 80;
  const rim = merge([box(pw + 1.6, 0.45, 0.8, px, 0, pz - pl / 2), box(pw + 1.6, 0.45, 0.8, px, 0, pz + pl / 2), box(0.8, 0.45, pl, px - pw / 2, 0, pz), box(0.8, 0.45, pl, px + pw / 2, 0, pz)]);
  g.add(mesh(rim, M.stone));
  const water = mesh(worldUV(new THREE.PlaneGeometry(pw, pl).rotateX(-Math.PI / 2), 7), M.water, false);
  water.position.set(px, 0.32, pz); g.add(water);
  lowSolid(px, pz, pw / 2 + 0.4, pl / 2 + 0.4);
  // fountain jets
  const jets = [];
  for (let i = 0; i < 9; i++) jets.push(place(new THREE.ConeGeometry(0.12, 2.6, 6, 1, true), px, 1.6, pz - 32 + i * 8));
  const jetMat = new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.4, depthWrite: false });
  const jetMesh = new THREE.Mesh(merge(jets), jetMat); g.add(jetMesh);

  // arcades: two storeys of pointed arches all round, with gaps for the four monuments
  const bays = [];
  const nLong = Math.round((S - N) / BAY), nShort = Math.round((2 * W) / BAY);
  const shortScale = (2 * W) / (nShort * BAY);
  sideBays(bays, -W, N, 0, 1, nLong, Math.PI / 2, (x, z) => (z > 46 && z < 82) || (z > -210 && z < -190.5));           // west, gap = Ali Qapu
  sideBays(bays, W, N, 0, 1, nLong, -Math.PI / 2, (x, z) => (z > 52 && z < 72) || (z > -210 && z < -190.5));           // east, gap = Sheikh Lotfollah portal
  sideBays(bays, -W, N, shortScale, 0, nShort, 0, (x) => Math.abs(x + 2) < 14);          // north, gap = Qeysarieh
  sideBays(bays, -W, S, shortScale, 0, nShort, Math.PI, (x) => Math.abs(x) < 17);        // south, gap = Shah Mosque portal
  const bg = bayGeometry();
  const inst = new THREE.InstancedMesh(bg.wall, [M.bay, M.brick], bays.length);
  const trim = new THREE.InstancedMesh(bg.trim, M.brick, bays.length);
  const backG = new THREE.PlaneGeometry(BAY, H); backG.translate(0, H / 2, -1.05);
  const backs = new THREE.InstancedMesh(backG, M.bayBack, bays.length);
  const d = new THREE.Object3D();
  bays.forEach((b, i) => { d.position.set(b.x, 0, b.z); d.rotation.y = b.rot; d.updateMatrix(); inst.setMatrixAt(i, d.matrix); trim.setMatrixAt(i, d.matrix); backs.setMatrixAt(i, d.matrix); });
  inst.castShadow = inst.receiveShadow = true; trim.castShadow = true; backs.receiveShadow = true;
  g.add(inst, trim, backs);

  // roofs / building mass behind the arcade fronts + collision
  const roofs = [];
  const run = (x0, x1, z0, z1) => {
    roofs.push(box(Math.abs(x1 - x0), H - 0.2, Math.abs(z1 - z0), (x0 + x1) / 2, 0, (z0 + z1) / 2));
    lowSolid((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2 + 0.6, Math.abs(z1 - z0) / 2 + 0.6);
  };
  const b0 = 1.2; // facade thickness in front of the mass
  run(-W - DEPTH, -W - b0, N - DEPTH, -210); run(-W - DEPTH, -W - b0, -190.5, 46); run(-W - DEPTH, -W - b0, 82, S + DEPTH);
  run(W + b0, W + DEPTH, N - DEPTH, -210); run(W + b0, W + DEPTH, -190.5, 52); run(W + b0, W + DEPTH, 72, S + DEPTH);
  run(-W, -16, N - DEPTH, N - b0); run(12, W, N - DEPTH, N - b0);
  run(-W, -17, S + b0, S + DEPTH); run(17, W, S + b0, S + DEPTH);
  g.add(mesh(merge(roofs), M.brickDark));

  // polo goal posts (stone, a pair at each end)
  const post = lathe([[0.42, 0], [0.4, 0.2], [0.33, 1.9], [0.38, 2.0], [0.3, 2.25], [0.001, 2.4]], 10);
  const posts = [];
  for (const z of [N + 30, S - 30]) for (const x of [-3.7, 3.7]) { posts.push(place(post.clone(), x, 0, z)); lowSolid(x, z, 0.45, 0.45); }
  g.add(mesh(merge(posts), M.stone));

  // lamp posts along the lawns
  const lampPole = merge([box(0.14, 4.2, 0.14), box(0.9, 0.08, 0.08, 0, 4.1, 0)]);
  const lampHead = merge([place(new THREE.SphereGeometry(0.22, 8, 6), -0.42, 3.95, 0), place(new THREE.SphereGeometry(0.22, 8, 6), 0.42, 3.95, 0)]);
  const spots = [];
  for (let z = N + 20; z < S - 10; z += 26) for (const x of [-47, 47]) spots.push([x, z]);
  const poles = new THREE.InstancedMesh(lampPole, M.dark, spots.length), heads = new THREE.InstancedMesh(lampHead, M.lamp, spots.length);
  spots.forEach(([x, z], i) => { d.position.set(x, 0, z); d.rotation.y = 0; d.updateMatrix(); poles.setMatrixAt(i, d.matrix); heads.setMatrixAt(i, d.matrix); });
  g.add(poles, heads);

  // trees: clipped round-headed trees along the walks, cypresses near the monuments
  const crown = crownGeo('ball', 3);
  const cyp = crownGeo('cypress', 5);
  const trunkG = new THREE.CylinderGeometry(0.13, 0.2, 2.4, 6).translate(0, 1.2, 0);
  const rounds = [], cyps = [];
  for (let z = N + 33; z < S - 12; z += 13) for (const x of [-66, 66]) { if (Math.abs(z - 62) < 22 || Math.abs(z + 200) < 13) continue; rounds.push([x, z]); }
  for (let x = -52; x <= 52; x += 13) { if (Math.abs(x) > 12) { rounds.push([x, N + 16]); rounds.push([x, S - 16]); } }
  for (const [x, z] of [[-24, S - 6], [24, S - 6], [-66, 40], [-66, 88], [66, 46], [66, 78], [-20, N + 6], [16, N + 6]]) cyps.push([x, z]);
  const trunks = new THREE.InstancedMesh(trunkG, M.bark, rounds.length + cyps.length), crowns = new THREE.InstancedMesh(crown, M.leaf, rounds.length), cypM = new THREE.InstancedMesh(cyp, M.leaf, cyps.length);
  const col = new THREE.Color();
  rounds.forEach(([x, z], i) => { const sc = 1.9 + ((i * 37) % 10) / 14; d.rotation.y = i; d.scale.setScalar(1); d.position.set(x, 0, z); d.updateMatrix(); trunks.setMatrixAt(i, d.matrix);
    d.scale.setScalar(sc); d.position.set(x, 2.3 + sc * 0.6, z); d.updateMatrix(); crowns.setMatrixAt(i, d.matrix); crowns.setColorAt(i, col.setHSL(0.27 + ((i * 13) % 7) / 120, 0.45, 0.24 + ((i * 5) % 6) / 70)); lowSolid(x, z, 0.25, 0.25); });
  cyps.forEach(([x, z], i) => { d.scale.setScalar(1); d.position.set(x, -1.6, z); d.updateMatrix(); trunks.setMatrixAt(rounds.length + i, d.matrix);
    d.scale.set(1.25, 1.5, 1.25); d.position.set(x, 0.4, z); d.updateMatrix(); cypM.setMatrixAt(i, d.matrix); cypM.setColorAt(i, col.setHSL(0.31, 0.4, 0.16 + (i % 3) / 50)); lowSolid(x, z, 0.6, 0.6); });
  d.scale.setScalar(1);
  for (const m of [trunks, crowns, cypM]) { m.castShadow = true; m.receiveShadow = true; g.add(m); } leafy(crowns); leafy(cypM);

  scene.add(g);
  return { water, jetMesh, jetMat };
}

/** Wide ground and distant mountains (Kuh-e Soffeh lies to the south of the city). */
export function buildSurroundings(scene) {
  // Two hazy ranges; colour comes from the sky each frame (see sky.js), darker toward the ridge line.
  const ridge = (R, base, amp, seed, shade) => {
    const n = 420, pos = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, south = Math.max(0, Math.cos(a - rad(11)));
      let f = 0; for (let o = 1; o <= 5; o++) f += Math.abs(Math.sin(a * o * 3.1 * seed + o * o)) / o;
      const h = base + amp * (0.25 + south ** 2) * (0.35 + f * 0.42);
      pos.push(Math.sin(a) * R, -20, Math.cos(a) * R, Math.sin(a) * R, h, Math.cos(a) * R); col.push(1, 1, 1, shade, shade, shade * 1.03);
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); mg.setIndex(idx);
    const m = new THREE.Mesh(mg, M.mountain); m.frustumCulled = false; scene.add(m);
  };
  ridge(5600, 120, 620, 1, 0.62); ridge(5000, 60, 330, 1.7, 0.78);
}
