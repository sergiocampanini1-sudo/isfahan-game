import * as THREE from 'three';
import { collide, blocked, M, mesh, box } from './util.js';
import { animals, playAnimal } from './animals.js';
import { people, spawnPerson, playPerson } from './people.js';
import { inRiver } from './river.js';

// Everything the player does: walking and jumping, riding, driving, talking, collecting.
const NAMES = { chador: ['Maryam', 'Zahra', 'Fatemeh'], manto: ['Shirin', 'Leila', 'Nasrin', 'Parisa'], shopkeeper: ['Agha Reza', 'Agha Hassan', 'Agha Karim'], student: ['Ali', 'Dariush', 'Mehdi'], oldman: ['Haj Mahmoud'], cleric: ['Haj Agha'], boy: ['Amir'], girl: ['Sara'] };
const LINES = {
  chador: [['Hello! The square is lovely today, isn\'t it?', 'سلام! میدان امروز خیلی قشنگ است، نه؟'], ['They say Isfahan is half the world.', 'می‌گویند اصفهان نصف جهان است.'], ['The dome of Sheikh Lotfollah changes colour through the day.', 'گنبد شیخ لطف‌الله در طول روز رنگ عوض می‌کند.']],
  manto: [['Hi! Are you a traveller?', 'سلام! شما مسافر هستید؟'], ['You should see Si-o-se-pol at night.', 'باید سی‌وسه‌پل را در شب ببینید.'], ['The carriage horses wait on the west side. You can ride one.', 'اسب‌های درشکه سمت غرب میدان هستند.']],
  shopkeeper: [['Welcome! Please, come and look.', 'خوش آمدید! بفرمایید.'], ['The best saffron in Isfahan, I promise.', 'بهترین زعفران اصفهان را داریم.'], ['Would you like some tea?', 'چای میل دارید؟']],
  student: [['I study architecture. I come here to draw.', 'من معماری می‌خوانم. برای طراحی به اینجا می‌آیم.'], ['There is an old Paykan outside the west gate. The key is in it.', 'یک پیکان قدیمی بیرون درِ غربی است.'], ['Khaju Bridge is the best place to sit in the evening.', 'پل خواجو بهترین جا برای نشستنِ عصر است.']],
  oldman: [['I have walked this square for seventy years.', 'هفتاد سال است در این میدان قدم می‌زنم.'], ['In the old days they played polo here. The stone goal posts are still standing.', 'قدیم‌ها اینجا چوگان بازی می‌کردند.']],
  cleric: [['Peace be upon you.', 'سلام علیکم.'], ['This mosque took many years to build.', 'ساختن این مسجد سال‌ها طول کشید.']],
  boy: [['Race you to the fountain!', 'تا فواره مسابقه بدهیم!']], girl: [['Hello! Did you see the cats?', 'سلام! گربه‌ها را دیدی؟']],
};
const TILES = [[0, -120], [60, 200], [-60, -240], [0, 240], [-20, 318], [-1193, 1260], [100, 2383], [-901, 359], [-300, -200], [150, 1200], [72, 61.5], [-70, 64]];

