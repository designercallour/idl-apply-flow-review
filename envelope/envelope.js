// Lineup invitation: sealed envelope → letter → join form.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), main = $('main'), scene = $('scene'), form = $('form'), letter = $('letter'), hit = $('hit');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const paper = createPaper($('paper'));

const LABEL = { sealed: 'OPEN INVITATION', opening: 'OPEN INVITATION', letter: 'JOIN THE LINEUP', joining: 'JOIN THE LINEUP', form: 'JOIN PREPARED LINEUP' };

// ── Motion ────────────────────────────────────────────────────────────────
// Every value is a spring that chases its goal, so each move flows into the next
// and nothing stops dead. [speed in Hz, damping (1 = no bounce), soft start in s]
const SPRING = {
  press: [5, .8, 0], tx: [2.4, .55, 0], ty: [2.4, .55, 0],
  bow: [4.2, .9, 0],                    // flap strains against the wax
  flap: [1.12, .92, .09],               // flap angle, 0 closed to 180 open
  flapBend: [4.5, .32, 0],              // its tip lags behind, then flutters
  lift: [1.1, 1, .09],                 // letter comes out, 0 to 1
  move: [1.1, 1, .09],                  // envelope makes room
  settle: [1.2, 1, .09],                // letter sinks back into the pocket
  sway: [1.3, .42, 0], lean: [2.2, .6, 0],
  unfold: [1.05, .86, .11],             // top half of the letter, 0 folded to 180 open
  sheetBend: [3.2, .34, 0],
};
const REST = Object.fromEntries(Object.keys(SPRING).map(k => [k, 0]));
const START = { ...REST, drop: 0, spin: 0, tumble: 0, out: 0, released: false, near: false };
const OPEN = { ...START, flap: 180, lift: 1, move: 1, settle: 1, unfold: 180, released: true, near: true };
const S = { ...START }, goal = {}, eased = {}, vel = {};   // current values, targets, softened targets, speeds
let ready = !paper;                                       // true once the paper is printed
let phase, last = 0, running = false, grab = null, clock = 0;

