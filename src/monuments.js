import * as THREE from 'three';
import { M, archWall, archShape, box, merge, mesh, place, solid, solidIn, lathe, domeProfile, bandPanel, rad, TAU } from './util.js';
import { SQ } from './square.js';
import geo from './geo.json';

// ---------- shared building blocks ----------
/** Pishtaq / iwan: tall rectangular frame around a deep pointed-arch recess. Faces +z, base centre at origin. */
function pishtaq({ w, h, aw, jamb, rise, depth, face = M.tileBlue, inner = M.tileNavy, door = null, band = true, photo = null, dado = 0 }) {
  const g = new THREE.Group();
  if (photo) {
    // the front is a straightened photograph of the real portal; the same photograph on the back wall shows the vault through the arch
    g.add(mesh(archWall(w, h, depth, [{ w: aw, jamb, rise }], 16), [photo, inner]));
    const back = mesh(archWall(aw + 0.6, jamb + rise + 0.3, 0.5, [], 4), [photo, inner]); back.position.z = -depth + 0.5; g.add(back);
    if (dado) for (const s of [-1, 1]) g.add(mesh(box((w - aw) / 2 + 0.1, dado, 0.14, s * (aw / 2 + (w - aw) / 4), 0, 0.02), M.stone));
    return g;
  }
  g.add(mesh(archWall(w, h, depth, [{ w: aw, jamb, rise }], 12), face));
  // back wall of the recess, with an optional doorway
  const backHoles = door ? [{ w: door.w, jamb: door.h * 0.62, rise: door.h * 0.38 }] : [];
  const back = mesh(archWall(aw + 0.4, jamb + rise, 0.5, backHoles, 8), inner); back.position.z = -depth + 0.5; g.add(back);
  if (door) { const dk = mesh(new THREE.PlaneGeometry(door.w, door.h).translate(0, door.h / 2, -depth + 0.06), M.dark, false); g.add(dk); }
  // semi-vault filling the head of the arch (stands in for the muqarnas hood)
  const hood = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI, 0, Math.PI / 2);
  hood.scale(aw / 2, rise, depth * 0.75); hood.rotateY(Math.PI); hood.translate(0, jamb, -depth + 0.5);
  const hoodMat = inner.clone(); hoodMat.side = THREE.BackSide; g.add(mesh(hood, hoodMat, false));
  if (band) {
    // white inscription on dark blue framing the arch: top and both sides
    const t = Math.min(1.6, w * 0.07);
    const top = mesh(bandPanel(aw + 2 * t, t), M.band, false); top.position.set(0, jamb + rise + t * 0.9, 0.03); g.add(top);
    for (const s of [-1, 1]) {
      const side = mesh(bandPanel(jamb + rise, t), M.band, false);
      side.rotation.z = s * Math.PI / 2; side.position.set(s * (aw / 2 + t * 0.6), (jamb + rise) / 2, 0.03); g.add(side);
    }
  }
  return g;
}
/** Surface of revolution carrying an unwrapped photograph: u runs `tiles` times round (mirrored), v follows height. */
function photoRing(profile, mat, tiles = 4) {
  const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), 48);
  const uv = g.attributes.uv, pos = g.attributes.position, y0 = profile[0][1], y1 = profile[profile.length - 1][1];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * tiles, (pos.getY(i) - y0) / (y1 - y0));
  return mesh(g, mat);
}
/** Minaret: tiled tapering shaft, corbelled balcony, lantern and cap. */
function minaret(h, r, mat = M.tileTurq) {
  const b = h * 0.8;
  const shaft = lathe([[r, 0], [r * 0.82, b - 1.2], [r * 1.15, b - 0.6], [r * 1.6, b], [r * 1.6, b + 0.25]], 14);
  const rail = lathe([[r * 1.55, b + 0.25], [r * 1.55, b + 1.3], [r * 1.45, b + 1.3], [r * 1.45, b + 0.25]], 14);
  const lantern = lathe([[r * 0.62, b + 0.25], [r * 0.58, h * 0.93], [r * 0.8, h * 0.94], [r * 0.8, h * 0.95]], 12);
  const cap = place(lathe(domeProfile(r * 0.72, h * 0.05, 1.08, 8), 12), 0, h * 0.95, 0);
  const fin = lathe([[0.12, h], [0.3, h + 0.5], [0.08, h + 1.0], [0.2, h + 1.4], [0.001, h + 2.2]], 6);
  for (const geo of [shaft, lantern]) { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 18, p.getY(i)); }   // one mirrored 18 m period round the shaft, height in metres
  const g = new THREE.Group();
  g.add(mesh(merge([shaft, lantern]), mat), mesh(rail, M.woodLight), mesh(cap, M.tileTurq), mesh(fin, M.gold, false));
  return g;
}
function dome({ r, drumH, domeH, bulge, mat, drumMat = M.tileNavy, windows = 0, y = 0, photo = null }) {
  const g = new THREE.Group();
  const circ = TAU * r;
  const drum = lathe([[r * 0.98, 0], [r * 0.98, drumH]], 32, Math.round(circ / 3), drumH / 3);
  g.add(mesh(drum, drumMat));
  // inscription ring round the drum
  const rh = drumH * 0.42, reps = Math.max(2, Math.round(circ / (rh * 2.25)));   // square-kufic panels, as on the real drums
  const ring = lathe([[r, drumH * 0.52], [r, drumH * 0.94]], 32, reps % 2 ? reps + 1 : reps, 1);
  if (photo) g.add(photoRing([[r * 1.005, drumH - photo.strip], [r * 1.005, drumH]], photo.drum)); else g.add(mesh(ring, M.kufic, false));
  if (windows) {
    const ws = [];
    for (let i = 0; i < windows; i++) { const a = (i / windows) * TAU; ws.push(place(new THREE.ShapeGeometry(archShape(r * 0.2, drumH * 0.3, drumH * 0.16), 5), 0, drumH * 0.14, r * 0.985, 0).rotateY(a)); }
    g.add(mesh(merge(ws), M.window, false));
  }
  const d = place(lathe(domeProfile(r, domeH, bulge, 20), 32, Math.round(circ / 6), 3), 0, drumH, 0);
  if (photo) { const pd = photoRing(domeProfile(r, domeH, bulge, 28), photo.dome); pd.position.y = drumH; g.add(pd); } else g.add(mesh(d, mat));
  const top = drumH + domeH;
  g.add(mesh(lathe([[0.25, top - 0.3], [0.6, top + 0.6], [0.15, top + 1.3], [0.4, top + 1.9], [0.001, top + 3.2]], 8), M.gold, false));
  g.position.y = y;
  return g;
}
/** Two-storey tile-faced bay for mosque courtyards. Faces +z. */
function tileBay(w, h) {
  return archWall(w, h, 0.7, [{ w: w * 0.68, jamb: h * 0.2, rise: h * 0.16 }, { w: w * 0.68, jamb: h * 0.17, rise: h * 0.15, y: h * 0.5 }], 6).translate(0, 0, 0.75);
}

