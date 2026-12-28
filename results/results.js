// Results coming soon: the trophy turns slowly with the points of light round it, exactly as in Figma.
// It is a real object, so a finger can turn it; let go and it eases back into its slow turn.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), main = $('main'), hit = $('hit');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const trophy = createTrophy($('trophy'));

// ── Feel ──────────────────────────────────────────────────────────────────
const FRONT = -.4 * 180 / Math.PI;                        // the angle Figma starts at
const IDLE = 360 / 5.76;                                  // degrees a second: one turn in 5.76 s, as in Figma
const EASE = 1.6;                                         // how fast it eases back into the slow turn after a finger
const TURN = 1.5;                                         // degrees per px of finger
const FASTEST = 360;                                      // degrees a second it can leave the finger with

const S = { yaw: FRONT, v: 0, swirl: 0 };
let grab = null, last = 0, running = false, ready = false, rays = 8;

function step(dt) {
  if (grab) {                                             // it follows the finger with a little weight
    const w = 2 * Math.PI * 7;
    S.v += (w * w * (grab.yaw - S.yaw) - 1.8 * w * S.v) * dt;
  } else S.v += ((reduced ? 0 : IDLE) - S.v) * (1 - Math.exp(-EASE * dt));
  S.yaw += S.v * dt;
  if (!reduced) S.swirl += IDLE / 360 * dt;               // the points of light never hurry
}
function frame(now) {
  const gap = now - last; last = now;
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, gap / 1000) * speed, n = Math.ceil(dt * 240);
  for (let i = 0; i < n; i++) step(dt / n);
  draw();
  if (reduced && !grab && Math.abs(S.v) < .5) running = false; else requestAnimationFrame(frame);
}
// Always full resolution. A phone that needs too long for one picture gets half the rays, which is hard to tell apart.
// It times the drawing itself, not the gap between frames: a hidden or busy browser must not make the trophy blurry.
function choose() {
  trophy.time(draw); rays = 8;                            // the first picture is always slow
  if (Math.min(trophy.time(draw), trophy.time(draw), trophy.time(draw)) > 11) rays = 4;
}
function wake() { if (!running && ready) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
function draw() { if (ready) trophy.draw({ yaw: S.yaw * Math.PI / 180, swirl: S.swirl, rays }); }
function start() {
  if (!ready) return;
  grab = null; app.classList.remove('held');
  Object.assign(S, { yaw: FRONT, v: reduced ? 0 : IDLE, swirl: 0 }); draw(); wake();
}

// ── Touch ─────────────────────────────────────────────────────────────────
hit.addEventListener('pointerdown', e => {
  if (e.button) return;
  grab = { x: e.clientX, from: S.yaw, yaw: S.yaw };
  hit.setPointerCapture(e.pointerId); app.classList.add('held'); wake();
});
hit.addEventListener('pointermove', e => { if (grab) grab.yaw = grab.from - (e.clientX - grab.x) * TURN; });
function letGo() { if (grab) { grab = null; app.classList.remove('held'); S.v = clamp(S.v, -FASTEST, FASTEST); } }
hit.addEventListener('pointerup', letGo);
hit.addEventListener('pointercancel', letGo);
$('replay').addEventListener('click', start);

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() {
  app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812));
  if (!trophy) return;
  const w = main.clientWidth, y = hit.offsetTop + hit.offsetHeight / 2 - 5, h = y + 150;
  const ratio = Math.min(3, Math.max(2, devicePixelRatio) * main.getBoundingClientRect().width / main.offsetWidth);
  $('trophy').style.height = h + 'px';
  trophy.resize(w, h, w / 2 - .5, y, ratio); draw();
}
fit();
new ResizeObserver(fit).observe(main);
if (trophy) {
  trophy.load(IDL_MARK, '1ST', '700 330px Carbon').then(() => { ready = true; choose(); start(); });
  $('trophy').addEventListener('webglcontextlost', e => e.preventDefault());
  $('trophy').addEventListener('webglcontextrestored', () => { trophy.restore(); draw(); });
} else app.classList.add('no-gl');
