// Swap seat: the two cards trade places → David leaves → the sheet drops and Mohamed's card flies into the lineup.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), going = $('going'), coming = $('coming'), badge = $('badge'), sheet = $('sheet'), overlay = $('overlay'), mover = $('mover'), before = $('before'), after = $('after'), toast = $('toast');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Motion ────────────────────────────────────────────────────────────────
const STEP = 101;                               // px from one seat to the other
const HINT = 1.5;                               // seconds before the card shows once that it can be dragged
const LEAVE = .2, HOME = .52;                   // seconds after the cards have traded: David goes, the sheet drops
const ROW = 72;                                 // height of a row in the lineup with its gap
// Springs chase a goal, so each move flows into the next. [speed in Hz, damping (1 = no bounce)]
const SPRING = {
  swap: [1.15, .74], thump: [4.2, .36], hold: [5, .8],              // 0 = David has the seat, 1 = Mohamed has it
  sheet: [1.5, 1], fly: [1.1, .86], toast: [2.2, .72],
};
const S = {}, goal = {}, vel = {};
const rows = [...$('rows').children].slice(1), room = rows.map(() => ({ y: -ROW, v: 0 }));
let phase, clock = 0, last = 0, running = false, hand = null, hinted = false, from = null, to = null;

function set(values) { for (const k in values) { S[k] = goal[k] = values[k]; vel[k] = 0; } }

function step(dt) {
  clock += dt;
  for (const k in SPRING) {
    const held = hand && k === 'swap', [hz, damping] = held ? [9, .95] : SPRING[k], w = 2 * Math.PI * hz;
    vel[k] += (w * w * (goal[k] - S[k]) - 2 * damping * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  if (phase === 'ask' && !hand && !hinted && clock > HINT) { hinted = true; vel.swap = 2.6; }
  if (phase === 'swapping' && S.swap > .97) { setPhase('swapped'); vel.thump = -2.4; buzz(14); }
  if (phase === 'swapped' && clock > LEAVE || phase === 'home') { vel.out += 4200 * dt; S.out += vel.out * dt; }
  if (phase === 'swapped' && clock > HOME) home();
  if (phase === 'home') {
    if (S.fly > .5) room.forEach((r, i) => {                          // the others make room, one after the other
      r.wait = (r.wait ?? i * .03) - dt; if (r.wait > 0) return;
      const w = 2 * Math.PI * 2.1; r.v += (w * w * -r.y - 2 * .8 * w * r.v) * dt; r.y += r.v * dt;
    });
    if (S.fly > .5 && clock > .75 && Math.abs(1 - S.fly) < .004 && Math.abs(vel.fly) < .06) done();
  }
  if (phase === 'done') for (const r of room) { const w = 2 * Math.PI * 2.1; r.v += (w * w * -r.y - 2 * .8 * w * r.v) * dt; r.y += r.v * dt; }
}
function home() {
  // the card is taken out of the sheet exactly where it is, and goes to its row in the lineup
  const box = el => { const r = el.getBoundingClientRect(), a = app.getBoundingClientRect(), k = a.width / app.clientWidth; return { x: (r.x - a.x) / k, y: (r.y - a.y) / k, w: r.width / k }; };
  coming.style.transform = 'none'; from = box(coming); from.y -= STEP; to = box($('seat'));
  const card = coming.cloneNode(true); card.id = ''; mover.replaceChildren(card); mover.style.width = from.w + 'px';
  setPhase('home'); goal.sheet = 1; goal.fly = 1;
}
function done() { setPhase('done'); vel.thump = -1.4; goal.toast = 1; toast.lastElementChild.textContent = 'Mohamed Sessa replaced David Pina'; buzz(8); }
function buzz(ms) { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); }

function frame(now) {
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, (now - last) / 1000) * speed; last = now;
  const n = Math.ceil(dt * 480);
  for (let i = 0; i < n; i++) step(dt / n);
  draw();
  const busy = hand || phase === 'ask' && !hinted || !['ask', 'done'].includes(phase) || Object.keys(SPRING).some(k => Math.abs(vel[k]) > .005 || Math.abs(goal[k] - S[k]) > .002) || room.some(r => Math.abs(r.v) > 1);
  if (busy) requestAnimationFrame(frame); else running = false;
}
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

