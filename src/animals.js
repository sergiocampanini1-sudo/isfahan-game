import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { collide } from './util.js';

const loader = new GLTFLoader();
const cache = {};
async function load(name) {
  if (!cache[name]) cache[name] = loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`).then((g) => {
    const box = new THREE.Box3().setFromObject(g.scene);
    g.userData.h = box.max.y - box.min.y; g.userData.minY = box.min.y;
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return g;
  });
  return cache[name];
}
const clip = (g, n) => g.animations.find((a) => a.name === n) || g.animations.find((a) => a.name.endsWith('|' + n)) || g.animations[0];

export const animals = [];
/** kinds: rigged glTF models with real skeletal animation (Quaternius, CC0). */
const KINDS = {
  horse: { h: 2.3, walk: 1.3, idle: ['Idle', 'Idle_2', 'Eating', 'Idle_Headlow'], r: 0.9 },
  horse_white: { h: 2.3, walk: 1.3, idle: ['Idle', 'Idle_2', 'Eating'], r: 0.9 },
  donkey: { h: 1.7, walk: 1.0, idle: ['Idle', 'Eating', 'Idle_Headlow'], r: 0.7 },
  cat: { h: 0.36, walk: 0.7, idle: ['Idle', 'Idle_Eating'], r: 0.2 },
  pigeon: { h: 0.3, walk: 0.35, idle: ['Idle', 'Yes', 'Idle'], r: 0.12 },
};
export async function spawn(scene, kind, x, z, roam = 6) {
  const K = KINDS[kind], g = await load(kind);
  const root = new THREE.Group(), model = cloneSkinned(g.scene);
  const s = K.h / g.userData.h; model.scale.setScalar(s); model.position.y = -g.userData.minY * s;
  root.add(model); root.position.set(x, 0, z); root.rotation.y = Math.random() * 6.28; scene.add(root);
  const mixer = new THREE.AnimationMixer(model);
  const acts = {}; for (const n of ['Walk', 'Gallop', ...K.idle]) acts[n] = mixer.clipAction(clip(g, n));
  const a = { kind, K, root, mixer, acts, home: new THREE.Vector2(x, z), roam, target: null, wait: Math.random() * 4, cur: null, t: Math.random() * 10 };
  play(a, K.idle[0]); animals.push(a); return a;
}
export const playAnimal = (a, n) => play(a, n);
function play(a, n) {
  if (a.cur === n) return; const next = a.acts[n]; next.reset().fadeIn(0.3).play(); if (a.cur) a.acts[a.cur].fadeOut(0.3); a.cur = n;
}
export function updateAnimals(dt, player) {
  for (const a of animals) {
    const p = a.root.position, far = Math.hypot(p.x - player.x, p.z - player.z);
    a.root.visible = far < 260; if (far > 140) continue;         // distant animals freeze, far ones are hidden
    a.mixer.update(dt);
    if (a.ridden) continue;
    if (a.target) {
      const dx = a.target.x - p.x, dz = a.target.y - p.z, d = Math.hypot(dx, dz);
      if (d < 0.25) { a.target = null; a.wait = 2 + Math.random() * 7; play(a, a.K.idle[(Math.random() * a.K.idle.length) | 0]); continue; }
      const want = Math.atan2(dx, dz); let dy = want - a.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      a.root.rotation.y += dy * Math.min(1, dt * 3);
      p.x += Math.sin(a.root.rotation.y) * a.K.walk * dt; p.z += Math.cos(a.root.rotation.y) * a.K.walk * dt;
      const before = p.x + p.z; collide(p, a.K.r); if (Math.abs(p.x + p.z - before) > 0.02 && Math.random() < 0.05) a.target = null;
    } else if ((a.wait -= dt) <= 0) {
      const ang = Math.random() * 6.28, r = Math.random() * a.roam;
      a.target = new THREE.Vector2(a.home.x + Math.cos(ang) * r, a.home.y + Math.sin(ang) * r); play(a, 'Walk');
    }
  }
}
export async function populateSquare(scene) {
  const jobs = [];
  // carriage horses wait on the west side of the square, as they do today
  jobs.push(spawn(scene, 'horse', -52, 20, 2.5), spawn(scene, 'horse_white', -52, 28, 2.5), spawn(scene, 'horse', -55, -60, 3));
  jobs.push(spawn(scene, 'donkey', 60, -200, 4));
  for (const [x, z] of [[70, 40], [-70, 110], [30, 245], [-10, -250], [72, -120]]) jobs.push(spawn(scene, 'cat', x, z, 10));
  await Promise.all(jobs);
}
