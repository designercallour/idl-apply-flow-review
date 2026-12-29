// Team created: the emblem lifts off the logo → it is pressed into a blank gold badge → the badge flies off → the check.
// The badge is the one that takes its place on IDL's wall in Payment complete.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), main = $('main'), form = $('form'), touch = $('touch'), tilt = $('tilt'), flyer = $('flyer');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const metal = createBadge($('metal'));

// ── Motion ────────────────────────────────────────────────────────────────
// Distances are Figma px, 0,0 is where the badge hangs and where the check lands. turn = degrees, 0 is the front of the badge.
const TALL = 204;                               // height of the badge
const FROM = -265;                              // it comes up from below, turning
const RISE = .22, PRESS = 1.16;                 // seconds until the badge comes up, and until the emblem comes down on it
const HIGH = 215;                               // how far above the badge the emblem waits
const ZOOM = TALL / 84, FLOAT = 36;             // 84 = its height on IDL's wall; it hangs a little in front of the screen
const LOOK = 1.9;                               // how long the badge stays when nobody touches it
// Springs chase a goal, so each move flows into the next. [speed in Hz, damping (1 = no bounce)]
const SPRING = {
  fly: [1.35, .95], lift: [1.5, .85],                               // the emblem: from the form to above the badge
  y: [1.05, .86], turn: [.95, .9], rx: [2.4, .42],                                 // round its axis, and nodding
  raise: [3.6, .4], thump: [4.2, .34],                              // the emblem rises out of the metal, and the badge feels it
  crx: [3.4, .34], cry: [2.4, .6], cz: [3.2, .8],                   // the check
};
const REST = { ...Object.fromEntries(Object.keys(SPRING).map(k => [k, 0])) };
const S = { ...REST, fade: 0 }, goal = {}, vel = {};
let ready = !metal, phase, clock = 0, last = 0, running = false, hand = null, turn = null, front = 0, check = 'away', mid = { x: 187, y: 258 }, low = 600, from = null, to = null, art = null;

function set(values) { for (const k in values) { S[k] = values[k]; if (k in SPRING) { goal[k] = values[k]; vel[k] = 0; } } }

function step(dt) {
  clock += dt;
  if (phase === 'ready' && !hand) { goal.turn = front - 6 + 9 * Math.sin(clock * 2.1); goal.rx = -5 * Math.sin(clock * 1.5); }       // it hangs loosely, so light keeps sliding over the gold
  for (const k in SPRING) {
    if (k === 'cz' && check === 'falling' || k === 'y' && phase === 'leaving' || k === 'lift' && phase === 'pressing') continue;
    const held = hand && (k === 'turn' || k === 'rx') || turn && 'crxcry'.includes(k), [hz, damping] = held ? [7, .95] : SPRING[k], w = 2 * Math.PI * hz;
    vel[k] += (w * w * (goal[k] - S[k]) - 2 * damping * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  if (phase !== 'form') S.fade = Math.min(1, S.fade + dt / .34);
  if (phase === 'lifting' && clock > RISE) goal.y = goal.turn = goal.rx = 0;
  if (phase === 'lifting' && clock > PRESS) { setPhase('pressing'); vel.lift = 120; }                       // it takes a small swing
  if (phase === 'pressing') { vel.lift -= 9000 * dt; S.lift += vel.lift * dt; if (S.lift <= 0) stamp(); }
  if (phase === 'ready' && !hand && clock > LOOK) leave();
  if (phase === 'leaving' && check === 'away') {
    vel.y -= 5400 * dt; S.y += vel.y * dt;
    if (S.y < -mid.y - TALL * .75) arrive();                                // the check never shares the screen with the team's badge
  }
  if (check !== 'away') land(dt);
}
function stamp() {
  setPhase('ready'); set({ lift: 0 }); front = 0; goal.raise = 1; vel.raise = 9; vel.thump = -3.4; vel.rx = 230; vel.turn += 60; buzz(18);
}
function leave() {
  setPhase('leaving'); hand = null; vel.y = 330;                      // it dips first, like a hand taking a swing
  goal.turn = front + 200; goal.rx = 46;
}
function arrive() { check = 'falling'; set({ cz: 120, cry: -88, crx: 18 }); goal.cry = goal.crx = 0; }
function land(dt) {
  if (check === 'falling') {                                          // falls into its frame, one small bounce
    vel.cz -= 1500 * dt; S.cz += vel.cz * dt;
    if (S.cz <= 0) {
      S.cz = 0;
      if (!app.classList.contains('on')) message();
      vel.cz *= -.2; if (vel.cz < 26) { vel.cz = 0; check = 'landed'; }
    }
  } else {
    goal.cz = (turn ? 14 : 0) + 34 * Math.abs(Math.sin(S.cry * Math.PI / 180));        // it leaves the frame to turn
    if (S.cz < 0) S.cz = vel.cz = 0;
  }
}
function message() {
  setPhase('created'); vel.crx += 120; buzz(10);
  app.classList.add('on'); $('result').inert = false;
  $('title').focus({ preventScroll: true });
  // the frame closes round the check: one line runs both ways from the bottom and fades back to olive
  const el = $('lock'), all = el.getTotalLength();
  el.animate([
    { opacity: 1, strokeDasharray: `0 ${all}`, strokeDashoffset: -all / 2, offset: 0, easing: 'cubic-bezier(.2,.7,.2,1)' },
    { opacity: 1, strokeDasharray: `${all} 0`, strokeDashoffset: 0, offset: .42 },
    { opacity: 0, strokeDasharray: `${all} 0`, strokeDashoffset: 0, offset: 1 }], { duration: 900 / speed });
}
function buzz(ms) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); }

