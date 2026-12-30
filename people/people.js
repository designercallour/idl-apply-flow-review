// Add past people: tick who comes along, the numbers count with you → ADD → the picked cards glide from this list to
// their places in the lineup, and the others make room.
// ?speed=0.25 plays in slow motion. ?reduced previews the reduced-motion version.
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const app = $('app'), before = $('before'), after = $('after'), list = $('list'), lineup = $('lineup'), toast = $('toast'), add = $('add');
const query = new URLSearchParams(location.search);
const speed = +query.get('speed') || 1;
const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── People ────────────────────────────────────────────────────────────────
// [key, name, dancer, what is missing]. Both lists are A to Z.
const PAST = [['cayle', 'Cayle Bynoe', true], ['chance', 'Chance Heremaia-Bristow', true], ['renee', 'Renee Scofield', true, 'Profile incomplete'], ['scarlett', 'Scarlett Burns', true], ['sena', 'Sena Umeda', true, 'Profile incomplete'], ['amber', 'Amber Bendell', false]];
const LINEUP = [['calvin', 'Calvin Murphy', true, 'Profile incomplete', 'Waiver not signed'], ['oceanna', 'Oceanna Paul', true, 'Profile incomplete'], ['aiyana', 'Aiyana Dothard', true], ['bailey', 'Bailey Tomokino', true], ['christian', 'Christian Segi', true], ['daisy', 'Daisy Martin', true], ['david', 'David Pina', true], ['isla', 'Isla Potini', false], ['jordan', 'Jordan Lecurieux-Lafayette', true]];
const NEEDED = 15, NO_PHOTO = ['sena', 'calvin', 'oceanna'];

const ICON = {
  'Profile incomplete': '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#f4a94c" aria-hidden="true"><circle cx="6" cy="4" r="1.5"/><path d="M2.5 9.5v-.75C2.5 7.6 4.8 7 6 7s3.5.6 3.5 1.75v.75z"/></svg>',
  'Waiver not signed': '<svg width="12" height="12" viewBox="0 0 24 24" fill="#f4a94c" aria-hidden="true"><path d="M20.7 7c.4-.4.4-1 0-1.4l-2.3-2.3c-.4-.4-1-.4-1.4 0l-1.9 1.8 3.8 3.8M3 17.2V21h3.8l11-11.1-3.7-3.7L3 17.2Z"/></svg>',
  more: '<svg class="more" width="20" height="20" viewBox="0 0 20 20" fill="#d5d7d9" aria-hidden="true"><path d="m7.16 13.82 3.82-3.82-3.82-3.83L8.34 5l5 5-5 5-1.18-1.18Z"/></svg>',
  tick: '<span class="box"></span><svg class="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="m4.2 10.1 4 4L16 5.6"/></svg>',
};
const photo = key => `assets/${NO_PHOTO.includes(key) ? 'plate' : key}.webp`;
const body = ([key, name, dancer], tag, end) => `<span class="body"><span class="face"><img src="${photo(key)}" alt=""></span><b>${name}</b><span class="meta">${dancer ? 'Dancer' : 'Non-Dancer'}${tag ? `<i></i><em>${tag}</em>` : ''}</span>${end}</span>`;
const band = ([, , , ...missing]) => missing.length ? `<span class="band">${missing.map(m => ICON[m] + m).join('<i></i>')}</span>` : '';
const pickRow = p => `<li><label class="row" data-key="${p[0]}">${body(p, '', `<input type="checkbox">${ICON.tick}`)}${band(p)}</label></li>`;
const lineupRow = (p, fresh) => `<li class="move${fresh ? ' fresh' : ''}" data-key="${p[0]}"><div class="row">${body(p, fresh ? 'Joined today' : '', ICON.more + (fresh ? ICON.tick : ''))}${band(p)}</div></li>`;

// ── Motion ────────────────────────────────────────────────────────────────
const LANDED = .97;                             // how far the cards are when the numbers change
const APART = .05;                              // seconds between one card and the next
// Springs chase a goal. The soft start lets the goal itself move gently, so nothing begins or ends with a jerk.
// [speed in Hz, damping (1 = no bounce), soft start in s]
const SPRING = { view: [1.1, 1, .05], toast: [1.6, .9, .03] }, CARD = [.95, 1, .09];
const S = {}, goal = {}, eased = {}, vel = {};
let phase, clock = 0, last = 0, running = false, cards = [], quiet = [];