function step(dt) {
  clock += dt;
  // paper gives way to the air: the faster it swings, the more it curves
  goal.flapBend = clamp(-vel.flap * .075, -42, 42) + (grab && S.released ? 14 : 0);
  goal.sheetBend = clamp(-vel.unfold * .085, -48, 48);
  goal.lean = phase === 'opening' ? clamp(vel.lift * 2.2, 0, 7) : 0;
  for (const k in SPRING) {
    const [hz, damping, soft] = SPRING[k], w = 2 * Math.PI * (k === 'flap' && grab ? 5 : hz);
    eased[k] += (goal[k] - eased[k]) * (soft && !grab ? 1 - Math.exp(-dt / soft) : 1);
    vel[k] += (w * w * (eased[k] - S[k]) - 2 * damping * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  S.rise = 183 * S.lift - 40 * S.settle;

  if (phase === 'opening') {
    if (!S.released && S.bow > .88) release();
    if (S.released) goal.flap = 180;
    if (S.flap > 112 && !goal.lift) { goal.lift = 1; vel.sway = -11; }
    if (S.lift > .3) goal.move = 1;
    if (S.lift > .84) goal.unfold = 180;
    if (S.unfold > 24) { S.near = true; goal.settle = 1; }   // its loose edge has cleared the pocket
    if (S.unfold > 172) { setPhase('letter'); focusOn('letter-title'); }
  }
  if (phase === 'joining') {
    // the envelope lets go and falls, then the letter is pulled up and away
    vel.drop += 2700 * dt; S.drop += vel.drop * dt;
    S.spin -= 26 * dt * Math.min(1, S.drop / 80); S.tumble -= 60 * dt * Math.min(1, S.drop / 80);
    if (clock > .1) { vel.out += 3400 * dt; S.out += vel.out * dt; goal.sway = 2.5; }
    if (S.out > 300) form.classList.add('in');
    if (S.out > 480 && S.drop > 560) { setPhase('form'); focusOn('form-title'); }
  }
}

function frame(now) {
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, (now - last) / 1000) * speed; last = now;
  const n = Math.ceil(dt * 480);
  for (let i = 0; i < n; i++) step(dt / n);
  paper?.draw(S);
  const busy = grab || phase === 'opening' || phase === 'joining' ||
    Object.keys(SPRING).some(k => Math.abs(vel[k]) > .02 || Math.abs(goal[k] - S[k]) > .002);
  if (busy) requestAnimationFrame(frame); else running = false;
}
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

function release() {
  S.released = true;
  goal.bow = 0; goal.press = 0;
  vel.flap += 110; vel.tx += 34; vel.ty += 10;       // stored strain kicks the flap and nudges the envelope
  navigator.vibrate?.(12);
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) {
  phase = app.dataset.phase = next;
  clock = 0;
  $('cta').firstChild.textContent = LABEL[next];
  $('cta').setAttribute('aria-disabled', next === 'opening' || next === 'joining');
  hit.disabled = next !== 'sealed';
  letter.inert = next !== 'letter';
  form.inert = next !== 'form';
}
// Jump straight to a resting state: replay, back and reduced motion use this.
function show(next) {
  grab = null;
  Object.assign(S, next === 'sealed' ? START : OPEN);
  if (next === 'form') Object.assign(S, { drop: 900, out: 900 });
  S.rise = 183 * S.lift - 40 * S.settle;
  for (const k in S) { goal[k] = eased[k] = S[k]; vel[k] = 0; }
  form.classList.toggle('in', next === 'form');
  form.scrollTop = 0;
  setPhase(next);
  paper?.draw(S);
}
async function cut(next) {
  await main.animate({ opacity: [1, 0] }, { duration: 150, fill: 'forwards' }).finished;
  show(next);
  main.animate({ opacity: [0, 1] }, { duration: 150, fill: 'forwards' });
}
const focusOn = id => $(id).focus({ preventScroll: true });

async function open() {
  if (phase !== 'sealed' || !ready) return;
  setPhase('opening');
  if (reduced) { await cut('letter'); return focusOn('letter-title'); }
  goal.tx = goal.ty = 0;
  if (!S.released) { goal.bow = 1; goal.press = 1; }
  wake();
}
async function join() {
  if (phase !== 'letter') return;
  setPhase('joining');
  if (reduced || !paper) { await cut('form'); return focusOn('form-title'); }
  vel.drop = 0; vel.out = -60;                         // the letter dips as the envelope lets go of it
  wake();
}

// ── Touch ─────────────────────────────────────────────────────────────────
// The wax holds for the first 34 px of a pull, then lets go and the flap follows the finger.
const HOLD = 34;
hit.addEventListener('pointerdown', e => {
  hit.dataset.dragged = '';
  if (reduced || !ready) return;
  grab = { y: e.clientY }; goal.press = 1;
  hit.setPointerCapture(e.pointerId); wake();
});
hit.addEventListener('pointermove', e => {
  if (reduced || phase !== 'sealed') return;
  const r = hit.getBoundingClientRect();
  goal.ty = clamp((e.clientX - r.left) / r.width - .5, -.5, .5) * 14;
  goal.tx = clamp((e.clientY - r.top) / r.height - .5, -.5, .5) * -11;
  if (grab) {
    const pull = grab.y - e.clientY;
    if (Math.abs(pull) > 6) hit.dataset.dragged = 1;
    if (!S.released) goal.bow = clamp(pull / HOLD, 0, 1) * .85;
    if (!S.released && pull >= HOLD) release();
    if (S.released) goal.flap = 10 + 140 * clamp((pull - HOLD) / 170, 0, 1);
  }
  wake();
});
hit.addEventListener('pointerleave', () => { if (!grab) { goal.tx = goal.ty = 0; wake(); } });
function letGo() {
  if (!grab) return;
  grab = null;
  if (S.released) return open();                        // the wax can't hold the flap again
  goal.bow = goal.press = goal.tx = goal.ty = 0;
  wake();
}
hit.addEventListener('pointerup', letGo);
hit.addEventListener('pointercancel', letGo);
hit.addEventListener('click', () => { if (!hit.dataset.dragged) open(); });

$('cta').addEventListener('click', () => phase === 'sealed' ? open() : join());
$('back').addEventListener('click', () => show(phase === 'form' ? 'letter' : 'sealed'));
$('replay').addEventListener('click', () => show('sealed'));
form.addEventListener('submit', e => e.preventDefault());

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() {
  const zoom = Math.min(1, (innerHeight - 32) / 812);
  app.style.setProperty('--zoom', zoom);
  const w = main.clientWidth, h = main.clientHeight;
  const s = Math.min(w / 375, (h - 24) / 516, 1.1);
  const x = Math.round((w - 336 * s) / 2), y = Math.round((h - 516 * s) * .323);
  for (const [k, v] of [['--s', s], ['--x', x + 'px'], ['--y', y + 'px']]) scene.style.setProperty(k, v);
  paper?.resize(w, h, x, y, s, devicePixelRatio * main.getBoundingClientRect().width / w);
  paper?.draw(S);
}
app.style.setProperty('--speed', speed);
show('sealed');
fit();
new ResizeObserver(fit).observe(document.body);
if (paper) {
  const A = 'assets/';
  paper.load({ inside: A + 'inside.webp', pocket: A + 'pocket.webp', flapFront: A + 'flap-front.webp', flapInside: A + 'flap-inside.webp', wax: A + 'wax.webp' })
    .then(() => { ready = true; paper.draw(S); $('paper').classList.add('ready'); });
  $('paper').addEventListener('webglcontextlost', e => e.preventDefault());
  $('paper').addEventListener('webglcontextrestored', () => { paper.restore(); paper.draw(S); });
} else {
  // no WebGL2: skip the envelope, show the letter itself
  app.classList.add('no-gl'); show('letter');
}
