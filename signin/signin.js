// Sign in: send the code → type it, and the sixth digit checks it → the boxes say yes or no → the sheet goes down, and the
// manager is where they wanted to be. IDL's flag waves behind it all.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const app = $('app'), sign = $('sign'), dock = $('dock'), keys = $('keys'), band = $('band'), boxes = $('boxes'), cursor = $('cursor'), again = $('again');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const flag = createFlag(band);

const RIGHT = '471902';                         // demo: the server knows this in the app
const WAIT = 60;                                // seconds until the code can be sent again

// ── Motion ────────────────────────────────────────────────────────────────
const CHECK = .62;                              // seconds the boxes stay volt before the sheet goes
const READ = 280;                               // ms to see the sixth digit before the code is checked
// Springs chase a goal. The soft start lets the goal itself move gently, so nothing begins or ends with a jerk.
// [speed in Hz, damping (1 = no bounce), soft start in s]
const SPRING = { code: [1.2, 1, .06], keys: [1.25, 1, .05], leave: [1.15, 1, .08], cursor: [4.2, .85, .01], shake: [5.5, .16, .001], gust: [.9, 1, .12] };
const S = {}, goal = {}, eased = {}, vel = {};
let phase, clock = 0, last = 0, running = false, typed = '', wrong = false, wave = -1, time = 0, seconds = WAIT, tick, auto;

function set(values) { for (const k in values) { S[k] = goal[k] = eased[k] = values[k]; vel[k] = 0; } }
function step(dt) {
  clock += dt; time += dt * (1 + .6 * S.gust);
  for (const k in SPRING) {
    const [hz, damping, soft] = SPRING[k], w = 2 * Math.PI * hz;
    eased[k] += (goal[k] - eased[k]) * (1 - Math.exp(-dt / soft));
    vel[k] += (w * w * (eased[k] - S[k]) - 2 * damping * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  if (wave >= 0) wave += dt;
  if (phase === 'checking' && clock > CHECK) { setPhase('leaving'); goal.leave = 1; goal.keys = 0; }
  if (phase === 'leaving' && S.leave > .995) done();
}
function frame(now) {
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, (now - last) / 1000) * speed; last = now;
  const n = Math.ceil(dt * 480);
  for (let i = 0; i < n; i++) step(dt / n);
  draw();
  if (phase !== 'in' && !document.hidden) requestAnimationFrame(frame); else running = false;             // the flag never stands still
}
function still() {
  const busy = ['checking', 'leaving'].includes(phase) || Object.keys(SPRING).some(k => Math.abs(vel[k]) > .002 || Math.abs(goal[k] - S[k]) > .001);
  return !busy;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !reduced && phase !== 'in') wake(); });
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