function spring(s, [hz, damping, soft], to, dt) {
  const w = 2 * Math.PI * hz;
  s.e += (to - s.e) * (1 - Math.exp(-dt / soft)); s.v += (w * w * (s.e - s.x) - 2 * damping * w * s.v) * dt; s.x += s.v * dt;
}
function set(values) { for (const k in values) { S[k] = { x: values[k], e: values[k], v: 0 }; goal[k] = values[k]; } }
function step(dt) {
  clock += dt;
  for (const k in SPRING) spring(S[k], SPRING[k], goal[k], dt);
  for (const c of cards) if (clock > c.wait) spring(c, CARD, 1, dt);
  if (phase === 'adding' && cards.every(c => c.x > LANDED)) land();
}
function frame(now) {
  // shortcut: a stalled frame slows the motion instead of jumping, raise the cap if the timing must match a video
  const dt = Math.min(.04, (now - last) / 1000) * speed; last = now;
  const n = Math.ceil(dt * 480);
  for (let i = 0; i < n; i++) step(dt / n);
  draw();
  if (phase === 'adding' || cards.some(c => c.x < .9995) || Object.keys(SPRING).some(k => Math.abs(S[k].v) > .002 || Math.abs(goal[k] - S[k].x) > .001)) requestAnimationFrame(frame); else running = false;
}
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
function draw() {
  const f = clamp(S.view.x, 0, 1), there = phase !== 'pick';
  before.style.opacity = 1 - clamp(f * 2.4, 0, 1); before.style.visibility = f > .98 ? 'hidden' : ''; after.style.visibility = there ? 'visible' : '';
  if (there) {
    const come = clamp(f * 1.7 - .7, 0, 1);
    for (const el of quiet) el.style.opacity = come;
    lineup.style.clipPath = come < 1 ? `inset(0 0 ${26 * (1 - f)}px)` : '';                      // the first screen has a line more at the bottom
    for (const c of cards) {
      const p = c.x, up = c.fresh ? Math.sin(Math.PI * clamp(p, 0, 1)) : 0;
      c.el.style.transform = p > .9995 ? '' : `translateY(${c.from * (1 - p)}px)`;
      if (!c.fresh) continue;
      const row = c.el.firstElementChild;
      row.style.transform = up > .001 ? `scale(${1 + .025 * up})` : ''; row.style.boxShadow = up > .001 ? `0 ${14 * up}px ${28 * up}px rgba(0,0,0,${.5 * up})` : '';
      for (const el of row.querySelectorAll('.box,.tick')) el.style.opacity = clamp(1 - p * 2.5, 0, 1);
      for (const el of row.querySelectorAll('.more,.meta i,.meta em')) el.style.opacity = clamp(p * 2.5 - 1.4, 0, 1);
    }
  }
  toast.style.visibility = S.toast.x > .01 ? 'visible' : ''; toast.style.opacity = clamp(S.toast.x * 2, 0, 1); toast.style.transform = `translateY(${-60 * (1 - S.toast.x)}px)`;
}

