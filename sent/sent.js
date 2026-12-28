// Application sent: the form becomes a sheet → it folds into IDL's envelope → flick it away → the check.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), main = $('main'), scene = $('scene'), form = $('form'), foot = $('foot'), hit = $('hit'), tilt = $('tilt'), content = $('content');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const badge = createBadge($('check')), paper = badge && createPaper($('paper'));

// ── Motion ────────────────────────────────────────────────────────────────
// Distances are Figma px. sheet = the application, env = the envelope, both 0 where the closed envelope rests.
const READ = 104, FOLDED = -90, WAITS = 104;    // the sheet flat, the sheet folded, the open envelope below it
const LOOK = .95;                               // seconds from the tap until the sheet starts to fold
const TOSS = { time: .52, high: 170, turn: -150 };  // the wax: seconds in the air, height towards the viewer, how far it turns
const PATIENCE = 1.9;                           // seconds the sealed envelope waits for a finger, then it goes by itself
const HOLD = 1;                                 // how long the message has the screen before the next steps (Figma)
const GONE = -640;                              // the envelope has left the screen
// Springs chase a goal, so each move flows into the next. [speed in Hz, damping (1 = no bounce), soft start in s]
const SPRING = {
  sy: [1.35, .84, .06], lean: [2.2, .6, 0], sway: [1.3, .42, 0],
  unfold: [1.3, .95, .1], sheetBend: [3.2, .34, 0],                 // top half of the sheet, 180 flat to 0 folded
  ex: [2.2, .6, 0], ey: [1.35, .88, .08], ez: [3.4, .5, 0],
  tx: [2.4, .55, 0], ty: [2.4, .55, 0], spin: [2, .5, 0],
  flap: [1.35, .95, .08], flapBend: [4.5, .36, 0],                  // 180 open to 0 closed
  flex: [6, .3, 0],                                                 // the envelope bows in the air
  crx: [3.4, .34, 0], cry: [2.4, .6, 0], cz: [3.2, .8, 0],          // the check
};
const REST = { ...Object.fromEntries(Object.keys(SPRING).map(k => [k, 0])), unfold: 180, flap: 180, waxed: false, wax: 0, waxY: 0, waxTurn: 0 };
const S = { ...REST }, goal = {}, eased = {}, vel = {};
let ready = !paper, phase, beat = '', clock = 0, last = 0, running = false, grab = null, turn = null, low = 600, gone = true, check = 'away';

function set(values) { for (const k in values) { S[k] = values[k]; if (k in SPRING) { goal[k] = eased[k] = values[k]; vel[k] = 0; } } }

function step(dt) {
  clock += dt;
  goal.sheetBend = clamp(-vel.unfold * .085, -48, 48);               // paper gives way to the air: the faster, the more it curves
  goal.flapBend = clamp(-vel.flap * .075, -42, 42);
  goal.lean = beat ? clamp(-vel.sy * .012, -8, 8) : 0;
  goal.flex = gone ? 0 : clamp(vel.ey * .011, -20, 14);
  for (const k in SPRING) {
    if (phase === 'sending' && !gone && (k === 'ex' || k === 'ey' || k === 'ez')) continue;
    if (k === 'cz' && check === 'falling') continue;
    const held = grab && 'exeyspin'.includes(k) || turn && 'crxcry'.includes(k);
    const [hz, damping, soft] = SPRING[k], w = 2 * Math.PI * (held ? 7 : hz);
    eased[k] += (goal[k] - eased[k]) * (soft && !held ? 1 - Math.exp(-dt / soft) : 1);
    vel[k] += (w * w * (eased[k] - S[k]) - 2 * (held ? .95 : damping) * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  if (phase === 'folding') fold(dt);
  if (phase === 'ready') wait();
  if (phase === 'sending' && !gone) fly(dt);
  if (check !== 'away') land(dt);
  if (phase === 'sent' && check === 'landed' && clock > HOLD) open();
}

function fold(dt) {
  if (beat === 'rise' && clock > LOOK) { beat = 'fold'; goal.unfold = -25; goal.sy = FOLDED; goal.ey = WAITS; vel.sway = 9; }
  if (beat === 'fold' && S.unfold < 7) { beat = 'slip'; goal.sy = goal.ey = 0; }
  if (S.unfold < 0) { S.unfold = goal.unfold = eased.unfold = 0; vel.unfold *= -.12; }      // the goal lies past flat, so it arrives with speed
  if (beat === 'slip' && S.ey - S.sy < 5) { beat = 'close'; goal.flap = -45; }
  if (S.flap < 0) {
    S.flap = goal.flap = eased.flap = 0; vel.flap *= -.1;
    if (beat === 'close') { beat = 'wax'; vel.ez = -70; vel.tx = 26; clock = 0; buzz(8); }   // the flap claps shut
  }
  if (beat === 'wax') {
    const u = Math.min(1, clock / TOSS.time);
    S.waxed = true; S.wax = 4 * TOSS.high * u * (1 - u); S.waxY = low * (1 - u) ** 2; S.waxTurn = TOSS.turn * (1 - u) ** 1.7;
    if (u === 1) {                                                    // the wax is pressed on: the whole envelope takes it
      beat = ''; vel.ez = -430; vel.tx = 48; vel.ty = 20; vel.flex = 260; vel.spin = -10;
      setPhase('ready'); buzz(18);
    }
  }
}
function wait() {
  if (grab) return;
  if (beat === '' && clock > .75) { beat = 'nudge'; vel.ey = -210; vel.tx += 40; }     // it hops up: that way out
  if (clock > PATIENCE) send(0, 0);
}
function send(vx, vy) {
  grab = null; setPhase('sending'); gone = false;
  vel.ex = clamp(vx, -900, 900); vel.ey = vy < -200 ? Math.max(vy, -2600) : 230;       // on its own it dips first, like a hand taking a swing
  goal.tx = 34; goal.ty = 0; goal.spin = clamp(vx * .02, -16, 16);
  buzz(12);
}
function fly(dt) {
  vel.ey -= 5600 * dt; vel.ez -= 2300 * dt;
  for (const k of ['ex', 'ey', 'ez']) S[k] += vel[k] * dt;
  if (check === 'away' && S.ey < -330) arrive();
  if (S.ey < GONE) { gone = true; set({ ex: 0, ey: 0, ez: 0, tx: 0, ty: 0, spin: 0, flex: 0, waxed: false }); setPhase('sent'); }
}
function arrive() {
  check = 'falling'; set({ cz: 120, cry: -88, crx: 18 }); goal.cry = goal.crx = 0; vel.cz = 0;
}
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
  clock = 0; vel.crx += 120; buzz(10);
  app.classList.add('on'); $('result').inert = false;
  $('title').focus({ preventScroll: true });
  // the frame closes round the check: one line runs both ways from the bottom and fades back to olive
  const el = $('lock'), all = el.getTotalLength();
  el.animate([
    { opacity: 1, strokeDasharray: `0 ${all}`, strokeDashoffset: -all / 2, offset: 0, easing: 'cubic-bezier(.2,.7,.2,1)' },
    { opacity: 1, strokeDasharray: `${all} 0`, strokeDashoffset: 0, offset: .42 },
    { opacity: 0, strokeDasharray: `${all} 0`, strokeDashoffset: 0, offset: 1 }], { duration: 900 / speed });
}
function open() { setPhase('open'); app.classList.add('open'); }
function buzz(ms) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); }