function frame(now) {
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, (now - last) / 1000) * speed; last = now;
  const n = Math.ceil(dt * 480);
  for (let i = 0; i < n; i++) step(dt / n);
  draw();
  const busy = hand || turn || !['form', 'created'].includes(phase) || check === 'falling' || Object.keys(SPRING).some(k => Math.abs(vel[k]) > .02 || Math.abs(goal[k] - S[k]) > .01);
  if (busy) requestAnimationFrame(frame); else running = false;
}
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

function draw() {
  form.style.opacity = 1 - S.fade; form.style.visibility = S.fade === 1 ? 'hidden' : ''; $('logo').style.visibility = phase === 'form' ? '' : 'hidden';
  if (!metal) return;
  const pressed = !['form', 'lifting', 'pressing'].includes(phase), flying = !pressed && phase !== 'form';
  flyer.style.visibility = flying ? 'visible' : 'hidden';
  if (flying) {                                                       // its middle and width go from the form to the badge, nearer to the eye = larger
    const mix = k => from[k] + (to[k] - from[k]) * S.fly, near = 620 / (620 - S.lift), w = mix('w') * near;
    flyer.style.transform = `translate(${mix('x') - w / 2}px,${mix('y') - w * art.h / art.w / 2 - S.lift * .06}px) scale(${w / art.w})`;
  }
  metal.clear();
  if (check !== 'away') metal.draw({ y: 0, z: S.cz, rx: S.crx, ry: S.cry, rz: 0 }, 0);
  else if (phase !== 'form') metal.draw({ y: S.y, z: FLOAT + clamp(-S.y * .7, 0, 170), rx: S.rx, ry: S.turn, rz: 0 }, 0, { gold: true, zoom: ZOOM * (1 + S.thump * .05), raised: S.raise, emblem: +pressed });
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) { phase = app.dataset.phase = next; clock = 0; form.inert = next !== 'form'; }
function reset() {
  clearTimeout(reset.timer); hand = turn = null; check = 'away';
  app.classList.add('still'); app.classList.remove('on'); app.offsetWidth; app.classList.remove('still');
  $('scroll').scrollTop = 0; $('result').inert = true;
  set({ ...REST, fade: 0 }); setPhase('form'); draw();
}
function create() {
  if (phase !== 'form') return;
  if (!metal) return finish();
  if (!ready) return;                                                 // shortcut: the tap is ignored until the logo is loaded (about 0.1 s), queue it if logos get heavier
  if (reduced) {                                                      // the same story as two still pictures
    set({ fade: 1, raise: 1 }); setPhase('ready'); draw(); reset.timer = setTimeout(finish, 1300);
    return;
  }
  // pick the emblem up exactly where it is in the form
  const l = $('logo').getBoundingClientRect(), m = main.getBoundingClientRect(), k = m.width / main.clientWidth, u = 110;
  from = { x: (l.x - m.x) / k + art.logo.x * u, y: Math.max((l.y - m.y) / k + art.logo.y * u, -60), w: art.logo.w * u };
  const face = 54 * ZOOM * 620 / (620 - FLOAT - 3);                   // the face of the badge as it is seen
  to = { x: mid.x + (art.face.x - .5) * face, y: mid.y + (art.face.y - .5) * face, w: art.face.w * face };
  set({ ...REST, fade: 0, y: low, turn: FROM, rx: 24 }); front = 0;
  goal.fly = 1; goal.lift = HIGH;
  setPhase('lifting'); draw(); wake();
}
// Straight to the message: reduced motion, no WebGL2, or somebody in a hurry.
function finish() {
  hand = null;
  if (reduced || !metal) { S.fade = 1; setPhase('leaving'); check = 'landed'; message(); vel.crx = 0; draw(); return; }
  if (phase === 'lifting' || phase === 'pressing') { S.fade = 1; setPhase('leaving'); arrive(); } else leave();
}

