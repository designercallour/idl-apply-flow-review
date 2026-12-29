// Payment didn't go through, in two beats:
//   1. the team's badge flies to its place on IDL's wall, but it does not fit: it tries, slips off and sinks back
//   2. the steel badge with the crossed-out card arrives on its own, with the message
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), main = $('main'), content = $('content'), head = $('head'), hit = $('hit');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const metal = createBadge($('metal'));

// ── Motion ────────────────────────────────────────────────────────────────
const TOSS = { time: .95, high: 190, off: 30 };           // the team's flight: seconds, height towards the viewer in px, degrees off when it arrives
const TRY = .42;                                          // seconds it tries to turn into the frame before it slips
const HOLD = 1;                                           // how long the message has the screen before the details (Figma)
const NEAR = 1.5, RIM = 6;                                // how close the wall is, and how high the badge lies on the frame it does not fit
// Springs chase a goal. The soft start lets the goal itself move gently, so nothing begins or ends with a jerk.
// [speed in Hz, damping (1 = no bounce), soft start in s]
const SPRING = {
  rx: [1.7, .8, 0], ry: [1.25, .86, 0], rz: [2, .8, 0], z: [1.35, .95, 0], show: [2.2, 1, 0], drop: [1.05, 1, .06],   // the steel badge
  teamX: [.9, 1, .1], teamY: [.9, 1, .1], teamZ: [1.05, .95, .08], lift: [1, 1, .1], zoom: [1.1, .9, .05], wall: [1.15, 1, .06],
};
const S = {}, vel = {}, goal = {}, eased = {}, team = { y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
let phase, clock = 0, last = 0, running = false, grab = null, middle = 0, below = 500, ready = !metal;

function step(dt) {
  clock += dt;
  if (phase === 'toss') {
    const u = Math.min(1, clock / TOSS.time);
    team.z = TOSS.high * 6.75 * u * (1 - u) ** 2 + RIM * u * u * (3 - 2 * u);              // high early, then it floats down onto the frame
    team.y = below * (1 - u) ** 2.2;
    team.ry = -290 * (1 - u) ** 2.4;                      // it has turned to face you well before it lands
    team.rx = -30 * (1 - u) ** 2;
    team.rz = TOSS.off + 40 * (1 - u) ** 2.2;             // it does not get straight in time
    if (u === 1) miss();
  }
  if (phase === 'miss') {
    if (clock > TRY && !team.off) { team.off = true; goal.teamZ = 66; goal.teamX = -52; goal.teamY = 16; goal.lift = 95; goal.wall = 0; buzz(10); }
    if (team.off) {                                       // it slips off, back the way it came: slowly at first
      const u = Math.min(1, (clock - TRY) / .4); team.fall += 2300 * u * u * (3 - 2 * u) * dt; team.y += team.fall * dt;
      if (team.y > below + 24) arrive();
    }
  }
  for (const k in SPRING) {
    const held = grab && 'rxry'.includes(k), [hz, damping, soft] = held ? [5, .95, 0] : SPRING[k], w = 2 * Math.PI * hz;
    eased[k] += (goal[k] - eased[k]) * (soft ? 1 - Math.exp(-dt / soft) : 1);
    vel[k] += (w * w * (eased[k] - S[k]) - 2 * damping * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  if (phase === 'miss') { team.rx = S.teamX; team.ry = S.teamY; team.rz = S.teamZ; team.z = S.lift; }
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
  if (phase === 'toss' || phase === 'miss') {
    metal.drawWall(middle, S.zoom, -1, clamp(S.wall, 0, 1));
    metal.draw(team, middle, { gold: true, zoom: S.zoom });
  } else if (phase !== 'wait') {
    // after a skip the team's badge fades first, then the steel one comes: never both
    if (S.wall > .01 && metal) { metal.drawWall(middle, S.zoom, -1, S.wall); metal.draw(team, middle, { gold: true, zoom: S.zoom, fade: clamp(S.wall * 5 - 4, 0, 1) }); }
    metal.draw(S, S.drop - content.scrollTop, { fade: clamp(S.show, 0, 1) });
  }
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) { phase = app.dataset.phase = next; clock = 0; $('next').inert = next !== 'open'; }
function set(values) { Object.assign(S, values); for (const k in SPRING) if (k in values) { goal[k] = eased[k] = S[k]; vel[k] = 0; } }
function start() {
  if (!ready) return;
  clearTimeout(start.timer); grab = null; content.scrollTop = 0;
  app.classList.add('still'); app.classList.remove('on', 'open'); app.offsetWidth; app.classList.remove('still');
  set({ y: 0, z: 0, rx: 0, ry: 0, rz: 0, drop: middle, teamX: 0, teamY: 0, teamZ: 0, lift: 0, show: 0, zoom: NEAR, wall: 0 });
  Object.assign(team, { y: 0, z: 0, rx: 0, ry: 0, rz: 0, fall: 0, off: false });
  if (!metal) return arrive();
  if (reduced) return arrive();                           // straight to the message
  goal.wall = 1; team.y = below; setPhase('toss'); draw(); wake();
}
function miss() {
  setPhase('miss');
  set({ teamX: 0, teamY: 0, teamZ: TOSS.off, lift: RIM });
  goal.teamZ = 14; goal.lift = 2; goal.zoom = NEAR * .985;                    // it tries to turn into place, and the wall gives a little
  buzz(12);
}
function arrive() {
  setPhase('check');
  if (reduced || !metal) { app.classList.add('on'); set({ show: 1 }); S.touched = true; draw(); start.timer = setTimeout(open, HOLD * 1000 + 400); return; }
  set({ z: 105, ry: -78, rx: 14, rz: 0, show: S.wall > .3 ? -.9 : 0 }); goal.wall = 0; goal.z = goal.ry = goal.rx = 0; goal.show = 1; S.touched = false;
}
function touchdown() {
  S.touched = true; clock = 0;                            // the hold counts from the message
  app.classList.add('on');
  buzz(10);
  $('title').focus({ preventScroll: true });
}
function open() {
  setPhase('open'); goal.drop = 0;
  if (reduced || !metal) { S.drop = 0; app.classList.add('open'); draw(); } else wake();
}
function buzz(ms) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); }

// ── Touch ─────────────────────────────────────────────────────────────────
// In a hurry: a tap during the first beat goes straight to the message.
main.addEventListener('click', () => { if (!reduced && (phase === 'toss' || phase === 'miss')) arrive(); });
// The badge tilts with the finger and swings back.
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
  middle = Math.round(Math.max(0, (h - 183) / 2)); below = h - middle - 20;
  if (phase !== 'open') goal.drop = S.drop = middle;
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