// ── Numbers ───────────────────────────────────────────────────────────────
// Changes a line of text; only the parts that are different roll, up when a number grows and down when it shrinks.
function say(el, text) {
  if (el.dataset.text === text) return;
  const cut = s => s.split(/(\d+)/).filter(Boolean), old = cut(el.dataset.text || ''), now = cut(text), same = old.length === now.length;
  const roll = !reduced && el.dataset.text !== undefined;
  el.dataset.text = text; el.replaceChildren();
  (same || !roll ? now : [text]).forEach((part, i) => {
    const was = same ? old[i] : old.join('');
    if (!roll || was === part) return el.append(part);
    const seg = document.createElement('span'), out = document.createElement('span'), to = document.createElement('span'), way = +part < +was ? -1 : 1, time = { duration: 340 / speed, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' };
    seg.className = 'seg'; out.textContent = was; out.setAttribute('aria-hidden', true); to.textContent = part; seg.append(out, to); el.append(seg);
    out.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${-70 * way}%)` }], time);
    to.animate([{ opacity: 0, transform: `translateY(${70 * way}%)` }, { opacity: 1, transform: 'none' }], time).finished.then(() => seg.replaceWith(part), () => {});
  });
}
const dancers = people => people.filter(p => p[2]).length, picked = () => PAST.filter(p => BOX[p[0]].checked);
function count() {
  const n = picked().length, all = dancers(LINEUP) + dancers(picked()), left = Math.max(0, NEEDED - all);
  say($('legal'), `${all} dancers ${n ? 'after adding' : 'in the lineup'}. ${left} more needed.`);
  say(add, n ? `ADD ${n} TO LINEUP` : 'ADD TO LINEUP'); add.setAttribute('aria-disabled', !n);
}
const members = n => `${n} member${n === 1 ? '' : 's'}`;
function total(people) {                        // everything on the lineup screen that counts people
  const open = people.filter(p => p[3]).length;
  say($('count'), `Lineup (${people.length})`); say($('need'), `${Math.max(0, NEEDED - dancers(people))} more dancers needed.`); say($('open'), members(open)); say($('done'), members(people.length - open));
}

// ── Steps ─────────────────────────────────────────────────────────────────
function setPhase(next) { phase = app.dataset.phase = next; clock = 0; before.inert = next !== 'pick'; after.inert = next !== 'done'; }
function fill(fresh) {                          // new people come first in their group until they are not new any more
  for (const [id, own] of [['incomplete', p => p[3]], ['complete', p => !p[3]]]) $(id).innerHTML = fresh.filter(own).map(p => lineupRow(p, true)).join('') + LINEUP.filter(own).map(p => lineupRow(p)).join('');
}
const yOf = el => el.getBoundingClientRect().top / (app.getBoundingClientRect().width / app.clientWidth);
function start() {
  const fresh = picked(); if (phase !== 'pick' || !fresh.length) return;
  const from = Object.fromEntries(fresh.map(p => [p[0], yOf(document.querySelector(`#before [data-key=${p[0]}]`))]));
  const moving = () => [...lineup.querySelectorAll('.move')], id = el => el.dataset.key || el.textContent;
  // the lineup without them, then with them: whatever moved in between makes room
  fill([]); total(LINEUP); lineup.scrollTop = 0; const old = Object.fromEntries(moving().map(el => [id(el), yOf(el)]));
  fill(fresh); const now = moving(), news = now.filter(el => el.classList.contains('fresh'));
  const first = yOf(news[0]), end = yOf(news.at(-1)) + news.at(-1).offsetHeight, room = lineup.clientHeight, high = yOf(lineup);
  lineup.scrollTop = Math.min(first - high - 42, Math.max(0, end - high - room + 12));                // the new ones have to be in sight
  const moved = lineup.scrollTop; let n = 0;
  cards = now.map(el => { const isNew = el.classList.contains('fresh'); return { el, fresh: isNew, from: (isNew ? from[el.dataset.key] : old[id(el)] - moved) - yOf(el), wait: isNew ? APART * n++ : .1, x: 0, e: 0, v: 0 }; }).filter(c => c.fresh || Math.abs(c.from) > .5);
  quiet = [after.querySelector('.bar'), after.querySelector('footer'), ...lineup.querySelectorAll('.event,.tabs,.need,.filter,.head,li:not(.fresh)')];
  for (const p of fresh) BOX[p[0]].closest('li').style.visibility = 'hidden';                         // from here on only the travelling card is seen
  setPhase('adding');
  if (reduced) { cards = []; set({ view: 1 }); land(); set({ toast: 1 }); draw(); return; }
  goal.view = 1; draw(); wake();
}
function land() {
  setPhase('done'); const n = picked().length;
  total([...LINEUP, ...picked()]); toast.lastElementChild.textContent = `${n} ${n === 1 ? 'person' : 'people'} added to the lineup`; goal.toast = 1;
  after.querySelector('h1').focus({ preventScroll: true }); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(10);
}
function reset() {
  for (const k in BOX) { BOX[k].checked = false; BOX[k].closest('li').style.visibility = ''; BOX[k].closest('.row').style.removeProperty('--wait'); }
  cards = []; quiet = []; set({ view: 0, toast: 0 }); toast.lastElementChild.textContent = ''; list.scrollTop = 0; setPhase('pick'); count(); draw();
}

$('pickDancers').innerHTML = PAST.filter(p => p[2]).map(pickRow).join(''); $('pickOthers').innerHTML = PAST.filter(p => !p[2]).map(pickRow).join('');
const BOX = Object.fromEntries(PAST.map(([key]) => [key, document.querySelector(`[data-key=${key}] input`)]));
for (const [key] of LINEUP) new Image().src = photo(key);                   // fetched ahead, so the lineup comes in with its photos
before.addEventListener('change', e => { e.target.closest('.row').style.removeProperty('--wait'); count(); });
$('all').addEventListener('click', () => {      // every dancer, one after the other; again takes them all off
  const them = PAST.filter(p => p[2]).map(p => BOX[p[0]]), on = them.some(b => !b.checked);
  them.filter(b => b.checked !== on).forEach((b, i) => { b.closest('.row').style.setProperty('--wait', i * .06 + 's'); b.checked = on; }); count();
});
add.addEventListener('click', start);
$('replay').addEventListener('click', reset);

// Fit: the Figma frame at 375 × 812, scaled down only when there is less room.
function fit() { app.style.setProperty('--zoom', Math.min(1, (innerHeight - 32) / 812)); }
app.style.setProperty('--speed', speed);
reset(); fit(); addEventListener('resize', fit);
