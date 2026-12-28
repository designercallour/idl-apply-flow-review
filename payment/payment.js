// Payment complete, in two beats:
//   1. the team's gold badge flies in and takes its place on IDL's wall of frames
//   2. the wall steps back and the check arrives on its own, with the message
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), main = $('main'), content = $('content'), head = $('head'), hit = $('hit');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const metal = createBadge($('metal'));

// ── Motion ────────────────────────────────────────────────────────────────
const TOSS = { time: .95, high: 210 };                    // the team's flight: seconds, height towards the viewer in px
const STEP_BACK = .3, LEAVE = 1.05;                       // seconds after the team has locked in
const HOLD = 1.1;                                         // how long the message has the screen before the next steps
const NEAR = 1.5, FAR = .56;                              // how close the wall is
const GRAVITY = 1500, BOUNCE = .2;
// Springs chase a goal. [speed in Hz, damping (1 = no bounce)]
const SPRING = {
  rx: [3.4, .34], ry: [2.4, .6], rz: [3, .5], z: [3.2, .8], drop: [1.25, .95],   // the check
  teamX: [4.2, .32], teamY: [4.2, .32], zoom: [.95, .92], wall: [2.2, 1],
};
const S = {}, vel = {}, goal = {}, team = { y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
let phase, clock = 0, last = 0, running = false, grab = null, middle = 0, below = 500, falling = false, wave = -1, ready = !metal;

// Falls onto the frame and bounces until it lies still. True on the first touch.
function fall(b, dt) {
  b.v -= GRAVITY * dt; b.z += b.v * dt;
  if (b.z > 0) return false;
  const first = !b.touched; b.touched = true;
  b.z = 0; b.v *= -BOUNCE; if (b.v < 26) { b.v = 0; b.still = true; }
  return first;
}
function step(dt) {
  clock += dt;
  if (phase === 'toss') {
    const u = Math.min(1, clock / TOSS.time);
    team.z = 4 * TOSS.high * u * (1 - u);
    team.y = below * (1 - u) ** 2.1;
    team.ry = -290 * (1 - u) ** 2.2;                      // it has turned to face you well before it lands
    team.rx = -34 * (1 - u) * Math.cos(u * 5);
    team.rz = 18 * (1 - u) ** 2;
    if (u === 1) dock();
  }
  if (phase === 'docked') {
    if (!team.still) fall(team, dt);
    if (clock > STEP_BACK) goal.zoom = FAR;
    if (clock > LEAVE) goal.wall = 0;
    if (S.wall < .3) arrive();
  }
  if (wave >= 0) wave += 560 * dt;
  for (const k in SPRING) {
    if (k === 'z' && falling) continue;
    const [hz, damping] = SPRING[k], held = grab && 'rxry'.includes(k), w = 2 * Math.PI * (held ? 7 : hz);
    vel[k] += (w * w * (goal[k] - S[k]) - 2 * (held ? .9 : damping) * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  if (phase === 'docked') { team.rx = S.teamX; team.ry = S.teamY; }
  if (falling) {
    if (fall(S, dt)) touchdown();
    if (S.still) falling = false;
  } else {
    goal.z = (grab ? 14 : 0) + 34 * Math.abs(Math.sin(S.ry * Math.PI / 180));   // it leaves the frame to turn
    if (S.z < 0) S.z = vel.z = 0;
  }
  if (phase === 'check' && S.touched && clock > HOLD) open();
  if (phase === 'open' && S.drop < middle * .14) app.classList.add('open');     // the message has made room
}
function frame(now) {
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, (now - last) / 1000) * speed; last = now;
  const n = Math.ceil(dt * 480);
  for (let i = 0; i < n; i++) step(dt / n);
  draw();
  if (grab || phase !== 'open' || Object.keys(SPRING).some(k => Math.abs(vel[k]) > .05 || Math.abs(goal[k] - S[k]) > .02)) requestAnimationFrame(frame);
  else running = false;
}
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
function draw() {
  head.style.setProperty('--drop', S.drop + 'px');
  if (!metal) return;
  metal.clear();
  if (phase === 'toss' || phase === 'docked') {
    metal.drawWall(middle, S.zoom, wave, clamp(S.wall, 0, 1));
    metal.draw(team, middle, { gold: true, zoom: S.zoom, fade: phase === 'toss' ? 1 : clamp(S.wall, 0, 1) });
  } else if (phase !== 'wait') metal.draw(S, S.drop - content.scrollTop);
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) { phase = app.dataset.phase = next; clock = 0; $('next').inert = next !== 'open'; }
function set(values) { Object.assign(S, values); for (const k in SPRING) if (k in values) { goal[k] = S[k]; vel[k] = 0; } }
function start() {
  if (!ready) return;
  clearTimeout(start.timer); grab = null; falling = false; wave = -1; content.scrollTop = 0;
  app.classList.add('still'); app.classList.remove('on', 'open'); app.offsetWidth; app.classList.remove('still');
  set({ y: 0, z: 0, rx: 0, ry: 0, rz: 0, drop: middle, teamX: 0, teamY: 0, zoom: NEAR, wall: 0 });
  Object.assign(team, { y: 0, z: 0, rx: 0, ry: 0, rz: 0, v: 0, touched: false, still: false });
  if (!metal) return arrive();
  if (reduced) {                                          // the same two beats as still pictures
    set({ wall: 1, zoom: 1 }); setPhase('docked'); draw();
    start.timer = setTimeout(arrive, 1400);
    return;
  }
  goal.wall = 1; team.y = below; setPhase('toss'); draw(); wake();
}
function dock() {
  Object.assign(team, { y: 0, z: 0, rz: 0, v: 4 * TOSS.high / TOSS.time * BOUNCE });
  setPhase('docked');
  vel.teamX = 210; vel.teamY = 130;                       // it rocks as it locks in
  vel.zoom = -.9;                                         // the wall takes the hit, and it runs out through the frames
  wave = 0;
  buzz(18);
}
function arrive() {
  setPhase('check');
  if (reduced || !metal) { app.classList.add('on'); draw(); start.timer = setTimeout(open, HOLD * 1000 + 400); return; }
  set({ z: 120, ry: -88, rx: 18, rz: 0, wall: 0 }); goal.ry = goal.rx = 0;
  Object.assign(S, { v: 0, touched: false, still: false }); falling = true;
}
function touchdown() {
  vel.rx += 120; vel.drop = 90; clock = 0;               // the hold counts from the message
  app.classList.add('on');
  buzz(10);
  $('title').focus({ preventScroll: true });
  // the frame closes round the check: one line runs both ways from the bottom and fades back to olive
  const el = $('lock'), all = el.getTotalLength();
  el.animate([
    { opacity: 1, strokeDasharray: `0 ${all}`, strokeDashoffset: -all / 2, offset: 0, easing: 'cubic-bezier(.2,.7,.2,1)' },
    { opacity: 1, strokeDasharray: `${all} 0`, strokeDashoffset: 0, offset: .42 },
    { opacity: 0, strokeDasharray: `${all} 0`, strokeDashoffset: 0, offset: 1 }], { duration: 900 / speed });
}
function open() {
  setPhase('open'); goal.drop = 0;
  if (reduced || !metal) { S.drop = 0; app.classList.add('open'); draw(); } else wake();
}
function buzz(ms) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); }

