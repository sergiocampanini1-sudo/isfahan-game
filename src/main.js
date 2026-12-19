import * as THREE from 'three';
import { initMaterials, collide, M } from './util.js';
import { buildSquare, buildSurroundings, SQ } from './square.js';
import { buildShahMosque, buildLotfollah, buildAliQapu, buildQeysarieh } from './monuments.js';
import { createSky } from './sky.js';
import { createControls } from './controls.js';
import { populateSquare, updateAnimals } from './animals.js';
import { buildRiver, inRiver, SIO, KHAJU } from './river.js';
import { populatePeople, updatePeople, people, RANGE } from './people.js';

const SAVE_KEY = 'isfahan-save-v1';
const save = Object.assign({ x: 0, z: -40, yaw: Math.PI, hour: 16.5, quality: null, speed: 60 }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const isPhone = matchMedia('(pointer:coarse)').matches;
if (!save.quality) save.quality = 'high';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isPhone, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 0.15, 7000);
camera.rotation.order = 'YXZ';

initMaterials();
buildSurroundings(scene); buildRiver(scene);
const sq = buildSquare(scene);
buildShahMosque(scene); buildLotfollah(scene); buildAliQapu(scene); buildQeysarieh(scene);
const sky = createSky(scene);
populateSquare(scene).catch((e) => console.error('animals', e));
populatePeople(scene).catch((e) => console.error('people', e));
const ctl = createControls(canvas);
ctl.yaw = save.yaw;
const pos = new THREE.Vector3(save.x, 0, save.z);

function applyQuality() {
  const low = save.quality === 'low';
  renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1 : isPhone ? 1.5 : 2));
  renderer.shadowMap.enabled = !low;
  Object.assign(RANGE, low ? { show: 45, anim: 20, shadow: 0 } : isPhone ? { show: 60, anim: 28, shadow: 14 } : { show: 90, anim: 40, shadow: 25 });
  sky.sun.castShadow = !low;
  sky.sun.shadow.mapSize.set(isPhone ? 1024 : 2048, isPhone ? 1024 : 2048);
  sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null;
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 78 : 66; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const PLACES = [
  ['Naqsh-e Jahan Square', 'میدان نقش جهان', 0, 0, 9e9],
  ['Shah Mosque', 'مسجد شاه', 0, SQ.S + 10, 70], ['Shah Mosque courtyard', 'مسجد شاه', -28.9, 329.8, 45],
  ['Sheikh Lotfollah Mosque', 'مسجد شیخ لطف‌الله', SQ.W, 61.5, 45], ['Ali Qapu', 'عالی‌قاپو', -SQ.W, 64, 45],
  ['Qeysarieh Gate', 'سردر قیصریه', -2, SQ.N, 55],
  ['Zayandeh Rud', 'زاینده‌رود', -500, 1800, 1400], ['Si-o-se-pol', 'سی‌وسه‌پل', SIO.x, SIO.z, 260], ['Khaju Bridge', 'پل خواجو', KHAJU.x, KHAJU.z, 200],
];
let lastPlace = '';
function hud() {
  let best = PLACES[0];
  for (const p of PLACES) { const d = Math.hypot(pos.x - p[2], pos.z - p[3]); if (d < p[4] && p[4] <= best[4]) best = p; }
  const h = Math.floor(save.hour), m = Math.floor((save.hour % 1) * 60);
  const label = `${best[0]}|${h}:${m < 10 ? '0' : ''}${m - (m % 5) || '00'}`;
  if (label !== lastPlace) { lastPlace = label; $('place').innerHTML = `${best[0]}<small>${best[1]}</small><small>${h}:${String(m - (m % 5)).padStart(2, '0')}</small>`; }
}
$('gear').onclick = () => { const p = $('panel'); p.style.display = p.style.display === 'block' ? 'none' : 'block'; document.exitPointerLock?.(); };
$('q').value = save.quality; $('q').onchange = (e) => { save.quality = e.target.value; applyQuality(); };
$('tod').value = save.hour; $('tod').oninput = (e) => (save.hour = +e.target.value);
$('spd').value = String(save.speed); $('spd').onchange = (e) => (save.speed = +e.target.value);
for (const [name, x, z, yaw] of [['Square', 0, -40, Math.PI], ['Si-o-se-pol', -1010, 1180, 1.98], ['Khaju Bridge', 190, 2290, 2.37]]) {
  const b = document.createElement('button'); b.textContent = name; b.style.cssText = 'display:block;width:100%;margin:6px 0';
  b.onclick = () => { pos.set(x, 0, z); ctl.yaw = yaw; ctl.pitch = 0; $('panel').style.display = 'none'; }; $('panel').appendChild(b);
}
$('reset').onclick = () => { pos.set(0, 0, -40); ctl.yaw = Math.PI; };

// ---------- loop ----------
const clock = new THREE.Clock();
let saveT = 0, frames = 0, fpsT = 0, slow = 0;
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  ctl.poll();
  const px = pos.x, pz = pos.z;
  const sp = ctl.run ? 6.2 : 2.6;
  const s = Math.sin(ctl.yaw), c = Math.cos(ctl.yaw);
  pos.x += (ctl.mx * c + ctl.mz * s) * sp * dt;
  pos.z += (-ctl.mx * s + ctl.mz * c) * sp * dt;
  collide(pos, 0.45);
  if (inRiver(pos.x, pos.z)) { pos.x = px; pos.z = pz; }
  const bob = (Math.abs(ctl.mx) + Math.abs(ctl.mz) > 0.1) ? Math.sin(clock.elapsedTime * (ctl.run ? 13 : 8)) * 0.035 : 0;
  camera.position.set(pos.x, 1.68 + bob, pos.z); camera.rotation.set(ctl.pitch, ctl.yaw, 0);
  const fr = window.__game.free; if (fr) { camera.position.set(fr[0], fr[1], fr[2]); camera.lookAt(fr[3], fr[4], fr[5]); }
  save.hour = (save.hour + (dt * save.speed) / 3600) % 24;
  const night = sky.update(save.hour, pos);
  M.water.opacity = 0.86 - night * 0.2; sq.jetMat.color.setScalar(1 - night * 0.75);
  sq.jetMesh.scale.y = 1 + Math.sin(clock.elapsedTime * 3) * 0.06;
  updateAnimals(dt, pos); updatePeople(dt, pos);
  renderer.render(scene, camera);
  hud();
  saveT += dt; if (saveT > 3) { saveT = 0; Object.assign(save, { x: pos.x, z: pos.z, yaw: ctl.yaw }); localStorage.setItem(SAVE_KEY, JSON.stringify(save)); $('tod').value = save.hour; }
  // drop to low graphics automatically if a phone cannot keep up
  frames++; fpsT += dt;
  if (fpsT > 2) { const fps = frames / fpsT; frames = 0; fpsT = 0; window.__fps = fps; if (fps < 24 && save.quality !== 'low' && ++slow >= 3) { save.quality = 'low'; $('q').value = 'low'; applyQuality(); } }
  requestAnimationFrame(tick);
}
applyQuality();
window.__game = { pos, ctl, save, scene, camera, renderer, people, shot(x, y, z, tx, ty, tz) { this.free = [x, y, z, tx, ty, tz]; } };
$('load').style.opacity = 0; setTimeout(() => $('load').remove(), 700);
tick();