function buildCar(color) {
  const g = new THREE.Group(), W = 1.6;
  const prof = [[-2.15, 0.3], [2.15, 0.3], [2.15, 0.62], [2.1, 0.88], [0.86, 0.97], [0.36, 1.41], [-0.96, 1.39], [-1.36, 0.95], [-2.13, 0.92], [-2.15, 0.6]];
  const body = new THREE.ExtrudeGeometry(new THREE.Shape(prof.map(([x, y]) => new THREE.Vector2(x, y))), { depth: W, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
  body.rotateY(-Math.PI / 2); body.translate(W / 2, 0, 0);
  g.add(mesh(body, new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.35 })));
  const glass = new THREE.MeshStandardMaterial({ color: 0x18242c, roughness: 0.1, metalness: 0.6, side: THREE.DoubleSide });
  const win = (pts) => { const s = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))); s.rotateY(-Math.PI / 2); return s; };
  for (const sx of [-1, 1]) for (const pts of [[[-0.9, 1.0], [-0.8, 1.33], [-0.34, 1.35], [-0.34, 1.0]], [[-0.26, 1.0], [-0.26, 1.35], [0.3, 1.36], [0.66, 1.0]]]) { const m = mesh(win(pts), glass, false); m.position.x = sx * (W / 2 + 0.045); g.add(m); }
  const quad = (z0, y0, z1, y1, n) => { const q = new THREE.BufferGeometry(), w = 0.66; q.setAttribute('position', new THREE.Float32BufferAttribute([-w, y0 + n, z0, w, y0 + n, z0, w, y1 + n, z1, -w, y1 + n, z1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.computeVertexNormals(); return mesh(q, glass, false); };
  g.add(quad(0.9, 0.99, 0.4, 1.4, 0.035), quad(-1.4, 0.97, -1.0, 1.38, 0.035));
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dadc, roughness: 0.2, metalness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: 0x111112, roughness: 0.8 });
  for (const z of [2.22, -2.22]) { const b = mesh(box(W + 0.1, 0.11, 0.12), chrome); b.position.set(0, 0.4, z); g.add(b); }
  const grille = mesh(box(0.9, 0.2, 0.05), dark, false); grille.position.set(0, 0.62, 2.2); g.add(grille);
  for (const sx of [-1, 1]) {
    const hl = mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 14).rotateX(Math.PI / 2), M.lamp, false); hl.position.set(sx * 0.6, 0.72, 2.2); g.add(hl);
    const tl = mesh(box(0.26, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: 0xb01818, emissive: 0x700808 }), false); tl.position.set(sx * 0.58, 0.7, -2.2); g.add(tl);
  }
  const tyre = new THREE.CylinderGeometry(0.31, 0.31, 0.2, 16).rotateZ(Math.PI / 2), hub = new THREE.CylinderGeometry(0.17, 0.17, 0.215, 12).rotateZ(Math.PI / 2), arch = new THREE.CircleGeometry(0.39, 18).rotateY(Math.PI / 2);
  const wheels = [];
  for (const z of [1.28, -1.25]) for (const sx of [-1, 1]) {
    const w = new THREE.Group(); w.add(mesh(tyre, dark), mesh(hub, chrome, false)); w.position.set(sx * 0.73, 0.31, z); g.add(w); wheels.push(w);
    const a = mesh(arch, dark, false); a.position.set(sx * (W / 2 + 0.043), 0.34, z); if (sx < 0) a.rotation.y = Math.PI; g.add(a);
  }
  return { root: g, wheels, v: 0 };
}

