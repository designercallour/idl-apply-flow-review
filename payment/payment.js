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
const TOSS = { time: 1, high: 210 };                      // the team's flight: seconds, height towards the viewer in px
const RIM = 9;                                            // it floats to just above its frame, and the last bit is the click
const STEP_BACK = .28, LEAVE = .75;                       // seconds after the team has locked in
const HOLD = 1.1;                                         // how long the message has the screen before the next steps
const NEAR = 1.5, FAR = .56;                              // how close the wall is
// Springs chase a goal. The soft start lets the goal itself move gently, so nothing begins or ends with a jerk.
// [speed in Hz, damping (1 = no bounce), soft start in s]
const SPRING = {
  rx: [1.7, .8, 0], ry: [1.25, .86, 0], rz: [2, .8, 0], z: [1.35, .95, 0], show: [2.2, 1, 0], drop: [1.05, 1, .06],   // the check
  teamX: [1.9, .5, 0], teamY: [1.9, .5, 0], lift: [2.6, .9, .02], zoom: [.95, 1, .1], wall: [1.15, 1, .06],
};
const S = {}, vel = {}, goal = {}, eased = {}, team = { y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
let phase, clock = 0, last = 0, running = false, grab = null, middle = 0, below = 500, wave = -1, ready = !metal;

function step(dt) {
  clock += dt;
  if (phase === 'toss') {
    const u = Math.min(1, clock / TOSS.time);
    team.z = TOSS.high * 6.75 * u * (1 - u) ** 2 + RIM * u * u * (3 - 2 * u);              // high early, then it floats down to its frame
    team.y = below * (1 - u) ** 2.2;
    team.ry = -290 * (1 - u) ** 2.4;                      // it has turned to face you well before it lands
    team.rx = -30 * (1 - u) ** 2;
    team.rz = 18 * (1 - u) ** 2.2;
    if (u === 1) dock();
  }
  if (phase === 'docked') {
    if (clock > STEP_BACK) goal.zoom = FAR;
    if (clock > LEAVE) goal.wall = 0;
    if (S.wall < .05) arrive();                            // the check never shares the screen with the team's badge
  }
  if (wave >= 0) wave += 560 * dt;
  for (const k in SPRING) {
    const held = grab && 'rxry'.includes(k), [hz, damping, soft] = held ? [5, .95, 0] : SPRING[k], w = 2 * Math.PI * hz;
    eased[k] += (goal[k] - eased[k]) * (soft ? 1 - Math.exp(-dt / soft) : 1);
    vel[k] += (w * w * (eased[k] - S[k]) - 2 * damping * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  if (phase === 'docked') { team.rx = S.teamX; team.ry = S.teamY; team.z = S.lift; }
  if (S.touched) goal.z = (grab ? 14 : 0) + 34 * Math.abs(Math.sin(S.ry * Math.PI / 180));                // it leaves the frame to turn
  if (S.z < 0) S.z = vel.z = 0;
  if (phase === 'check' && !S.touched && S.z < 9) touchdown();
  if (phase === 'check' && S.touched && clock > HOLD) open();
  if (phase === 'open' && S.drop < middle * .42) app.classList.add('open');     // the message has made room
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
  } else if (phase !== 'wait') {
    // after a skip the team's badge fades first, then the steel one comes: never both
    if (S.wall > .01) { metal.drawWall(middle, S.zoom, wave, S.wall); metal.draw(team, middle, { gold: true, zoom: S.zoom, fade: clamp(S.wall * 5 - 4, 0, 1) }); }
    metal.draw(S, S.drop - content.scrollTop, { fade: clamp(S.show, 0, 1) });
  }
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) { phase = app.dataset.phase = next; clock = 0; $('next').inert = next !== 'open'; }
function set(values) { Object.assign(S, values); for (const k in SPRING) if (k in values) { goal[k] = eased[k] = S[k]; vel[k] = 0; } }
function start() {
  if (!ready) return;
  clearTimeout(start.timer); grab = null; wave = -1; content.scrollTop = 0;
  app.classList.add('still'); app.classList.remove('on', 'open'); app.offsetWidth; app.classList.remove('still');
  set({ y: 0, z: 0, rx: 0, ry: 0, rz: 0, drop: middle, teamX: 0, teamY: 0, lift: 0, show: 0, zoom: NEAR, wall: 0 });
  Object.assign(team, { y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  if (!metal) return arrive();
  if (reduced) {                                          // the same two beats as still pictures
    set({ wall: 1, zoom: 1 }); setPhase('docked'); draw();
    start.timer = setTimeout(arrive, 1400);
    return;
  }
  goal.wall = 1; team.y = below; setPhase('toss'); draw(); wake();
}
function dock() {
  setPhase('docked'); team.rz = 0;
  set({ teamX: 0, teamY: 0, lift: RIM }); goal.lift = 0;  // the click: it drops the last bit into its frame
  vel.teamX = 46; vel.teamY = 30; vel.zoom = -.22;        // and the wall answers, just enough to feel it
  wave = 0;                                               // it runs out through the frames
  buzz(18);
}
function arrive() {
  setPhase('check');
  if (reduced || !metal) { app.classList.add('on'); set({ show: 1, wall: 0 }); S.touched = true; draw(); start.timer = setTimeout(open, HOLD * 1000 + 400); return; }
  set({ z: 105, ry: -78, rx: 14, rz: 0, show: S.wall > .3 ? -.9 : 0 }); goal.wall = goal.z = goal.ry = goal.rx = 0; goal.show = 1; S.touched = false;
}
function touchdown() {
  S.touched = true; clock = 0;                            // the hold counts from the message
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
for (const k in SPRING) S[k] = vel[k] = goal[k] = eased[k] = 0;
setPhase('wait'); fit();
new ResizeObserver(fit).observe(document.body);
if (metal) {
  Promise.all([metal.load('assets/crest.svg', 'assets/mark.svg'), document.fonts.ready]).then(() => {
    // draw everything once, invisibly: the first real frame then has nothing left to prepare
    metal.drawWall(middle, NEAR, -1, .002); metal.draw(team, middle, { gold: true, fade: .002 }); metal.draw(team, middle, { fade: .002 }); metal.clear();
    ready = true; setTimeout(start, 250); });
  $('metal').addEventListener('webglcontextlost', e => e.preventDefault());
  $('metal').addEventListener('webglcontextrestored', () => { metal.restore(); draw(); });
} else { app.classList.add('no-gl'); start(); }