function frame(now) {
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, (now - last) / 1000) * speed; last = now;
  const n = Math.ceil(dt * 480);
  for (let i = 0; i < n; i++) step(dt / n);
  draw();
  const busy = grab || turn || !['form', 'open'].includes(phase) || Object.keys(SPRING).some(k => Math.abs(vel[k]) > .05 || Math.abs(goal[k] - S[k]) > .02);
  if (busy) requestAnimationFrame(frame); else running = false;
}
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
function draw() {
  // the form is pushed up and out by the sheet that rises behind its button
  const away = phase === 'form' ? 0 : phase === 'folding' && beat === 'rise' ? clamp((low - S.sy) / (low - READ), 0, 1) : 1;
  form.style.opacity = clamp(1 - away * 1.5, 0, 1); form.style.visibility = away === 1 ? 'hidden' : '';
  form.style.transform = `translateY(${-90 * away}px)`; foot.style.transform = `translateY(${105 * clamp((away - .25) * 2, 0, 1)}px)`;
  if (!paper) return;
  if (gone) paper.clear(); else paper.draw(S);
  if (check === 'away') badge.clear(); else badge.draw(S.crx, S.cry, S.cz);
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) {
  phase = app.dataset.phase = next; clock = 0;
  hit.disabled = next !== 'ready';
  form.inert = foot.inert = next !== 'form';
  $('next').inert = next !== 'open';
}
function reset() {
  clearTimeout(reset.timer); grab = turn = null; beat = ''; gone = true; check = 'away';
  app.classList.add('still'); app.classList.remove('on', 'open'); app.offsetWidth; app.classList.remove('still');
  content.scrollTop = $('scroll').scrollTop = 0; $('result').inert = true;
  set(REST); setPhase('form'); draw();
}
function submit() {
  if (phase !== 'form') return;
  if (!paper) return finish();
  if (!ready) return;                                                 // shortcut: the tap is ignored until the paper is printed (about 0.3 s), queue it if assets get heavier
  if (reduced) {                                                      // the same story as two still pictures
    set({ unfold: 0, flap: 0, waxed: true }); gone = false; setPhase('ready'); beat = 'still'; draw();
    reset.timer = setTimeout(finish, 1300);
    return;
  }
  set({ sy: low, ey: low + 70 }); goal.sy = READ; gone = false; beat = 'rise';
  setPhase('folding'); wake();
}
// Straight to the message: reduced motion, no WebGL2, or somebody in a hurry.
function finish() {
  gone = true; beat = ''; set({ ...REST }); setPhase('sent');
  if (reduced || !paper) { check = 'landed'; message(); vel.crx = 0; draw(); reset.timer = setTimeout(open, HOLD * 1000 + 400); return; }
  arrive();
}