export function createPlay({ scene, camera, ctl, pos, save, clock }) {
  const $ = (id) => document.getElementById(id);
  const S = { mode: 'foot', y: 0, vy: 0, horse: null, car: null, v: 0, off: 0, lastYaw: 0, dlg: null, avatar: null, prompt: null };
  save.tiles ||= [];
  // ---- cars
  const cars = [];
  for (const [x, z, h, col] of [[-125, -197, -Math.PI / 2, 0xe9e6dc], [150, -150, 0, 0xd9772b], [-768, -52, -0.314, 0x7fa6b8], [-1004, 1170, 1.2, 0xe9e6dc], [176, 2284, 2.6, 0x9b2f2a], [150, 900, 0, 0x4f7a56]]) {
    const c = buildCar(col); c.root.position.set(x, 0, z); c.root.rotation.y = h; scene.add(c.root); cars.push(c);
  }
  // ---- collectibles: turquoise star tiles
  const star = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.2 : 0.36; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const starG = new THREE.ExtrudeGeometry(star, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035);
  const starM = new THREE.MeshStandardMaterial({ color: 0x25c2c8, emissive: 0x0f8f98, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.2 });
  const tiles = TILES.map(([x, z], i) => { if (save.tiles.includes(i)) return null; const m = mesh(starG, starM, false); m.position.set(x, 1.25, z); scene.add(m); return m; });
  const quest = () => { $('quest').textContent = `◆ ${save.tiles.length}/${TILES.length}`; };
  quest();
  let toastT = 0; const toast = (t) => { $('toast').textContent = t; $('toast').style.opacity = 1; toastT = 3; };

  // ---- dialogue
  function talk(p) {
    p.name ||= NAMES[p.role][(Math.random() * NAMES[p.role].length) | 0];
    let lines = LINES[p.role];
    if (p === people.find((q) => q.role === 'shopkeeper')) {
      p.name = 'Ostad Reza, tile-maker'; const n = save.tiles.length;
      lines = n >= TILES.length ? [['You found every one! Now the panel is whole again. Thank you, my friend.', 'همه را پیدا کردی! دستت درد نکند، دوست من.']]
        : n ? [[`You have ${n} of my ${TILES.length} star tiles. The rest are still out there: by the mosques, on the bridges, along Chahar Bagh.`, 'بقیهٔ کاشی‌ها هنوز در شهر هستند.']]
          : [['Traveller! The wind scattered my twelve turquoise star tiles across the city.', 'مسافر! باد دوازده کاشیِ فیروزه‌ای مرا در شهر پخش کرده است.'], ['Bring them back and the panel will be whole. Look by the mosques, on the bridges and along Chahar Bagh.', 'آن‌ها را پیدا کن؛ کنار مسجدها، روی پل‌ها و در چهارباغ.']];
    }
    S.dlg = { p, lines, i: p.line = ((p.line ?? -1) + 1) % lines.length, multi: lines.length > 1 && p.name.startsWith('Ostad'), prev: p.cur };
    if (S.dlg.multi) S.dlg.i = 0;
    p.talking = true; p.root.rotation.y = Math.atan2(pos.x - p.root.position.x, pos.z - p.root.position.z); playPerson(p, 'Idle_Talking_Loop'); showLine();
  }
  function showLine() { const d = S.dlg, [en, fa] = d.lines[d.i]; $('dlg').innerHTML = `<b>${d.p.name}</b><div>${en}</div><div dir="rtl" lang="fa" class="fa">${fa}</div><small>${ctl.touch ? 'Tap to continue' : 'E to continue'}</small>`; $('dlg').style.display = 'block'; }
  function advance() { const d = S.dlg; if (d.multi && d.i < d.lines.length - 1) { d.i++; showLine(); return; } d.p.talking = false; playPerson(d.p, d.prev); S.dlg = null; $('dlg').style.display = 'none'; }
  $('dlg').addEventListener('touchstart', (e) => { advance(); e.preventDefault(); }); $('dlg').addEventListener('click', () => S.dlg && advance());

  function nearest() {
    let best = null, bd = 1e9; const t = (o, d, max, kind, label) => { if (d < max && d < bd) { bd = d; best = { o, kind, label }; } };
    for (const a of animals) if (a.kind !== 'cat') t(a, Math.hypot(a.root.position.x - pos.x, a.root.position.z - pos.z), 3.2, 'horse', a.kind === 'donkey' ? 'Ride donkey' : 'Ride horse');
    for (const c of cars) t(c, Math.hypot(c.root.position.x - pos.x, c.root.position.z - pos.z), 3.4, 'car', 'Drive Paykan');
    for (const p of people) if (p.mode !== 'sit' || true) t(p, Math.hypot(p.root.position.x - pos.x, p.root.position.z - pos.z) + 0.6, 3.2, 'talk', 'Talk');
    return best;
  }
  function setPrompt(label) {
    if (label === S.prompt) return; S.prompt = label;
    $('bAct').textContent = label ? label.split(' ')[0] : ''; $('bAct').style.display = label && ctl.touch ? 'block' : 'none';
    $('hint').textContent = label ? `E · ${label}` : S.mode === 'car' ? 'W/S drive · A/D steer · Shift fast' : S.mode === 'horse' ? 'W to ride · Shift to gallop · Space to jump' : 'WASD walk · Shift run · Space jump';
  }
  const step = (p, r, nx, nz) => { const ox = p.x, oz = p.z; p.x = nx; p.z = nz; collide(p, r); if (inRiver(p.x, p.z)) { p.x = ox; p.z = oz; return true; } return Math.hypot(p.x - nx, p.z - nz) > 0.02; };

  function update(dt, act, jump) {
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').style.opacity = 0;
    const tt = clock.elapsedTime;
    tiles.forEach((m, i) => { if (!m) return; m.rotation.y = tt * 1.5; m.position.y = 1.25 + Math.sin(tt * 2 + i) * 0.12; if (Math.hypot(m.position.x - pos.x, m.position.z - pos.z) < 2.6) { scene.remove(m); tiles[i] = null; save.tiles.push(i); quest(); toast(save.tiles.length === TILES.length ? 'All twelve tiles found! Tell Ostad Reza.' : `Turquoise tile ${save.tiles.length} of ${TILES.length}`); } });
    if (S.dlg) { if (act || jump || Math.hypot(S.dlg.p.root.position.x - pos.x, S.dlg.p.root.position.z - pos.z) > 6) advance(); }
    const moving = Math.abs(ctl.mx) + Math.abs(ctl.mz) > 0.1;
    if (S.mode === 'foot') {
      if (!S.dlg) {
        const sp = ctl.run ? 6.6 : 3.4, s = Math.sin(ctl.yaw), c = Math.cos(ctl.yaw);
        step(pos, 0.45, pos.x + (ctl.mx * c + ctl.mz * s) * sp * dt, pos.z + (-ctl.mx * s + ctl.mz * c) * sp * dt);
        if (jump && S.y === 0) S.vy = 4.8;
      }
      S.vy -= 13 * dt; S.y = Math.max(0, S.y + S.vy * dt); if (S.y === 0) S.vy = 0;
      const me = player();
      if (me) {
        const r = me.root; r.visible = true; r.position.set(pos.x, S.y, pos.z);
        if (moving && !S.dlg) { let dy = Math.atan2(-(ctl.mx * Math.cos(ctl.yaw) + ctl.mz * Math.sin(ctl.yaw)), -(-ctl.mx * Math.sin(ctl.yaw) + ctl.mz * Math.cos(ctl.yaw))) + Math.PI - r.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.rotation.y += dy * Math.min(1, dt * 11); }
        const an = S.y > 0.05 ? 'Jump_Loop' : S.dlg ? 'Idle_Talking_Loop' : !moving ? 'Idle_Loop' : ctl.run ? 'Sprint_Loop' : 'Jog_Fwd_Loop';
        playPerson(me, an); me.mixer.update(dt);
      }
      follow(pos.x, 1.5 + S.y, pos.z, 4.3, 0.55);
      const n = S.dlg ? null : nearest(); setPrompt(n && n.label);
      if (act && n && !S.dlg) {
        if (n.kind === 'talk') talk(n.o);
        else if (n.kind === 'horse') { S.mode = 'horse'; S.horse = n.o; n.o.ridden = true; n.o.target = null; S.v = 0; ctl.yaw = n.o.root.rotation.y + Math.PI; ctl.pitch = -0.1; mountAvatar(n.o); }
        else { if (S.avatar) S.avatar.root.visible = false; S.mode = 'car'; S.car = n.o; S.off = 0; ctl.yaw = S.lastYaw = n.o.root.rotation.y + Math.PI; ctl.pitch = -0.08; }
        S.prompt = '?'; 
      }
    } else if (S.mode === 'horse') {
      const a = S.horse, p = a.root.position, max = ctl.run ? 11.5 : 4.2;
      ctl.yaw -= ctl.mx * dt * 1.3;
      S.v += (-ctl.mz * (ctl.mz > 0 ? 1.6 : max) - S.v) * Math.min(1, dt * 1.8);
      if (Math.abs(S.v) > 0.25) { let dy = ctl.yaw + Math.PI - a.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.root.rotation.y += dy * Math.min(1, dt * 3.2); }
      const h = a.root.rotation.y; if (step(p, 0.9, p.x + Math.sin(h) * S.v * dt, p.z + Math.cos(h) * S.v * dt)) S.v *= 0.9;
      if (jump && S.y === 0) S.vy = 5.6; S.vy -= 13 * dt; S.y = Math.max(0, S.y + S.vy * dt); if (S.y === 0) S.vy = 0; p.y = S.y;
      const sp = Math.abs(S.v), an = sp < 0.3 ? a.K.idle[0] : sp < 5.5 ? 'Walk' : 'Gallop'; playAnimal(a, an); a.acts[an].timeScale = sp < 0.3 ? 1 : sp < 5.5 ? Math.max(0.6, sp / 1.6) : Math.max(0.8, sp / 9);
      pos.set(p.x, 0, p.z); if (S.avatar) S.avatar.mixer.update(dt);
      follow(p.x, 2.3 + S.y, p.z, 6.2, 0);
      setPrompt('Get off');
      if (act && S.y === 0) { a.ridden = false; a.home.set(p.x, p.z); a.wait = 4; playAnimal(a, a.K.idle[0]); a.acts[a.K.idle[0]].timeScale = 1; unmount(); S.mode = 'foot'; pos.set(p.x + Math.cos(h) * 1.5, 0, p.z - Math.sin(h) * 1.5); collide(pos, 0.45); ctl.pitch = 0; S.prompt = '?'; }
    } else {
      const c = S.car, p = c.root.position, thr = -ctl.mz, max = ctl.run ? 30 : 19;
      c.v += thr * (thr * c.v >= 0 ? 6.5 : 16) * dt; c.v -= c.v * 0.25 * dt; if (!thr) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 3 * dt);
      c.v = Math.max(-6, Math.min(max, c.v));
      c.root.rotation.y += -ctl.mx * c.v * dt * 0.5 / (1 + Math.abs(c.v) * 0.05);
      const h = c.root.rotation.y; if (step(p, 1.2, p.x + Math.sin(h) * c.v * dt, p.z + Math.cos(h) * c.v * dt)) c.v *= 0.5;
      for (const w of c.wheels) w.rotation.x += (c.v * dt) / 0.31;
      pos.set(p.x, 0, p.z);
      S.off += ctl.yaw - S.lastYaw; if (Math.abs(c.v) > 1) S.off -= S.off * Math.min(1, dt * 1.4);
      ctl.yaw = S.lastYaw = h + Math.PI + S.off; follow(p.x, 1.7, p.z, 7.6, 0);
      setPrompt('Get out');
      if (act && Math.abs(c.v) < 4) { c.v = 0; S.mode = 'foot'; pos.set(p.x + Math.cos(h) * 1.7, 0, p.z - Math.sin(h) * 1.7); collide(pos, 0.45); ctl.pitch = 0; S.prompt = '?'; }
    }
  }
  /** The player's own character: one rigged person, shown from behind on foot, seated when riding, hidden in the car. */
  function player() {
    if (S.avatar) return S.avatar;
    try { S.avatar = spawnPerson(scene, 'student', pos.x, pos.z, { mode: 'stand', beard: false, anim: 'Idle_Loop', face: ctl.yaw + Math.PI }); people.splice(people.indexOf(S.avatar), 1); S.avatar.meshes.forEach((m) => (m.castShadow = true)); } catch (e) { S.avatar = null; }
    return S.avatar;
  }
  function mountAvatar(a) {
    const me = player(); if (!me) return;
    const r = me.root; r.position.set(0, a.kind === 'donkey' ? 0.62 : 1.02, -0.18); r.rotation.set(0, 0, 0); a.root.add(r); playPerson(me, 'Sitting_Idle_Loop');
  }
  const unmount = () => { if (S.avatar) { scene.add(S.avatar.root); S.avatar.root.rotation.set(0, ctl.yaw + Math.PI, 0); } };
  // Orbit camera: looks at a point above the subject from behind, pulls in when a wall is in the way.
  const cp = new THREE.Vector3(), probe = { x: 0, z: 0 }; let camD = 4;
  function follow(x, y, z, dist, side) {
    const pt = Math.max(-1.1, Math.min(0.5, ctl.pitch)), cy = ctl.yaw, ch = Math.cos(pt), sx = Math.cos(cy) * side, sz = -Math.sin(cy) * side;
    const dx = Math.sin(cy) * ch, dyv = -Math.sin(pt), dz = Math.cos(cy) * ch;
    let d = dist;
    for (let t = 0.6; t <= dist; t += 0.3) { if (y + dyv * t < 10 && blocked(x + sx + dx * t, z + sz + dz * t)) { d = Math.max(1.1, t - 0.45); break; } }
    camD += (d - camD) * (d < camD ? 1 : 0.08);
    cp.set(x + sx + dx * camD, Math.max(0.35, y + 0.15 + dyv * camD + Math.max(0, 2.2 - camD) * 0.25), z + sz + dz * camD);
    camera.position.copy(cp); camera.rotation.set(pt, cy, 0);
  }
  /** Leave any horse or car, e.g. before a fast-travel jump. */
  function reset() { if (S.mode === 'horse') { S.horse.ridden = false; unmount(); S.horse.root.position.y = 0; } if (S.car) S.car.v = 0; S.mode = 'foot'; S.y = 0; S.prompt = '?'; }
  return { update, reset, state: S, cars };
}