function draw() {
  const u = S.swap, arc = Math.sin(Math.PI * clamp(u, 0, 1)), high = arc + S.hold * .3;
  coming.style.transform = `translate3d(${-10 * arc}px,${-STEP * u}px,${62 * high}px) rotateX(${clamp(vel.swap * 2.4, -13, 13)}deg) scale(${1 + S.thump * .05})`;
  coming.style.setProperty('--lift', clamp(high * 1.4, 0, 1));
  going.style.transform = `translate3d(${10 * arc + S.out}px,${STEP * u}px,${-70 * arc}px) rotate(${S.out * .012}deg)`;
  going.style.setProperty('--dim', arc * .45); going.style.setProperty('--o', 8 * u + 'px'); coming.style.setProperty('--o', 8 * (1 - u) + 'px');
  coming.style.zIndex = arc > .12 ? 3 : '';                           // in the air it passes over the badge
  badge.style.transform = `rotate(${180 * u}deg) scale(${1 - .25 * arc})`;
  const flying = phase === 'home', gone = clamp(S.sheet, 0, 1);
  coming.style.visibility = flying || phase === 'done' ? 'hidden' : ''; going.style.visibility = S.out > app.clientWidth ? 'hidden' : '';
  sheet.style.transform = `translateY(${S.sheet * 100}%)`; sheet.style.visibility = overlay.style.visibility = gone > .998 ? 'hidden' : '';
  overlay.style.opacity = 1 - gone; before.style.opacity = clamp(1 - S.sheet * 9, 0, 1); after.style.opacity = clamp(S.sheet * 5 - .55, 0, 1);
  mover.style.visibility = flying ? 'visible' : 'hidden'; $('seat').style.visibility = phase === 'done' ? '' : 'hidden';
  if (flying) {
    const f = S.fly, mix = k => from[k] + (to[k] - from[k]) * f, card = mover.firstChild, near = Math.sin(Math.PI * clamp(f, 0, 1));
    mover.style.transform = `translate(${mix('x')}px,${mix('y')}px)`;
    card.style.transform = `translate3d(0,0,${34 * near}px) rotateX(${clamp(vel.fly * 2, -10, 10)}deg)`;
    card.style.height = 97 - 35 * f + 'px'; card.style.setProperty('--t', clamp(f, 0, 1)); card.style.setProperty('--lift', near);
  }
  $('seat').style.transform = phase === 'done' ? `scale(${1 + S.thump * .03})` : '';
  rows.forEach((el, i) => { el.style.transform = `translateY(${room[i].y}px)`; });
  toast.style.visibility = S.toast > .01 ? 'visible' : 'hidden'; toast.style.transform = `translateY(${-60 * (1 - S.toast)}px)`; toast.style.opacity = clamp(S.toast * 2, 0, 1);
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) { phase = app.dataset.phase = next; clock = 0; sheet.inert = next !== 'ask'; after.inert = next !== 'done'; }
function reset() {
  hand = null; hinted = reduced; toast.lastElementChild.textContent = ''; mover.replaceChildren();
  set({ swap: 0, thump: 0, hold: 0, sheet: 0, fly: 0, toast: 0, out: 0 }); vel.out = -90;
  room.forEach(r => { r.y = -ROW; r.v = 0; delete r.wait; }); after.querySelector('.scroll').scrollTop = 0;
  setPhase('ask'); draw(); if (!reduced) wake();
}
function swap() {
  if (phase !== 'ask') return;
  hand = null; hinted = true; goal.hold = 0;
  if (reduced) { set({ sheet: 1, toast: 1 }); room.forEach(r => { r.y = 0; }); done(); vel.thump = 0; draw(); return; }
  goal.swap = 1; setPhase('swapping'); wake();
}

// ── Touch ─────────────────────────────────────────────────────────────────
// Mohamed's card follows the finger. Past halfway, or with a flick up, he takes the seat. SWAP does the same.
coming.addEventListener('pointerdown', e => {
  if (reduced || phase !== 'ask') return;
  hand = { y: e.clientY, k: coming.getBoundingClientRect().width / coming.offsetWidth, track: [[e.timeStamp, e.clientY]] };
  hinted = true; goal.hold = 1; goal.swap = 0; coming.setPointerCapture(e.pointerId); wake();
});
coming.addEventListener('pointermove', e => {
  if (!hand) return;
  const u = (hand.y - e.clientY) / hand.k / STEP;
  goal.swap = u < 0 ? u * .25 : u > 1 ? 1 + (u - 1) * .2 : u;
  hand.track.push([e.timeStamp, e.clientY]); while (e.timeStamp - hand.track[0][0] > 90) hand.track.shift();      // speed over the last 90 ms
});
coming.addEventListener('pointerup', e => {
  if (!hand) return;
  const [t, y] = hand.track[0], v = (y - e.clientY) / Math.max(.016, (e.timeStamp - t) / 1000);
  if (goal.swap > .5 && v > -250 || goal.swap > .08 && v > 450) swap(); else letGo();
});
function letGo() { hand = null; goal.swap = goal.hold = 0; }
coming.addEventListener('pointercancel', letGo);
$('swap').addEventListener('click', swap);
$('replay').addEventListener('click', reset);

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() { app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812)); if (phase === 'home') done(); draw(); }
reset(); fit();
addEventListener('resize', fit);