// ---------- Shah (Imam) Mosque ----------
export function buildShahMosque(scene) {
  const { S } = SQ;
  // The mosque proper is turned to the qibla: 43 degrees off the square's axis (measured from the map).
  const F = { x: -28.9, z: 329.8, rot: rad(-42.5) };
  const L = new THREE.Group(); L.position.set(F.x, 0, F.z); L.rotation.y = F.rot; scene.add(L);
  const CX = 37.5, CZ = 27.5, HW = 12; // courtyard half sizes (75 x 55 m from the map), wing height
  const masses = [];
  const mass = (x0, x1, z0, z1, h = HW) => { masses.push(box(x1 - x0, h, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2)); solidIn(F, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2); };
  for (const s of [-1, 1]) {
    const a = (p, q) => (s < 0 ? [-q, -p] : [p, q]);
    mass(...a(CX, 72), -CZ, -8.5); mass(...a(CX + 8, 72), -8.5, 8.5); mass(...a(CX, 72), 8.5, 12.5);
    mass(...a(66, 72), 12.5, 62.5); mass(...a(CX, 42), 12.5, 18); mass(...a(CX, 42), 22, 62.5); mass(...a(CX, 72), 62.5, 68);
    mass(...a(10, CX), CZ, 68);
  }
  mass(-10, 10, 36, 68, 20);
  mass(7, 72, -42, -CZ); mass(-CX, -9, -40, -CZ);
  L.add(mesh(merge(masses), M.brickDark));

  // courtyard paving, ablution pool, madrasa gardens
  const court = mesh(new THREE.PlaneGeometry(2 * CX, 2 * CZ).rotateX(-Math.PI / 2), M.stone, false); court.position.y = 0.03; L.add(court);
  L.add(mesh(merge([box(13, 0.5, 0.6, 0, 0, -6.2), box(13, 0.5, 0.6, 0, 0, 6.2), box(0.6, 0.5, 13, -6.2, 0, 0), box(0.6, 0.5, 13, 6.2, 0, 0)]), M.stone));
  const pool = mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), M.water, false); pool.position.y = 0.36; L.add(pool);
  solidIn(F, 0, 0, 6.6, 6.6);
  for (const s of [-1, 1]) { const gdn = mesh(new THREE.PlaneGeometry(24, 50).rotateX(-Math.PI / 2), M.grass, false); gdn.position.set(s * 54, 0.04, 37.5); L.add(gdn); }

  // courtyard arcades (two storeys, tile faced) on all four sides, leaving room for the four iwans
  const bays = [], backs = [];
  const row = (x0, z0, dx, dz, len, n, rot) => { const w = len / n; for (let i = 0; i < n; i++) { bays.push(place(tileBay(w, HW), 0, 0, 0, rot).translate(x0 + dx * w * (i + 0.5), 0, z0 + dz * w * (i + 0.5))); backs.push(place(new THREE.PlaneGeometry(w, HW).translate(0, HW / 2, 0.08), 0, 0, 0, rot).translate(x0 + dx * w * (i + 0.5), 0, z0 + dz * w * (i + 0.5))); } };
  for (const s of [-1, 1]) {
    row(s > 0 ? 9.5 : -CX, -CZ, 1, 0, CX - 9.5, 5, 0);                 // north side (entrance iwan in the middle)
    row(s > 0 ? 11 : -CX, CZ, 1, 0, CX - 11, 5, Math.PI);              // qibla side
    row(s * CX, -CZ, 0, 1, CZ - 8.5, 3, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    row(s * CX, 8.5, 0, 1, CZ - 8.5, 3, s > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  L.add(mesh(merge(bays), M.tileBlue));
  L.add(mesh(merge(backs), new THREE.MeshLambertMaterial({ color: 0x0e1a3c }), false));

  // four iwans
  const north = pishtaq({ w: 19, h: 22, aw: 12, jamb: 9, rise: 6.5, depth: 12, door: { w: 6, h: 9 } }); north.position.set(0, 0, -CZ); L.add(north);
  const qibla = pishtaq({ w: 22, h: 33, aw: 14, jamb: 15, rise: 9, depth: 8.5, door: { w: 7, h: 13 } }); qibla.rotation.y = Math.PI; qibla.position.set(0, 0, CZ); L.add(qibla);
  for (const s of [-1, 1]) {
    const iw = pishtaq({ w: 17, h: 24, aw: 11, jamb: 10, rise: 7, depth: 8 }); iw.rotation.y = -s * Math.PI / 2; iw.position.set(s * CX, 0, 0); L.add(iw);
    const sd = dome({ r: 7.5, drumH: 4, domeH: 9, bulge: 1.04, mat: M.tileTurq, y: HW }); sd.position.set(s * 52, HW, 0); L.add(sd);
    // sanctuary minarets flanking the qibla iwan: 48 m
    const mn = minaret(48, 2.1); mn.position.set(s * 12.6, 0, CZ + 2.5); L.add(mn);
    solidIn(F, s * 12.6, CZ + 2.5, 2.2, 2.2);
  }
  // main dome: outer shell 52 m above the ground, about 25 m across
  const main = dome({ r: 12.8, drumH: 11, domeH: 21, bulge: 1.07, mat: M.tileTurq, windows: 8, y: 20 }); main.position.set(0, 20, 50); L.add(main);

  // ----- entrance portal on the square (square frame, facing north) -----
  const P = new THREE.Group(); scene.add(P);
  const pz = S + 10; // portal face, set back in a forecourt
  const portal = pishtaq({ w: 20, h: 27.5, aw: 14.2, jamb: 16.2, rise: 7.4, depth: 10, inner: M.tileBlue, photo: M.shahPortal, dado: 1.5 });   // arch measured off the photograph
  portal.rotation.y = Math.PI; portal.position.set(0, 0, pz); P.add(portal);
  for (const s of [-1, 1]) { solid(s * 8.55, pz + 5, 1.45, 5); solid(s * 4.65, pz + 9.75, 2.45, 0.4); }
  for (const s of [-1, 1]) {
    // portal minarets: 42 m in Persian sources (33.5 m in English Wikipedia)
    const mn = minaret(42, 1.75); mn.position.set(s * 8.4, 0, pz + 1.8); P.add(mn);
    // splayed forecourt wings, two storeys of tiled niches
    const x0 = s * 17, z0 = S, x1 = s * 10, z1 = pz;          // from the arcade corner back to the portal
    const ex = s > 0 ? x1 - x0 : x0 - x1, ez = s > 0 ? z1 - z0 : z0 - z1;
    const len = Math.hypot(ex, ez), ang = Math.atan2(-ez, ex), dz = pz - S;
    const wing = mesh(archWall(len, 14, 1.2, [{ w: len * 0.5, jamb: 3, rise: 2.4 }, { w: len * 0.5, jamb: 2.6, rise: 2.2, y: 7 }], 6), M.tileBlue);
    wing.position.set(s * 13.5, 0, S + dz / 2); wing.rotation.y = ang; P.add(wing);
    const bk = mesh(box(len, 14, 1), M.tileNavy, false); bk.position.copy(wing.position); bk.rotation.y = ang; bk.translateZ(-1.7); P.add(bk);
    solid(s * 13.5, S + dz / 2, len / 2, 1.2, wing.rotation.y);
  }
  // forecourt basin
  const basin = mesh(lathe([[1.9, 0], [1.9, 0.55], [1.6, 0.55], [1.6, 0.4], [0.001, 0.4]], 8), M.stone); basin.position.set(0, 0, S + 3); P.add(basin);
  solid(0, S + 3, 1.9, 1.9);

  // vestibule: the passage that bends from the portal (square axis) to the north iwan (qibla axis)
  const A = [0, pz + 10], B = [F.x + -41 * Math.sin(F.rot), F.z + -41 * Math.cos(F.rot)];
  const vx = B[0] - A[0], vz = B[1] - A[1], vl = Math.hypot(vx, vz), va = Math.atan2(vx, vz);
  const vest = new THREE.Group(); vest.position.set((A[0] + B[0]) / 2, 0, (A[1] + B[1]) / 2); vest.rotation.y = va; P.add(vest);
  vest.add(mesh(merge([box(1, 9, vl + 6, -4, 0, 0), box(1, 9, vl + 6, 4, 0, 0), box(9, 0.6, vl + 6, 0, 9, 0)]), M.tileNavy));
  const vf = { x: vest.position.x, z: vest.position.z, rot: va };
  solidIn(vf, -4.3, 0, 0.8, vl / 2 + 3); solidIn(vf, 4.3, 0, 0.8, vl / 2 + 3);
  const vfloor = mesh(new THREE.PlaneGeometry(8, vl + 6).rotateX(-Math.PI / 2), M.stone, false); vfloor.position.y = 0.03; vest.add(vfloor);
  return { frame: F };
}

// ---------- Sheikh Lotfollah Mosque ----------
export function buildLotfollah(scene) {
  const { W } = SQ;
  const g = new THREE.Group(); scene.add(g);
  const pzc = 61.5;             // portal axis; the dome sits 6.5 m south of it
  const DC = { x: 107, z: 68, rot: rad(-48.7) };
  // body from the mapped footprint
  const sh = new THREE.Shape(geo.lotfollah.map(([x, z]) => new THREE.Vector2(x, -z)));
  const body = new THREE.ExtrudeGeometry(sh, { depth: 11, bevelEnabled: false }); body.rotateX(-Math.PI / 2);
  g.add(mesh(body, M.brickDark));
  // square chamber (19 m inside, about 23 m outside), turned to the qibla
  const ch = new THREE.Group(); ch.position.set(DC.x, 0, DC.z); ch.rotation.y = DC.rot; g.add(ch);
  ch.add(mesh(box(23, 14, 23), M.brick));
  // octagonal zone of transition, then drum with 16 windows, then the low cream dome: 32 m to the top
  const oct = new THREE.CylinderGeometry(11.9, 12.4, 2.5, 8); oct.translate(0, 15.25, 0); oct.rotateY(TAU / 16); ch.add(mesh(oct, M.brick));
  ch.add(dome({ r: 11, drumH: 5.5, domeH: 10, bulge: 1.0, mat: M.tileCream, drumMat: M.tileNavy, windows: 16, y: 16.5, photo: { dome: M.lotfDome, drum: M.lotfDrum, strip: 1.67 } }));
  solidIn(DC, 0, 0, 11.8, 11.8);
  solid(98, 62, 11, 14);
  // portal: recessed in the arcade, raised on four steps
  const steps = []; for (let i = 0; i < 4; i++) steps.push(box(2.4 - i * 0.45, 0.17, 15, W + 1.2 + (2.4 - i * 0.45) / 2 + i * 0.45, i * 0.17, pzc));
  g.add(mesh(merge(steps), M.stone));
  const portal = pishtaq({ w: 14.6, h: 11.25, aw: 6.75, jamb: 6.45, rise: 3.2, depth: 4.5, inner: M.tileBlue, photo: M.lotfPortal });   // proportions measured off a frontal photograph
  portal.rotation.y = -Math.PI / 2; portal.position.set(W + 3.2, 0.68, pzc); g.add(portal);
  // flanking wall panels joining the portal to the arcade
  for (const s of [-1, 1]) { const p = mesh(archWall(4, SQ.H, 0.9, [{ w: 2.4, jamb: 2.4, rise: 1.4 }, { w: 2.4, jamb: 2, rise: 1.3, y: 6.1 }], 5), M.brick); p.rotation.y = -Math.PI / 2; p.position.set(W + 0.2, 0, pzc + s * 8.5 + (s > 0 ? 1 : -1)); g.add(p); }
  solid(W + 7, pzc, 4, 10.5);
  return { domeCentre: DC };
}

// ---------- Ali Qapu ----------
export const ALI_QAPU_HEIGHT = 36; // sources: 48 m (most), 38 m, 34 m "above the square". See NOTES.md.
export function buildAliQapu(scene) {
  const { W } = SQ;
  const g = new THREE.Group(); g.position.set(-W + 3, 0, 64); g.rotation.y = Math.PI / 2; scene.add(g); // local +z faces the square
  const TW = 28, TD = 16, BASE = 13.5, COL = 11;
  // gate block under the terrace: central gateway and two storeys of side arches
  g.add(mesh(archWall(TW, BASE, TD, [
    { w: 5.2, jamb: 5.2, rise: 2.8 },
    { x: -9.3, w: 4, jamb: 2.6, rise: 1.7 }, { x: 9.3, w: 4, jamb: 2.6, rise: 1.7 },
    { x: -9.3, w: 4, jamb: 2.2, rise: 1.6, y: 6.6 }, { x: 9.3, w: 4, jamb: 2.2, rise: 1.6, y: 6.6 },
    { x: -4.9, w: 2.4, jamb: 2, rise: 1.2, y: 8.4 }, { x: 4.9, w: 2.4, jamb: 2, rise: 1.2, y: 8.4 },
  ], 6), M.brick));
  const inner = mesh(box(TW - 1, BASE - 0.5, TD - 3, 0, 0, -TD / 2 - 1), M.dark, false); g.add(inner);
  // terrace (talar): 18 slender wooden columns in three rows of six, flat timber roof
  const cols = [];
  const col = lathe([[0.42, 0], [0.42, 0.5], [0.27, 0.9], [0.23, COL - 1.6], [0.33, COL - 1.2], [0.62, COL - 0.2], [0.62, COL]], 8);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) cols.push(place(col.clone(), -TW / 2 + 1.4 + c * ((TW - 2.8) / 5), BASE, -1.3 - r * ((TD - 2.6) / 2)));
  g.add(mesh(merge(cols), M.wood));
  g.add(mesh(merge([box(TW + 2.4, 0.5, TD + 1.6, 0, BASE + COL, -TD / 2 + 0.6), box(TW + 1.2, 1.0, TD + 0.6, 0, BASE + COL + 0.5, -TD / 2 + 0.4)]), M.woodLight));
  g.add(mesh(box(TW, 0.9, 0.25, 0, BASE, -0.15), M.wood));                                   // balustrade
  const basin = mesh(lathe([[2.2, 0], [2.2, 0.4], [1.9, 0.4], [1.9, 0.25], [0.001, 0.25]], 10), M.gold); basin.position.set(0, BASE, -TD / 2); g.add(basin);
  // rear tower: six floors in all, music room at the top
  const RW = 21, RD = 19, RH = ALI_QAPU_HEIGHT;
  const holes = [];
  for (const y of [BASE + 1.2, BASE + 7, BASE + 12.6, BASE + 17.4]) for (const x of [-6.6, 0, 6.6]) if (y + 4.6 < RH - 0.8) holes.push({ x, y, w: 3.6, jamb: 2.2, rise: 1.6 });
  const tower = mesh(archWall(RW, RH, 1.0, holes, 6), M.brick); tower.position.z = -TD; g.add(tower);
  g.add(mesh(box(RW, RH, RD - 1, 0, 0, -TD - 1 - (RD - 1) / 2), M.brick));
  const tb = mesh(box(RW - 1, RH - BASE, 0.2, 0, BASE, -TD - 0.9), M.window, false); g.add(tb);
  g.add(mesh(box(RW + 0.8, 0.6, RD + 0.8, 0, RH, -TD - RD / 2), M.woodLight));
  // tile spandrel strip over the gateway
  const strip = mesh(new THREE.PlaneGeometry(TW, 1.6), M.tileBlue, false); strip.position.set(0, BASE - 1.1, 0.04); g.add(strip);
  solid(-W - 5, 64, 8, TW / 2); solid(-W - 23, 64, RD / 2 + 1, RW / 2);
}

// ---------- Qeysarieh bazaar gate ----------
export const QEYSARIEH_HEIGHT = 17; // not found in any source; needs a photo
export function buildQeysarieh(scene) {
  const { N } = SQ;
  const g = new THREE.Group(); g.position.set(-2, 0, N); scene.add(g); // faces +z (south, into the square)
  const H = QEYSARIEH_HEIGHT;
  // frame at the facade line
  g.add(mesh(archWall(26, H, 1.6, [{ w: 19, jamb: 8.2, rise: 6.2 }], 14), M.tileBlue));
  // semi-octagonal recess behind it (mapped: 21.6 m wide at the mouth, 12 m deep, 8.3 m back wall)
  const seg = (x0, z0, x1, z1, mat, doorW) => {
    const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
    const m = mesh(archWall(len, H, 0.6, [{ w: doorW, jamb: 3.4, rise: 2 }, { w: doorW, jamb: 2.4, rise: 1.8, y: 7.4 }], 6), mat);
    m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); m.rotation.y = a; g.add(m);
    const b = mesh(box(len, H, 0.4), M.dark, false); b.position.copy(m.position); b.rotation.y = a; b.translateZ(-0.9); g.add(b);
  };
  seg(-10.8, -1.6, -10.8, -6.5, M.plaster, 2.6); seg(-10.8, -6.5, -4.15, -13, M.plaster, 3.2);
  seg(-4.15, -13, 4.15, -13, M.plaster, 4.2);
  seg(4.15, -13, 10.8, -6.5, M.plaster, 3.2); seg(10.8, -6.5, 10.8, -1.6, M.plaster, 2.6);
  const hood = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI, 0, Math.PI / 2); hood.scale(10.8, 6.5, 12); hood.rotateY(Math.PI); hood.translate(0, H - 6.6, -1.6);
  const hm = M.plaster.clone(); hm.side = THREE.BackSide; g.add(mesh(hood, hm, false));
  // flanking galleries on the upper floor
  for (const s of [-1, 1]) g.add(mesh(box(1.5, H, 12, s * 12.2, 0, -7.6), M.brick));
  solid(-2, N - 14, 13, 1.5); solid(-2 - 12.5, N - 7, 1.6, 7); solid(-2 + 12.5, N - 7, 1.6, 7);
}
