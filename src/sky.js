import * as THREE from 'three';
import { M } from './util.js';

const LAT = THREE.MathUtils.degToRad(32.65), DEC = THREE.MathUtils.degToRad(12);
// square frame -> true compass: the square's axis is bearing 349
const EX = 0.9816, EY = 0.1908;
export function sunDirection(hour, out = new THREE.Vector3()) {
  const H = ((hour - 12) * 15 * Math.PI) / 180;
  const e = -Math.cos(DEC) * Math.sin(H);
  const n = Math.cos(LAT) * Math.sin(DEC) - Math.sin(LAT) * Math.cos(DEC) * Math.cos(H);
  const u = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H);
  return out.set(e * EX + n * EY, u, -(-e * EY + n * EX)).normalize();
}
const C = (h) => new THREE.Color(h);
const KEYS = [ // sun altitude (sin) -> zenith, horizon, sun light, ambient
  [-0.35, C(0x070b20), C(0x121c3a), C(0x8fa8e0), 0.3],
  [-0.08, C(0x16234f), C(0x4a3c5c), C(0x8898c8), 0.34],
  [0.02, C(0x2c4a8c), C(0xf09a5a), C(0xffa25e), 0.42],
  [0.2, C(0x79a6d8), C(0xe9e0d2), C(0xffdcae), 0.85],
  [1.0, C(0x74a7de), C(0xe4e9ea), C(0xfff1d8), 1.0],
];
export function createSky(scene) {
  const uniforms = { top: { value: C(0) }, hor: { value: C(0) }, sun: { value: new THREE.Vector3() }, sunCol: { value: C(0xffffff) }, night: { value: 0 }, time: { value: 0 }, post: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 d; uniform vec3 top,hor,sun,sunCol; uniform float night,time,post;
      float h(vec3 p){ return fract(sin(dot(floor(p),vec3(12.9898,78.233,37.719)))*43758.5453); }
      float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.0,9.0); a*=0.5; } return s; }
      void main(){ vec3 n=normalize(d); float t=pow(max(n.y,0.0),0.75); vec3 c=mix(hor,top,t);
        float s=max(dot(n,sun),0.0); c+=sunCol*(smoothstep(0.9994,0.9998,s)*4.0+pow(s,220.0)*0.5+pow(s,10.0)*0.12);
        float st=step(0.9985,h(n*260.0))*0.8*night*smoothstep(0.0,0.25,n.y); c+=vec3(st);
        if(n.y>0.0){ vec2 q=n.xz/(n.y+0.18)*1.5+vec2(time*0.004,time*0.0015);
          float cl=smoothstep(0.60,0.86,fbm(q)+0.10*fbm(q*4.0)); float sh=smoothstep(0.45,0.9,fbm(q+sun.xz*0.08));
          vec3 lit=mix(hor*0.75+top*0.2, sunCol*0.55+hor*0.6, 1.0-sh*0.6)*(1.0-night*0.8)+vec3(0.03)*night;
          c=mix(c, lit+sunCol*pow(s,8.0)*0.25, cl*smoothstep(0.03,0.3,n.y)*0.85); }
        else c=mix(hor, hor*vec3(0.62,0.56,0.47), smoothstep(0.0,-0.15,n.y));
        c=mix(c, c*c*1.25+c*0.12, post*(1.0-night));
        gl_FragColor=vec4(c,1.0); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 24, 12), mat); dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome);
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x8a7a60, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.castShadow = true; scene.add(sun, sun.target);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -90; sc.right = sc.top = 90; sc.near = 1; sc.far = 500; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.5;
  scene.fog = new THREE.Fog(0xbcd3ea, 120, 3800);
  const dir = new THREE.Vector3(), a = C(0), b = C(0), l = C(0);
  // image-based light from the sky itself, refreshed as the day moves on: gives tiles, water and cars something to reflect
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), mat));
  let pmrem = null, envRT = null, envHour = -99;
  function refreshEnv(renderer, hour) {
    if (Math.abs(hour - envHour) < 0.2) return; envHour = hour;
    pmrem ||= new THREE.PMREMGenerator(renderer); const rt = pmrem.fromScene(envScene, 0, 0.1, 200); envRT?.dispose(); envRT = rt; scene.environment = rt.texture;
  }
  function update(hour, focus, renderer, time = 0) {
    uniforms.time.value = time;
    sunDirection(hour, dir);
    const alt = dir.y;
    let i = 0; while (i < KEYS.length - 2 && alt > KEYS[i + 1][0]) i++;
    const k0 = KEYS[i], k1 = KEYS[i + 1], t = THREE.MathUtils.clamp((alt - k0[0]) / (k1[0] - k0[0]), 0, 1);
    a.lerpColors(k0[1], k1[1], t); b.lerpColors(k0[2], k1[2], t); l.lerpColors(k0[3], k1[3], t);
    const amb = THREE.MathUtils.lerp(k0[4], k1[4], t);
    uniforms.top.value.copy(a); uniforms.hor.value.copy(b); uniforms.sun.value.copy(dir); uniforms.sunCol.value.copy(l);
    const night = THREE.MathUtils.clamp((0.05 - alt) / 0.2, 0, 1);
    uniforms.night.value = night;
    scene.fog.color.copy(b);
    hemi.intensity = amb * 1.55; hemi.color.copy(a).lerp(C(0xffffff), 0.6); hemi.groundColor.set(0xb09a78).multiplyScalar(0.25 + amb * 0.55);
    // below the horizon the same light acts as a dim moon from the opposite side
    const up = alt > -0.02;
    const ld = up ? dir : dir.clone().multiplyScalar(-1).setY(Math.max(0.35, -dir.y)).normalize();
    sun.color.copy(l); sun.intensity = up ? 3.0 * THREE.MathUtils.smoothstep(alt, -0.02, 0.25) + 0.05 : 0.6;
    sun.position.copy(focus).addScaledVector(ld, 220); sun.target.position.copy(focus);
    M.window.emissiveIntensity = night * 0.55; for (const m of M.shops) m.emissiveIntensity = 0.1 + night * 0.9; if (M.house) M.house.emissiveIntensity = night * 1.1; M.lamp.emissiveIntensity = night * 2.2;
    dome.position.copy(focus).setY(0);
    if (M.mountain) M.mountain.color.copy(b).lerp(a, 0.45).multiplyScalar(0.92);
    scene.environmentIntensity = 0.3; if (renderer) refreshEnv(renderer, hour);
    return night;
  }
  return { update, sun, uniforms };
}
