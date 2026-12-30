// Designated regions: the sheet slides up → light runs over the regions, outwards from the host city → the pin comes
// down on your country. Tap a country and the map goes there.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = t => t * t * (3 - 2 * t);
const app = $('app'), page = $('page'), view = $('view'), sheet = $('sheet'), body = $('body'), slot = $('slot'), stage = $('stage'), canvas = $('map'), overlay = $('overlay');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const g = canvas.getContext('2d', { alpha: false });

// ── The place ─────────────────────────────────────────────────────────────
const HERE = { country: 'japan', at: [252, 93] };                     // the country of the phone, and where its pin stands. country: null = unknown
const W = 335, H = 209;                                               // the map as Figma draws it
// where a label belongs, how far beside it, and its countries
const LABELS = [[152, 90.5, 0, 0, 'china'], [149.5, 52, 0, 0, 'mongolia'], [128, 165, -21.5, 7, 'cambodia laos myanmar thailand vietnam'], [264, 86, 17, 3, 'japan'], [202, 131, 17.5, 0, 'taiwan'], [213, 163, 24.5, 0, 'philippines']];

// ── Motion ────────────────────────────────────────────────────────────────
const WAVE = { from: .93, pace: 135, lasts: .75 };                    // starts when the sheet is this far open; px per second; seconds each country rises
const CLOSER = 3.2;                                                   // how near the map goes at most
// Springs chase a goal. The soft start lets the goal itself move gently, so nothing begins or ends with a jerk.
// [speed in Hz, damping (1 = no bounce), soft start in s]
const SPRING = { open: [1.15, 1, .09], zoom: [1, 1, .08], cx: [1, 1, .08], cy: [1, 1, .08], dim: [1.4, 1, .04], drop: [1.5, .72, 0] };
const S = {}, goal = {}, eased = {}, vel = {};
const LAND = Object.entries(MAP.countries).map(([key, c]) => ({ key, ...c, path: new Path2D(c.d), after: Math.hypot(c.at[0] - MAP.seoul[0], c.at[1] - MAP.seoul[1]) / WAVE.pace, rise: 0, near: 0, chip: document.querySelector(`[data-country=${key}]`) }));
const ART = Object.fromEntries(['grid', 'land', 'borders', 'cuts'].map(k => [k, new Path2D(MAP[k])]));
const last = LAND.reduce((m, c) => Math.max(m, c.after), 0);
let phase, clock = 0, before = 0, running = false, wave = -1, picked = null, drag = null, ratio = 2;

function set(values) { for (const k in values) { S[k] = values[k]; if (k in SPRING) { goal[k] = eased[k] = values[k]; vel[k] = 0; } } }
function step(dt) {
  clock += dt;
  for (const k in SPRING) {
    const held = drag && k === 'open', [hz, damping, lag] = held ? [8, 1, 0] : SPRING[k], w = 2 * Math.PI * hz;
    eased[k] += (goal[k] - eased[k]) * (lag ? 1 - Math.exp(-dt / lag) : 1);
    vel[k] += (w * w * (eased[k] - S[k]) - 2 * damping * w * vel[k]) * dt;
    S[k] += vel[k] * dt;
  }
  if (phase === 'opening' && wave < 0 && S.open > WAVE.from) wave = 0;
  if (wave >= 0) wave += dt;
  const landed = arrival();
  if (wave > landed && goal.drop === 0) goal.drop = 1;
  for (const c of LAND) {
    const t = wave < 0 ? 0 : clamp((wave - c.after) / WAVE.lasts, 0, 1);
    c.rise = Math.sin(Math.PI * soft(t)) ** 2;
    c.near += ((picked === c ? 1 : 0) - c.near) * (1 - Math.exp(-dt / .11));
  }
  if (phase === 'opening' && S.open > .9995 && Math.abs(vel.open) < .002) setPhase('open');
  if (phase === 'closing' && S.open < .002) { set({ open: 0 }); setPhase('page'); view.focus({ preventScroll: true }); }
}
const arrival = () => HERE.country ? MAP.countries && LAND.find(c => c.key === HERE.country).after + .3 : Infinity;
function frame(now) {
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, (now - before) / 1000) * speed; before = now;
  const n = Math.ceil(dt * 480);
  for (let i = 0; i < n; i++) step(dt / n);
  draw();
  const busy = drag || ['opening', 'closing'].includes(phase) || wave >= 0 && wave < last + WAVE.lasts + .8 || Object.keys(SPRING).some(k => Math.abs(vel[k]) > .001 || Math.abs(goal[k] - S[k]) > .0005) || LAND.some(c => Math.abs((picked === c ? 1 : 0) - c.near) > .004);
  if (busy) requestAnimationFrame(frame); else running = false;
}
function wake() { if (!running) { running = true; before = performance.now(); requestAnimationFrame(frame); } }