// ── Touch ─────────────────────────────────────────────────────────────────
// The sealed envelope follows the finger. Flick it up, or drag it far enough, and it goes.
hit.addEventListener('pointerdown', e => {
  if (reduced || phase !== 'ready') return;
  grab = { x: e.clientX, y: e.clientY, track: [[e.timeStamp, e.clientX, e.clientY]], moved: false };
  hit.setPointerCapture(e.pointerId); goal.ez = 26; wake();
});
hit.addEventListener('pointermove', e => {
  if (reduced || phase !== 'ready') return;
  const r = hit.getBoundingClientRect(), k = r.width / 336;
  goal.ty = clamp((e.clientX - r.left) / r.width - .5, -.5, .5) * 14;
  if (!grab) return;
  const dx = (e.clientX - grab.x) / k, dy = (e.clientY - grab.y) / k;
  if (Math.hypot(dx, dy) > 6) grab.moved = true;
  goal.ex = dx * .8; goal.ey = dy > 0 ? dy * .4 : dy; goal.spin = clamp(dx * .06, -14, 14); goal.tx = clamp(-dy * .12, -10, 24);
  grab.track.push([e.timeStamp, e.clientX, e.clientY]);
  while (e.timeStamp - grab.track[0][0] > 90) grab.track.shift();     // speed over the last 90 ms
});
hit.addEventListener('pointerup', e => {
  if (!grab) return;
  const { track, y, moved } = grab, k = hit.getBoundingClientRect().width / 336;
  grab.track.push([e.timeStamp, e.clientX, e.clientY]);
  const a = track[0], t = Math.max(.016, (e.timeStamp - a[0]) / 1000), vx = (e.clientX - a[1]) / t / k, vy = (e.clientY - a[2]) / t / k;
  if (!moved || vy < -350 || (e.clientY - y) / k < -110 && vy < 100) return send(moved ? vx : 0, moved ? Math.min(vy, -500) : 0);
  letGo();
});
function letGo() { if (!grab) return; grab = null; clock = 0; for (const k of ['ex', 'ey', 'ez', 'tx', 'ty', 'spin']) goal[k] = 0; }
hit.addEventListener('pointercancel', letGo);
hit.addEventListener('pointerleave', () => { if (!grab) goal.ty = 0; });
hit.addEventListener('click', e => { if (e.detail === 0 && phase === 'ready' && !reduced) send(0, 0); });     // keyboard

// In a hurry: a tap while it folds goes straight to the message.
main.addEventListener('click', () => { if (phase === 'folding' && clock > .4 && beat !== 'wax') finish(); });

// The check tilts with the finger and swings back.
tilt.addEventListener('pointerdown', e => {
  if (reduced || !paper || check !== 'landed') return;
  turn = { x: e.clientX, y: e.clientY }; tilt.setPointerCapture(e.pointerId); wake();
});
tilt.addEventListener('pointermove', e => {
  if (!turn) return;
  goal.cry = clamp((e.clientX - turn.x) * .9, -62, 62); goal.crx = clamp((turn.y - e.clientY) * .9, -62, 62);
});
for (const n of ['pointerup', 'pointercancel']) tilt.addEventListener(n, () => { if (turn) { turn = null; goal.crx = goal.cry = 0; } });

form.addEventListener('submit', e => { e.preventDefault(); submit(); });
$('replay').addEventListener('click', reset);

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() {
  app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812));
  const w = main.clientWidth, h = main.clientHeight, ratio = devicePixelRatio * main.getBoundingClientRect().width / w;
  const drop = Math.round(Math.max(0, (h - 66) * .5525 - 101)), s = Math.min(w / 375, (h - 24) / 516, 1.1);
  const x = Math.round((w - 336 * s) / 2), y = Math.round(72 + drop - 236.5 * s);      // the check lands where the envelope was
  low = (h - y - 60) / s;                                             // hidden behind the submit button
  app.style.setProperty('--drop', drop + 'px');
  for (const [k, v] of [['--s', s], ['--x', x + 'px'], ['--y', y + 'px']]) scene.style.setProperty(k, v);
  if (paper) { paper.resize(w, h, x, y, s, ratio); badge.resize(320, Math.max(2, ratio)); }
  draw();
}
app.style.setProperty('--speed', speed);
set(REST); setPhase('form'); fit();
new ResizeObserver(fit).observe(document.body);
if (paper) {
  const A = 'assets/';
  paper.load({ inside: A + 'inside.webp', pocket: A + 'pocket.webp', flapFront: A + 'flap-front.webp', flapInside: A + 'flap-inside.webp', wax: A + 'wax.webp' }).then(() => { ready = true; });
  for (const [id, it] of [['paper', paper], ['check', badge]]) {
    $(id).addEventListener('webglcontextlost', e => e.preventDefault());
    $(id).addEventListener('webglcontextrestored', () => { it.restore(); draw(); });
  }
} else app.classList.add('no-gl');