// ── The emblem ────────────────────────────────────────────────────────────
// Everything on the logo that has another colour than its background, not just a lighter or darker one.
function emblem(g, n, reach, bg) {
  const image = g.getImageData(0, 0, n, n), d = image.data, mask = new Uint8ClampedArray(n * n), len = bg.reduce((s, v) => s + v * v, 0) || 1;
  let l = n, r = 0, t = n, b = 0, vague = 0, all = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (Math.hypot(x - n / 2, y - n / 2) > n / 2 * reach) continue;
    const o = (y * n + x) * 4, m = clamp((d[o] * bg[0] + d[o + 1] * bg[1] + d[o + 2] * bg[2]) / len, .45, 1.15);
    const far = Math.hypot(d[o] - m * bg[0], d[o + 1] - m * bg[1], d[o + 2] - m * bg[2]) / 255;
    all++; if (far > .07 && far < .25) vague++;
    mask[y * n + x] = clamp((far - .18) / .3, 0, 1) * 255;
    if (far > .33) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
  }
  return { image, mask, l, r, t, b, clear: r > l && vague / all < .15 };
}
function cutOut(face) {
  const n = 440, bare = $('bare').getContext('2d', { willReadFrequently: true }), f = face.getContext('2d'), bg = [...f.getImageData(256, 482, 1, 1).data].slice(0, 3);
  bare.drawImage($('logo'), 0, 0, n, n);
  let on = emblem(f, 512, .9, bg), off = emblem(bare, n, .8, bg);
  if (!on.clear || !off.clear) {                                      // a photo has no emblem: then its whole middle is lifted, with a soft edge
    on = soft(on, 512, .72); off = soft(off, n, .53);
  }
  const box = (e, n) => ({ x: (e.l + e.r) / 2 / n, y: (e.t + e.b) / 2 / n, w: (e.r - e.l) / n });
  art = { w: on.r - on.l + 4, h: on.b - on.t + 4, face: box(on, 512), logo: box(off, n) };
  for (const it of [art.face, art.logo]) it.w *= art.w / (art.w - 4);
  for (let i = 0; i < on.mask.length; i++) on.image.data[i * 4 + 3] = on.mask[i];
  flyer.width = art.w; flyer.height = art.h; flyer.getContext('2d').putImageData(on.image, 2 - on.l, 2 - on.t);
  // what stays in the form: the logo without its emblem, each row filled from its two sides
  const d = off.image.data, near = 5;
  for (let y = off.t - near; y < off.b + near; y++) {
    const a = (y * n + Math.max(0, off.l - near)) * 4, b = (y * n + Math.min(n - 1, off.r + near)) * 4, w = (b - a) / 4;
    for (let x = 1; x < w; x++) for (let c = 0; c < 3; c++) d[a + x * 4 + c] = d[a + c] + (d[b + c] - d[a + c]) * x / w;
  }
  bare.putImageData(off.image, 0, 0);
}
function soft(e, n, reach) {
  const r = n / 2 * reach; e.l = e.t = Math.round(n / 2 - r); e.r = e.b = Math.round(n / 2 + r);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) e.mask[y * n + x] = clamp((1 - Math.hypot(x - n / 2, y - n / 2) / r) * 5, 0, 1) * 255;
  return e;
}