// ── Drawing ───────────────────────────────────────────────────────────────
function camera() {                                                   // map px → stage px: [scale, x, y]
  const s = S.zoom * slot.clientWidth / W;                            // on a wider phone the map is a little larger
  return [s, slot.clientWidth / 2 - S.cx * s, H / 2 - S.cy * s];
}
function draw() {
  const f = S.open, shown = phase !== 'page';
  overlay.style.visibility = sheet.style.visibility = shown ? 'visible' : 'hidden';
  overlay.style.opacity = .72 * clamp(f, 0, 1);
  if (!shown) return;
  sheet.style.transform = `translateY(${(1 - f) * 100}%)`;
  paint();
  const [s, x, y] = camera(), at = p => [p[0] * s + x, p[1] * s + y];
  [...$('labels').children].forEach((el, i) => {
    const [lx, ly, dx, dy, own] = LABELS[i], [px, py] = at([lx, ly]), near = Math.max(...LAND.map(c => own.includes(c.key) ? c.near : 0));
    el.style.transform = `translate(${px + dx}px,${py + dy}px) translate(-50%,-50%)`; el.style.opacity = 1 - .75 * S.dim * (1 - near);
  });
  const [ax, ay] = at([216, 86]); $('city').style.transform = `translate(${ax - 42}px,${ay - 28}px)`;
  const [hx, hy] = at(HERE.at), d = clamp(S.drop, 0, 1.2); $('here').style.transform = `translate(${hx - 5}px,${hy - 11 - 44 * (1 - d)}px)`;
  $('here').style.opacity = $('keyHere').style.opacity = clamp(d * 2.5, 0, 1);
}
function paint() {
  const [s, x, y] = camera(), base = () => g.setTransform(s * ratio, 0, 0, s * ratio, x * ratio, y * ratio);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#07141c'; g.fillRect(0, 0, canvas.width, canvas.height); base();
  g.lineWidth = .5 / s; g.strokeStyle = 'rgba(255,255,255,.05)'; g.stroke(ART.grid);
  g.fillStyle = '#3a424d'; g.fill(ART.land); g.strokeStyle = 'rgba(7,20,28,.6)'; g.stroke(ART.borders);
  for (const c of LAND) { g.fillStyle = tone(c); g.fill(c.path); }
  g.lineWidth = .6 / s; g.strokeStyle = 'rgba(7,20,28,.55)'; g.stroke(ART.cuts);
  for (const c of LAND) {                                             // a country that rises is drawn once more, a little larger, over its own shadow
    const up = Math.max(c.rise, c.near * .8); if (up < .01) continue;
    const grow = 1 + 3 * up / s / Math.max(c.box[2] - c.box[0], c.box[3] - c.box[1]), [cx, cy] = c.at;       // the same few px for a large and a small one
    g.translate(cx, cy + 2 * up / s); g.scale(grow, grow); g.translate(-cx, -cy); g.fillStyle = `rgba(4,12,17,${.5 * up})`; g.fill(c.path); base();
    g.translate(cx, cy - 1.2 * up / s); g.scale(grow, grow); g.translate(-cx, -cy); g.fillStyle = tone(c); g.fill(c.path); g.strokeStyle = `rgba(7,20,28,${.55 * up})`; g.stroke(c.path); base();
  }
}
function tone(c) {                                                    // volt, lighter while it rises, quieter while another country is looked at
  const light = c.rise * .55 + c.near * .25, low = S.dim * (1 - c.near) * .62;
  return `rgb(${[[192, 58], [231, 66], [0, 77]].map(([a, b], i) => Math.round(mix(mix(a, 255, light * (i === 2 ? .55 : .8)), b, low))).join()})`;
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) { phase = app.dataset.phase = next; clock = 0; sheet.inert = next !== 'open' && next !== 'opening'; page.inert = next !== 'page'; }
function open() {
  if (phase !== 'page') return;
  body.scrollTop = 0; pick(null); wave = -1; set({ open: 0, zoom: 1, cx: W / 2, cy: H / 2, dim: 0, drop: 0 }); for (const c of LAND) c.rise = c.near = 0;
  setPhase('opening'); draw();
  if (reduced) { set({ open: 1, drop: HERE.country ? 1 : 0 }); wave = 99; setPhase('open'); draw(); $('title').focus({ preventScroll: true }); return; }
  goal.open = 1; draw(); wake(); $('title').focus({ preventScroll: true });
}
function close() {
  if (phase !== 'open' && phase !== 'opening') return;
  setPhase('closing');
  if (reduced) { set({ open: 0 }); setPhase('page'); draw(); view.focus({ preventScroll: true }); return; }
  goal.open = 0; wake();
}
function pick(c) {
  picked = c; for (const l of LAND) l.chip.setAttribute('aria-pressed', l === c);
  goal.dim = c ? 1 : 0; goal.zoom = 1; goal.cx = W / 2; goal.cy = H / 2;
  if (c) {
    const [x0, y0, x1, y1] = c.box, z = clamp(Math.min(W * .6 / (x1 - x0), H * .62 / (y1 - y0)), 1.15, CLOSER);
    goal.zoom = z; goal.cx = clamp((x0 + x1) / 2, W / 2 / z - 18, W + 36 - W / 2 / z); goal.cy = clamp((y0 + y1) / 2, H / 2 / z - 18, H + 18 - H / 2 / z);
  }
  if (reduced) { set({ dim: goal.dim, zoom: goal.zoom, cx: goal.cx, cy: goal.cy }); for (const l of LAND) l.near = l === c ? 1 : 0; if (phase) draw(); } else if (phase === 'open') wake();
}
function reset() {
  drag = null; set({ open: 0, zoom: 1, cx: W / 2, cy: H / 2, dim: 0, drop: 0 }); wave = -1; picked = null; for (const c of LAND) { c.rise = c.near = 0; c.chip.setAttribute('aria-pressed', false); }
  setPhase('page'); page.scrollTop = page.scrollHeight * .5512 - Math.max(40, (page.clientHeight - 210) / 2); draw();
}

