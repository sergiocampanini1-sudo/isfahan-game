import * as THREE from 'three';
import { initMaterials, collide, M } from './util.js';
import { buildSquare, buildSurroundings, SQ } from './square.js';
import { buildShahMosque, buildLotfollah, buildAliQapu, buildQeysarieh } from './monuments.js';
import { createSky } from './sky.js';
import { createControls } from './controls.js';
import { populateSquare, updateAnimals } from './animals.js';
import { buildRiver, inRiver, SIO, KHAJU } from './river.js';
import { buildCity } from './city.js';
import { createPlay } from './play.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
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
const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 7000);
camera.rotation.order = 'YXZ';

initMaterials();
buildSurroundings(scene); buildRiver(scene);
const sq = buildSquare(scene);
const city = buildCity(scene);
buildShahMosque(scene); buildLotfollah(scene); buildAliQapu(scene); buildQeysarieh(scene);
const sky = createSky(scene);
populateSquare(scene).catch((e) => console.error('animals', e));
populatePeople(scene).catch((e) => console.error('people', e));
const ctl = createControls(canvas);
ctl.yaw = save.yaw;
const pos = new THREE.Vector3(save.x, 0, save.z);

// Laptop, high quality: ambient occlusion (soft contact shadows in every arch and corner) and a little bloom on bright tiles and lamps.
let composer = null, gtao = null;
function buildComposer() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  gtao = new GTAOPass(scene, camera, 4, 4); gtao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 8 }); gtao.blendIntensity = 0.9; composer.addPass(gtao);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.1, 0.4, 1.7));
  composer.addPass(new OutputPass());
}
function applyQuality() {
  const low = save.quality === 'low';
  renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1 : isPhone ? 1.5 : 2));
  renderer.shadowMap.enabled = !low;
  Object.assign(RANGE, low ? { show: 45, anim: 20, shadow: 0 } : isPhone ? { show: 60, anim: 28, shadow: 14 } : { show: 90, anim: 40, shadow: 25 });
  sky.sun.castShadow = !low;
  sky.sun.shadow.mapSize.set(isPhone ? 1024 : 2048, isPhone ? 1024 : 2048);
  sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null;
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  if (!low && !isPhone && !composer) buildComposer();
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false); if (composer) { composer.setPixelRatio(Math.min(renderer.getPixelRatio(), 1.5)); composer.setSize(innerWidth, innerHeight); }
  camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 78 : 66; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const PLACES = [
  ['Isfahan', 'اصفهان', 0, 0, 9e9], ['Naqsh-e Jahan Square', 'میدان نقش جهان', 0, 0, 330],
  ['Shah Mosque', 'مسجد شاه', 0, SQ.S + 10, 70], ['Shah Mosque courtyard', 'مسجد شاه', -28.9, 329.8, 45],
  ['Sheikh Lotfollah Mosque', 'مسجد شیخ لطف‌الله', SQ.W, 61.5, 45], ['Ali Qapu', 'عالی‌قاپو', -SQ.W, 64, 45],
  ['Qeysarieh Gate', 'سردر قیصریه', -2, SQ.N, 55],
  ['Chahar Bagh', 'چهارباغ', -901, 359, 500], ['Chahar Bagh', 'چهارباغ', -720, -200, 330],
  ['Zayandeh Rud', 'زاینده‌رود', -500, 1800, 300], ['Si-o-se-pol', 'سی‌وسه‌پل', SIO.x, SIO.z, 260], ['Khaju Bridge', 'پل خواجو', KHAJU.x, KHAJU.z, 200],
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
  b.onclick = () => { play.reset(); pos.set(x, 0, z); ctl.yaw = yaw; ctl.pitch = 0; $('panel').style.display = 'none'; }; $('panel').appendChild(b);
}
$('reset').onclick = () => { play.reset(); pos.set(0, 0, -40); ctl.yaw = Math.PI; };

// ---------- loop ----------
const clock = new THREE.Clock();
const play = createPlay({ scene, camera, ctl, pos, save, clock });
let saveT = 0, frames = 0, fpsT = 0, slow = 0;
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const act = ctl.poll();
  play.update(dt, act, ctl.jumped);
  const fr = window.__game.free; if (fr) { camera.position.set(fr[0], fr[1], fr[2]); camera.lookAt(fr[3], fr[4], fr[5]); }
  save.hour = (save.hour + (dt * save.speed) / 3600) % 24;
  const night = sky.update(save.hour, pos, renderer, clock.elapsedTime);
  M.water.normalMap.offset.set(clock.elapsedTime * 0.02, clock.elapsedTime * 0.013);
   sq.jetMat.color.setScalar(1 - night * 0.75);
  sq.jetMesh.scale.y = 1 + Math.sin(clock.elapsedTime * 3) * 0.06;
  updateAnimals(dt, pos); updatePeople(dt, pos);
  const post = composer && save.quality !== 'low'; sky.uniforms.post.value = post ? 1 : 0;
  if (post) composer.render(); else renderer.render(scene, camera);
  hud();
  saveT += dt; if (saveT > 3) { saveT = 0; Object.assign(save, { x: pos.x, z: pos.z, yaw: ctl.yaw }); localStorage.setItem(SAVE_KEY, JSON.stringify(save)); $('tod').value = save.hour; }
  // drop to low graphics automatically if a phone cannot keep up
  frames++; fpsT += dt;
  if (fpsT > 2) { const fps = frames / fpsT; frames = 0; fpsT = 0; window.__fps = fps; if (fps < 24 && save.quality !== 'low' && ++slow >= 3) { save.quality = 'low'; $('q').value = 'low'; applyQuality(); } }
  requestAnimationFrame(tick);
}
applyQuality();
window.__game = { pos, ctl, save, scene, camera, renderer, people, play, shot(x, y, z, tx, ty, tz) { this.free = [x, y, z, tx, ty, tz]; } };
$('load').style.opacity = 0; setTimeout(() => $('load').remove(), 700);
tick();