// ── Touch ─────────────────────────────────────────────────────────────────
// A finger turns the badge. Let go with a swing and it spins, and it always comes back to its front.
// A short tap goes straight to the message.
touch.addEventListener('pointerdown', e => {
  if (reduced || !metal) return;
  hand = { x: e.clientX, y: e.clientY, at: e.timeStamp, from: S.turn, moved: false }; touch.setPointerCapture(e.pointerId);
  if (phase !== 'ready') hand.early = true; else { goal.turn = S.turn; wake(); }
});
touch.addEventListener('pointermove', e => {
  if (!hand || hand.early) return;
  const dx = e.clientX - hand.x, dy = e.clientY - hand.y; if (Math.hypot(dx, dy) > 6) hand.moved = true;
  goal.turn = hand.from + dx * .9; goal.rx = clamp(-dy * .7, -55, 55);
});
touch.addEventListener('pointerup', e => {
  if (!hand) return;
  const tap = !hand.moved && e.timeStamp - hand.at < 250; letGo();
  if (tap) finish();
});
touch.addEventListener('pointercancel', letGo);
function letGo() {
  if (!hand) return;
  if (!hand.early) { front = 360 * Math.round((S.turn + vel.turn * .22) / 360); goal.rx = 0; clock = 0; }
  hand = null;
}

// The check tilts with the finger and swings back.
tilt.addEventListener('pointerdown', e => {
  if (reduced || !metal || check !== 'landed') return;
  turn = { x: e.clientX, y: e.clientY }; tilt.setPointerCapture(e.pointerId); wake();
});
tilt.addEventListener('pointermove', e => {
  if (!turn) return;
  goal.cry = clamp((e.clientX - turn.x) * .9, -62, 62); goal.crx = clamp((turn.y - e.clientY) * .9, -62, 62);
});
for (const n of ['pointerup', 'pointercancel']) tilt.addEventListener(n, () => { if (turn) { turn = null; goal.crx = goal.cry = 0; } });



form.addEventListener('submit', e => { e.preventDefault(); create(); });
$('replay').addEventListener('click', reset);

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() {
  app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812));
  const w = main.clientWidth, h = main.clientHeight, ratio = Math.max(2, devicePixelRatio) * main.getBoundingClientRect().width / w;
  const drop = Math.round(Math.max(16, (h - 240) / 2));
  mid = { x: w / 2, y: drop + 48 }; low = h - mid.y + TALL * .7;
  app.style.setProperty('--drop', drop + 'px');
  metal?.resize(w * ratio, h * ratio, mid.x, mid.y, ratio);
  draw();
}
app.style.setProperty('--speed', speed);
set(REST); setPhase('form'); fit();
new ResizeObserver(fit).observe(document.body);
if (metal) {
  Promise.all([metal.load('assets/crest.svg'), $('logo').decode()]).then(([face]) => { cutOut(face); ready = true; });
  $('metal').addEventListener('webglcontextlost', e => e.preventDefault());
  $('metal').addEventListener('webglcontextrestored', () => { metal.restore(); draw(); });
} else app.classList.add('no-gl');