function draw() {
  const H = sign.clientHeight, f = S.code, out = S.leave, up = clamp(f * 2 - 1, 0, 1), key = keys.offsetHeight;
  if (phase === 'in') return;
  // sheet: 430 px high with the email, 236 px above the keyboard with the code
  dock.style.transform = `translateY(${-mix(430, 236 + key, f) + out * (236 + key + 140)}px)`;
  keys.style.transform = `translateY(${-key * S.keys}px)`;
  show($('headEmail'), 1 - clamp(f * 2, 0, 1)); show($('formEmail'), 1 - clamp(f * 2, 0, 1)); show($('headCode'), up * (1 - clamp(out * 4, 0, 1))); show($('formCode'), up);
  const stay = 1 - clamp((out - .3) / .5, 0, 1);                       // the next screen shows when the words are gone
  sign.style.background = `rgba(3,9,12,${stay})`; band.style.opacity = sign.children[1].style.opacity = sign.children[2].style.opacity = stay;
  boxes.style.transform = Math.abs(S.shake) > .02 ? `translateX(${S.shake}px)` : '';
  const w = (boxes.clientWidth - 40) / 6; cursor.style.width = w + 'px'; cursor.style.transform = `translateX(${S.cursor * (w + 8)}px)`;
  cursor.style.opacity = wrong || phase !== 'code' ? 0 : clamp(6 - S.cursor, 0, 1);
  [...boxes.querySelectorAll('span')].forEach((b, i) => {           // on the way in the boxes turn volt, one after the other
    const on = wave < 0 ? 0 : clamp((wave - i * .05) / .16, 0, 1); b.style.borderColor = on ? `color-mix(in srgb,#c0e700 ${on * 100}%,#3b4754)` : ''; b.style.background = on ? `color-mix(in srgb,#2c3d14 ${on * 100}%,#1a272e)` : '';
  });
  paint();
}
function show(el, o) { el.style.opacity = o; el.style.visibility = o < .01 ? 'hidden' : ''; }
function paint() {
  if (!flag) return;
  flag.draw({ time, gust: S.gust, glow: wave < 0 ? 0 : Math.sin(Math.PI * clamp(wave / 1.2, 0, 1)), lift: innerWidth <= 500 ? 44 : 0 });
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) {
  phase = app.dataset.phase = next; clock = 0;
  $('formEmail').inert = next !== 'email'; $('formCode').inert = keys.inert = next !== 'code'; $('page').inert = next !== 'in';
}
function send() {
  const email = $('email'); if (phase !== 'email') return; if (!email.checkValidity()) return email.focus();
  email.blur(); $('to').textContent = email.value; type(''); countdown(); setPhase('code');
  if (reduced) { set({ code: 1, keys: 1 }); draw(); } else { goal.code = goal.keys = 1; wake(); }
  $('headCode').querySelector('h1').focus({ preventScroll: true });
}
function countdown() {
  clearInterval(tick); seconds = WAIT;
  const tell = () => { again.disabled = seconds > 0; again.textContent = seconds > 0 ? `Resend in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'Resend code'; if (!seconds) clearInterval(tick); seconds--; };
  tell(); tick = setInterval(tell, 1000);
}
function type(code) {
  const grew = code.length > typed.length; typed = code; mistake(false);
  [...boxes.querySelectorAll('span')].forEach((b, i) => { const d = code[i] || ''; if (b.textContent !== d || grew && i === code.length - 1) b.innerHTML = d && `<b>${d}</b>`; });
  boxes.setAttribute('aria-label', `6-digit code, ${code.length} of 6 typed`);
  clearTimeout(auto); if (code.length === 6) auto = setTimeout(() => { if (!wrong) verify(); }, READ / speed);
  goal.cursor = code.length; if (reduced) { set({ cursor: code.length }); if (phase) draw(); } else if (phase) wake();
}
function mistake(on) {
  wrong = on; boxes.classList.toggle('wrong', on); $('hint').textContent = on ? 'That code is not right. Try again.' : 'Code expires in 10 minutes';
}
function press(key) {
  if (phase !== 'code') return;
  if (key === 'back') type(typed.slice(0, -1)); else if (wrong) type(key); else if (typed.length < 6) type(typed + key);          // after a mistake a new digit starts over
}
function verify() {
  if (phase !== 'code') return;
  if (typed.length < 6 || wrong) { if (!reduced) { vel.shake = 130; wake(); } return; }
  if (typed !== RIGHT) {
    mistake(true); buzz([14, 50, 14]);
    if (reduced) draw(); else { vel.shake = 420; wake(); }
    return;
  }
  clearInterval(tick); clearTimeout(auto); setPhase('checking'); buzz(16); if (reduced) return done();
  wave = 0; goal.gust = 1; wake();
}
function done() { setPhase('in'); sign.style.visibility = 'hidden'; $('page').focus({ preventScroll: true }); }
function other() { clearInterval(tick); setPhase('email'); if (reduced) { set({ code: 0, keys: 0 }); draw(); } else { goal.code = goal.keys = 0; wake(); } $('email').focus({ preventScroll: true }); }
function reset() {
  clearInterval(tick); wave = -1; sign.style.visibility = ''; set({ code: 0, keys: 0, leave: 0, cursor: 0, shake: 0, gust: 0 }); phase = ''; type(''); setPhase('email'); draw(); if (!reduced) wake();
}
function buzz(ms) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); }

$('formEmail').addEventListener('submit', e => { e.preventDefault(); send(); });
$('formCode').addEventListener('submit', e => { e.preventDefault(); verify(); });
keys.addEventListener('mousedown', e => e.preventDefault());               // the drawn keys take no focus, like a phone's own
keys.addEventListener('click', e => { const b = e.target.closest('button'); if (b) press(b.dataset.key); });
addEventListener('keydown', e => {              // a real keyboard works too
  if (phase !== 'code' || e.metaKey || e.ctrlKey) return;
  if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('back'); else if (e.key === 'Enter' && !e.target.closest('button')) verify();
});
addEventListener('paste', e => { const code = (e.clipboardData.getData('text').match(/\d/g) || []).join('').slice(0, 6); if (phase === 'code' && code) type(code); });
again.addEventListener('click', () => { type(''); countdown(); });
$('other').addEventListener('click', other);
$('replay').addEventListener('click', reset);

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() {
  app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812));
  const k = app.getBoundingClientRect().width / app.clientWidth, h = Math.max(200, sign.clientHeight - 396);
  band.style.height = h + 'px'; flag?.resize(sign.clientWidth, h, Math.min(3, Math.max(2, devicePixelRatio) * k)); draw();
}
app.style.setProperty('--speed', speed);
if (!flag) band.style.display = 'none';
band.addEventListener('webglcontextlost', e => e.preventDefault()); band.addEventListener('webglcontextrestored', () => { flag.restore(); fit(); });
reset(); fit(); addEventListener('resize', fit);