// ── Touch ─────────────────────────────────────────────────────────────────
view.addEventListener('click', open);
overlay.addEventListener('click', close);
$('close').addEventListener('click', e => { if (!drag?.moved) close(); });
addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
for (const c of LAND) c.chip.addEventListener('click', () => pick(picked === c ? null : c));
// a country can also be tapped on the map; the sea goes back to the whole map
stage.addEventListener('click', e => {
  if (phase !== 'open') return;
  const r = stage.getBoundingClientRect(), k = r.width / stage.clientWidth, [s, x, y] = camera(), px = ((e.clientX - r.x) / k - x) / s, py = ((e.clientY - r.y) / k - y) / s;
  g.setTransform(1, 0, 0, 1, 0, 0); g.lineWidth = 9 / s;              // small countries get a wider edge for the finger
  const c = LAND.find(c => g.isPointInPath(c.path, px, py)) || LAND.find(c => g.isPointInStroke(c.path, px, py));
  pick(c && c !== picked ? c : null);
});
// swipe the sheet down by its head to close it; the map comes along
for (const el of [$('close'), $('title')]) {
  el.addEventListener('pointerdown', e => {
    if (reduced || phase !== 'open') return;
    drag = { y: e.clientY, k: app.getBoundingClientRect().width / app.clientWidth, track: [[e.timeStamp, e.clientY]], moved: false }; el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    const dy = (e.clientY - drag.y) / drag.k; if (!drag.moved && Math.abs(dy) < 6) return;
    drag.moved = true;
    goal.open = 1 - clamp(dy, 0, 1e4) / sheet.offsetHeight; wake();
    drag.track.push([e.timeStamp, e.clientY]); while (e.timeStamp - drag.track[0][0] > 90) drag.track.shift();       // speed over the last 90 ms
  });
  const up = e => {
    if (!drag) return; const { moved, track } = drag, [t, y] = track[0], fast = (e.clientY - y) / Math.max(.016, (e.timeStamp - t) / 1000);
    if (!moved) { drag = null; return; }
    if (goal.open < .72 || fast > 500) { drag = null; close(); } else { drag = null; goal.open = 1; setPhase('opening'); wake(); }
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
$('replay').addEventListener('click', reset);

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() {
  app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812));
  ratio = Math.min(3, Math.max(2, devicePixelRatio) * app.getBoundingClientRect().width / app.clientWidth);
  canvas.width = Math.ceil(slot.clientWidth * ratio); canvas.height = Math.ceil(H * ratio); canvas.style.width = canvas.width / ratio + 'px'; canvas.style.height = canvas.height / ratio + 'px';
  draw();
}
app.style.setProperty('--speed', speed);
const start = () => { reset(); fit(); page.scrollTop = page.scrollHeight * .5512 - Math.max(40, (page.clientHeight - 210) / 2); };
start(); addEventListener('resize', fit); page.querySelector('img').decode().then(() => { start(); paint(); });                    // painted once ahead, so the first real frame has nothing left to prepare