// ── Touch ─────────────────────────────────────────────────────────────────
// In a hurry: a tap during the first beat goes straight to the message.
main.addEventListener('click', () => { if (!reduced && (phase === 'toss' || phase === 'docked')) arrive(); });
// The check tilts with the finger and swings back.
hit.addEventListener('pointerdown', e => {
  if (reduced || !metal) return;
  grab = { x: e.clientX, y: e.clientY }; hit.setPointerCapture(e.pointerId); wake();
});
hit.addEventListener('pointermove', e => {
  if (!grab) return;
  goal.ry = clamp((e.clientX - grab.x) * .9, -62, 62); goal.rx = clamp((grab.y - e.clientY) * .9, -62, 62);
});
const letGo = () => { if (grab) { grab = null; goal.rx = goal.ry = 0; wake(); } };
hit.addEventListener('pointerup', letGo);
hit.addEventListener('pointercancel', letGo);
content.addEventListener('scroll', () => { if (!running) draw(); });
$('replay').addEventListener('click', start);

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() {
  app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812));
  const w = main.clientWidth, h = main.clientHeight, ratio = Math.max(2, devicePixelRatio) * main.getBoundingClientRect().width / w;
  middle = Math.round(Math.max(0, (h - 174) * .593 - 24)); below = h - middle - 20;
  if (phase !== 'open') goal.drop = S.drop = middle;
  app.querySelector('.rays').style.top = 24 + 48 + middle + 'px';
  metal?.resize(w * ratio, h * ratio, w / 2, 24 + 48, ratio);
  draw();
}
app.style.setProperty('--speed', speed);
for (const k in SPRING) S[k] = vel[k] = goal[k] = 0;
setPhase('wait'); fit();
new ResizeObserver(fit).observe(document.body);
if (metal) {
  Promise.all([metal.load('assets/crest.svg', 'assets/mark.svg'), document.fonts.ready]).then(() => { ready = true; setTimeout(start, 250); });
  $('metal').addEventListener('webglcontextlost', e => e.preventDefault());
  $('metal').addEventListener('webglcontextrestored', () => { metal.restore(); draw(); });
} else { app.classList.add('no-gl'); start(); }
