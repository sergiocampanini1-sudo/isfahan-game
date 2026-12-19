// Keyboard + mouse (pointer lock) and touch (left-side joystick, right-side drag to look, buttons).
export function createControls(canvas) {
  const st = { mx: 0, mz: 0, run: false, yaw: 0, pitch: 0, act: false, jump: false, touch: false };
  const keys = new Set();
  const clampPitch = () => (st.pitch = Math.max(-1.3, Math.min(1.3, st.pitch)));
  addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyE') st.act = true; if (e.code === 'Space') { st.jump = true; e.preventDefault(); } });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('click', () => { if (!st.touch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas || (e.buttons & 1 && !st.touch)) { st.yaw -= e.movementX * 0.0023; st.pitch -= e.movementY * 0.0023; clampPitch(); }
  });
  // touch
  const base = document.getElementById('knobBase'), knob = document.getElementById('knob');
  let moveId = null, lookId = null, ox = 0, oy = 0, lx = 0, ly = 0, jx = 0, jz = 0, runToggle = false;
  const onStart = (e) => {
    if (!st.touch) { st.touch = true; document.body.classList.add('touch'); }
    for (const t of e.changedTouches) {
      if (t.target.closest && t.target.closest('button,#panel')) continue;
      if (t.clientX < innerWidth * 0.45 && moveId === null) {
        moveId = t.identifier; ox = t.clientX; oy = t.clientY;
        base.style.display = 'block'; base.style.left = ox - 55 + 'px'; base.style.top = oy - 55 + 'px'; knob.style.transform = '';
      } else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
    e.preventDefault();
  };
  const onMove = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) {
        let dx = t.clientX - ox, dy = t.clientY - oy; const d = Math.hypot(dx, dy), m = 50;
        if (d > m) { dx *= m / d; dy *= m / d; }
        jx = dx / m; jz = dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`;
      } else if (t.identifier === lookId) {
        st.yaw -= (t.clientX - lx) * 0.005; st.pitch -= (t.clientY - ly) * 0.004; clampPitch(); lx = t.clientX; ly = t.clientY;
      }
    }
    e.preventDefault();
  };
  const onEnd = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === moveId) { moveId = null; jx = jz = 0; base.style.display = 'none'; }
      if (t.identifier === lookId) lookId = null;
    }
  };
  canvas.addEventListener('touchstart', onStart, { passive: false });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  canvas.addEventListener('touchend', onEnd); canvas.addEventListener('touchcancel', onEnd);
  const bRun = document.getElementById('bRun'), bAct = document.getElementById('bAct');
  bRun.addEventListener('touchstart', (e) => { runToggle = !runToggle; bRun.style.background = runToggle ? '#fff5' : ''; e.preventDefault(); });
  bAct.addEventListener('touchstart', (e) => { st.act = true; e.preventDefault(); });
  document.getElementById('bJump').addEventListener('touchstart', (e) => { st.jump = true; e.preventDefault(); });
  st.poll = () => {
    let x = jx, z = jz;
    if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
    if (keys.has('KeyA')) x -= 1;
    if (keys.has('KeyD')) x += 1;
    if (keys.has('ArrowLeft')) st.yaw += 0.03;
    if (keys.has('ArrowRight')) st.yaw -= 0.03;
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    st.mx = x; st.mz = z; st.run = runToggle || keys.has('ShiftLeft') || keys.has('ShiftRight');
    const a = st.act; st.act = false; st.jumped = st.jump; st.jump = false; return a;
  };
  return st;
}
