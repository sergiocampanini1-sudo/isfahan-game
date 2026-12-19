import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { collide } from './util.js';
import { SQ } from './square.js';

// Rigged Quaternius base characters (CC0), dressed in tools/build_characters.py; animations from the Universal Animation Library (CC0).
const loader = new GLTFLoader();
const base = `${import.meta.env.BASE_URL}models/people/`;
const models = {}; let clips = {};
export const people = [];
export const RANGE = { show: 75, anim: 35, shadow: 22 };
const pick = (a) => a[(Math.random() * a.length) | 0];

const COATS = [0x1d2b4f, 0x6b5a45, 0x3d4a3a, 0x5a1f2a, 0x2a2a2e, 0x7a6a58, 0x394a5e];
const SCARVES = [0x8c1d2b, 0xd8c9a8, 0x2a5d6b, 0x111114, 0xb86a2a, 0x6a3d7a, 0xe6e0d4, 0x35593a];
const SHIRTS = [0xe8e4da, 0x9fb4c8, 0x7a8f6a, 0x3a3f58, 0xb9a27c, 0x8a3a32, 0xd0d0d0];
const TROUSERS = [0x1c1c22, 0x2b3142, 0x4a4438, 0x3a3a3a];

/** Roles: outfit + look + what the person does. */
const ROLES = {
  chador: { model: 'woman_chador', tint: {}, walk: 'Walk_Loop', idle: ['Idle_Loop', 'Idle_Talking_Loop'] },
  manto: { model: 'woman_manto', tint: { coat: COATS, scarf: SCARVES, trousers: TROUSERS }, walk: 'Walk_Loop', idle: ['Idle_Loop', 'Idle_TalkingPhone_Loop', 'Idle_Talking_Loop'] },
  shopkeeper: { model: 'man', tint: { shirt: [0xe8e4da, 0xd8d2c0], trousers: [0x24242a] }, hair: 'HairShort', beard: 0.6, walk: 'Walk_Loop', idle: ['Idle_FoldArms_Loop', 'Idle_Loop', 'Idle_Talking_Loop'] },
  student: { model: 'man', tint: { shirt: SHIRTS, trousers: TROUSERS }, hair: 'Hair', beard: 0.15, walk: 'Walk_Loop', idle: ['Idle_TalkingPhone_Loop', 'Idle_Loop', 'Idle_Talking_Loop'] },
  oldman: { model: 'man', tint: { shirt: [0xcfc8b8, 0x8a8478], trousers: [0x3a3a3a], hair: [0xb8b8b4] }, hair: 'HairShort', beard: 1, walk: 'Walk_Formal_Loop', idle: ['Idle_Loop', 'Idle_FoldArms_Loop'], speed: 0.8 },
  cleric: { model: 'man_cleric', tint: { aba: [0x2a2019, 0x15151a, 0x4a3a2a], robe: [0x9a968c, 0xc9c4b6, 0x6e6a60] }, walk: 'Walk_Formal_Loop', idle: ['Idle_Loop', 'Idle_Talking_Loop'], speed: 0.95 },
  boy: { model: 'man', tint: { shirt: [0xc23b2e, 0x2e6fc2, 0xe0b030, 0x3a9a5a], trousers: [0x2b3142, 0x24242a] }, hair: 'Hair', beard: 0, walk: 'Jog_Fwd_Loop', idle: ['Idle_Loop'], scale: 0.68, head: 1.2, speed: 2.6 },
  girl: { model: 'woman_manto', tint: { coat: [0xc45a7a, 0x4a8fbf, 0xd9a03a], scarf: [0xf0ece0, 0xf4c8d4], trousers: [0x2b3142] }, walk: 'Jog_Fwd_Loop', idle: ['Idle_Loop'], scale: 0.66, head: 1.2, speed: 2.4 },
};

export async function loadPeople() {
  const names = ['woman_chador', 'woman_manto', 'man', 'man_cleric'];
  const [an, ...ms] = await Promise.all([loader.loadAsync(base + 'anims.glb'), ...names.map((n) => loader.loadAsync(base + n + '.glb'))]);
  for (const c of an.animations) clips[c.name] = c;
  names.forEach((n, i) => (models[n] = ms[i].scene));
}

