// Spot confirmed: the manager accepts, the team's banner drops from the rafters and hangs there,
// then it is hoisted away and the confirmed event page is underneath.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), stage = $('stage'), page = $('page');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const banner = createBanner($('cloth')), cloth = banner.cloth, moving = banner.works && !reduced;

// ── Feel ──────────────────────────────────────────────────────────────────
const LOWER = .42;                                        // seconds for the bar to come down
const HOLD = 1.9;                                          // how long the banner hangs after it has snapped tight
const AFTER_TOUCH = 1.4;                                  // and how long it stays after a finger lets go
const HOIST = 2600;                                       // how hard it is pulled up, px/s²
const WIND = 190;                                          // how much the air moves the cloth
const FINGER = 62;                                        // how wide a finger presses, px
const STEP = 1 / 360;

let phase, clock = 0, time = 0, last = 0, left = 0, running = false, ready = false;
let bar = 0, sink = 0, sinkV = 0, rest = 120, size = 1, finger = null, touched = 0;

function step(dt) {
  clock += dt; time += dt;
  if (phase === 'lower') {
    const u = Math.min(1, clock / LOWER);
    bar = -40 + (rest + 40) * (1 - (1 - u) ** 3);
    if (u === 1) setPhase('drop');
  }
  // the bar hangs on cables: the falling cloth pulls it down and it springs back
  sinkV += (-900 * sink - 22 * sinkV) * dt; sink += sinkV * dt;
  if (phase === 'drop' && cloth.hem() - bar > BANNER.h * .97) snap();
  if (phase === 'hang') {
    if (finger) touched = clock;
    if (!finger && clock > Math.max(HOLD, touched ? touched + AFTER_TOUCH : 0)) hoist();
  }
  if (phase === 'hoist') {
    bar -= HOIST * clock * dt;
    if (bar < -BANNER.h - 90) return finish();
  }
  if (finger) {                                           // it follows the pointer with a little weight and presses in
    const f = 1 - Math.exp(-34 * dt); finger.x += (finger.toX - finger.x) * f; finger.y += (finger.toY - finger.y) * f;
    finger.z += (FINGER * .02 - finger.z) * (1 - Math.exp(-16 * dt));
  }
  cloth.step(dt, bar + sink, { free: phase !== 'lower', wind: phase === 'hang' ? WIND : 0, finger, time });
}
function frame(now) {
  if (!running) return;
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  left += Math.min(.034, (now - last) / 1000) * speed; last = now;
  while (left >= STEP && running) { left -= STEP; step(STEP); }
  draw();
  if (running) requestAnimationFrame(frame);
}
function wake() { if (!running) { running = true; left = 0; last = performance.now(); requestAnimationFrame(frame); } }
function draw() { if (banner.works) banner.draw(bar + sink, size); }

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) {
  phase = app.dataset.phase = next; clock = 0;
  page.inert = next !== 'done'; $('sheet').inert = next !== 'ask';
}
function reset() {
  running = false; clearTimeout(reset.timer); finger = null; sink = sinkV = touched = 0;
  app.classList.add('still'); app.classList.remove('in'); $('main').scrollTop = 0;
  setPhase('ask'); app.offsetWidth; app.classList.remove('still');
}
function accept() {
  if (phase !== 'ask' || !ready) return;
  if (moving) { bar = -40; cloth.fold(bar); setPhase('lower'); wake(); return; }
  // the same moment as a still picture
  bar = rest; cloth.fold(bar);
  if (banner.works) for (let i = 0; i < 900; i++) cloth.step(STEP, bar, { free: true, wind: i > 300 ? WIND : 0, finger: null, time: i * STEP });
  setPhase('hang'); draw(); say();
  reset.timer = setTimeout(() => { hoist(); finish(); }, HOLD * 1000 + 600);
}
function snap() { setPhase('hang'); sinkV = 230; buzz(22); say(); }
function say() { $('title').focus({ preventScroll: true }); }
function hoist() { finger = null; app.classList.add('in'); setPhase('hoist'); }
function finish() {
  running = false; setPhase('done');
  $('confirmed').focus({ preventScroll: true });
  if (!reduced) { const t = $('tick'), all = t.getTotalLength(); t.animate([{ strokeDasharray: `0 ${all}` }, { strokeDasharray: `${all} 0` }], { duration: 260 / speed, easing: 'cubic-bezier(.3,.7,.2,1)' }); }
}
function buzz(ms) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); }

// ── Touch ─────────────────────────────────────────────────────────────────
$('accept').addEventListener('click', accept);
$('replay').addEventListener('click', reset);
function where(e) {
  const r = stage.getBoundingClientRect(), k = stage.offsetWidth / r.width;
  return { toX: ((e.clientX - r.left) * k - stage.offsetWidth / 2) / size, toY: (e.clientY - r.top) * k / size };
}
// On the banner a finger pushes the cloth. Beside it, a tap goes straight on.
stage.addEventListener('pointerdown', e => {
  if (phase !== 'hang' || e.button) return;
  const at = where(e);
  if (!moving || Math.abs(at.toX) > BANNER.w / 2 + 12 || at.toY > bar + BANNER.h + 20) { clearTimeout(reset.timer); hoist(); if (!moving) finish(); return; }
  finger = { x: at.toX, y: at.toY, z: FINGER * 1.6, r: FINGER, ...at };
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', e => { if (finger) Object.assign(finger, where(e)); });
for (const end of ['pointerup', 'pointercancel']) stage.addEventListener(end, () => { finger = null; });

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() {
  app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812));
  const w = stage.offsetWidth, h = stage.offsetHeight;
  size = clamp((h - 190) / 560, .6, 1.08); rest = Math.round((h - BANNER.h * size - 84) * .46 / size);
  if (phase === 'drop' || phase === 'hang') bar = rest;
  app.style.setProperty('--text', Math.round((rest + BANNER.h) * size + 36) + 'px');
  app.style.setProperty('--bar', rest * size + 'px'); app.style.setProperty('--size', size);
  banner.resize?.(w, h, w / 2, Math.min(3, Math.max(2, devicePixelRatio) * stage.getBoundingClientRect().width / w));
  draw();
}
app.style.setProperty('--speed', speed);
reset(); fit();
new ResizeObserver(fit).observe(stage);
document.fonts.load('900 27px Haas').then(() => banner.load('assets/crest.svg', 'assets/mark.svg', 'SEOUL SERIES')).then(flat => { $('flat').append(flat); ready = true; });
if (banner.works) {
  $('cloth').addEventListener('webglcontextlost', e => e.preventDefault());
  $('cloth').addEventListener('webglcontextrestored', () => { banner.restore(); fit(); });
} else app.classList.add('no-gl');