export function spawnPerson(scene, roleName, x, z, opt = {}) {
  const R = ROLES[roleName];
  const root = new THREE.Group(), model = cloneSkinned(models[R.model]);
  const tints = {}, meshes = [];
  model.traverse((o) => {
    if (o.isBone && o.name === 'Head' && R.head) o.scale.setScalar(R.head);
    if (!o.isMesh) return;
    o.castShadow = false; o.frustumCulled = false; meshes.push(o);
    const mn = o.material.name;
    if (R.tint[mn]) { tints[mn] ??= pick(R.tint[mn]); o.material = o.material.clone(); o.material.color.setHex(tints[mn]); }
    const part = o.name.split('_')[0];
    const node = ['Hair', 'HairShort', 'Beard'].includes(o.parent.name) ? o.parent : o;
    const key = ['Hair', 'HairShort', 'Beard'].find((k) => node.name === k || part === k);
    if (key === 'Hair' || key === 'HairShort') node.visible = R.hair === key;
    if (key === 'Beard') node.visible = (opt.beard ?? Math.random() < (R.beard ?? 1));
  });
  const s = (R.scale || 1) * (0.96 + Math.random() * 0.08); model.scale.setScalar(s);
  root.add(model); root.position.set(x, opt.y || 0, z); root.rotation.y = opt.face ?? Math.random() * 6.28; scene.add(root);
  const mixer = new THREE.AnimationMixer(model);
  const p = { role: roleName, R, root, meshes, mixer, acts: {}, cur: null, mode: opt.mode || 'roam', home: new THREE.Vector2(x, z), roam: opt.roam ?? 40, target: null, wait: Math.random() * 3, speed: (R.speed || 1.25) * (0.9 + Math.random() * 0.2), name: opt.name };
  play(p, opt.anim || R.idle[0]); mixer.update(Math.random() * 3);
  people.push(p); return p;
}
export const playPerson = (p, n) => play(p, n);
function play(p, n) {
  if (p.cur === n || !clips[n]) return;
  const a = (p.acts[n] ??= p.mixer.clipAction(clips[n])); a.reset().fadeIn(0.35).play(); if (p.cur) p.acts[p.cur].fadeOut(0.35); p.cur = n;
}
const inSquare = (x, z) => Math.abs(x) < SQ.W - 4 && z > SQ.N + 4 && z < SQ.S - 4;
export function updatePeople(dt, player) {
  for (const p of people) {
    const q = p.root.position, far = Math.hypot(q.x - player.x, q.z - player.z);
    p.root.visible = far < RANGE.show; if (far > RANGE.show) continue;
    const sh = far < RANGE.shadow; if (sh !== p.sh) { p.sh = sh; for (const m of p.meshes) m.castShadow = sh; }
    if (far > RANGE.anim && (p.skip = !p.skip)) continue;   // distant people animate at half rate
    if (far > RANGE.anim) dt *= 2;
    p.mixer.update(dt);
    if (p.mode !== 'roam' || p.talking) continue;
    if (p.target) {
      const dx = p.target.x - q.x, dz = p.target.y - q.z, d = Math.hypot(dx, dz);
      if (d < 0.5) { p.target = null; p.wait = Math.random() < 0.5 ? 0 : 3 + Math.random() * 9; if (p.wait) play(p, pick(p.R.idle)); continue; }
      let dy = Math.atan2(dx, dz) - p.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      p.root.rotation.y += dy * Math.min(1, dt * 4);
      const bx = q.x, bz = q.z;
      q.x += Math.sin(p.root.rotation.y) * p.speed * dt; q.z += Math.cos(p.root.rotation.y) * p.speed * dt;
      collide(q, 0.35);
      if (Math.hypot(q.x - bx, q.z - bz) < p.speed * dt * 0.4 && (p.stuck = (p.stuck || 0) + dt) > 0.8) { p.target = null; p.stuck = 0; }
    } else if ((p.wait -= dt) <= 0) {
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * 6.28, r = 6 + Math.random() * p.roam, x = p.home.x + Math.cos(a) * r, z = p.home.y + Math.sin(a) * r;
        if (inSquare(x, z)) { p.target = new THREE.Vector2(x, z); play(p, p.R.walk); break; }
      }
    }
  }
}
export async function populatePeople(scene) {
  await loadPeople();
  const W = SQ.W;
  // strollers spread over the square
  const roam = [['chador', 20, 20], ['chador', -30, 120], ['chador', 40, -90], ['manto', -20, 60], ['manto', 35, 150], ['manto', -45, -40], ['manto', 10, -160],
    ['student', -10, 100], ['student', 50, 20], ['student', -40, 190], ['oldman', 30, 90], ['cleric', -8, 215], ['boy', 25, 130], ['boy', 28, 134], ['girl', -30, 20]];
  for (const [r, x, z] of roam) spawnPerson(scene, r, x, z);
  // shopkeepers standing at their arcade shops
  for (const [x, z, f] of [[W - 2.2, 20, -Math.PI / 2], [W - 2.2, 118, -Math.PI / 2], [-W + 2.2, 150, Math.PI / 2], [-W + 2.2, -30, Math.PI / 2], [W - 2.2, -110, -Math.PI / 2]])
    spawnPerson(scene, 'shopkeeper', x, z, { mode: 'stand', face: f, anim: 'Idle_FoldArms_Loop' });
  // people talking in pairs
  const pair = (a, b, x, z) => { spawnPerson(scene, a, x - 0.55, z, { mode: 'stand', face: Math.PI / 2, anim: 'Idle_Talking_Loop' }); spawnPerson(scene, b, x + 0.55, z, { mode: 'stand', face: -Math.PI / 2, anim: 'Idle_Loop' }); };
  pair('manto', 'chador', 12, 12); pair('cleric', 'oldman', -6, 246); pair('student', 'manto', -28, 70); pair('chador', 'chador', 55, 75);
  // sitting on the rim of the pool
  for (const [x, z, f, r] of [[17.55, 50, Math.PI / 2, 'oldman'], [17.55, 52.2, Math.PI / 2, 'student'], [-12.55, 80, -Math.PI / 2, 'manto'], [17.55, 92, Math.PI / 2, 'manto']])
    spawnPerson(scene, r, x, z, { mode: 'sit', face: f, anim: r === 'student' ? 'Sitting_Talking_Loop' : 'Sitting_Idle_Loop', y: -0.02 });
}
