// The home page: a board that is one wire short, the wire that lights up as you scroll, and the clips that go public later.
import { Game, calm } from './play.js';
import { LEVELS, MACHINES } from './levels.js';
import { soundKey, make } from './stage.js';
import * as audio from './audio.js';

const $ = id => document.getElementById(id), stage = $('stage'), canvas = $('board'), deck = $('deck'), title = $('title'), ask = $('ask'), status = $('status'), machines = $('machines');
const DONE = { lift: ['And up it goes.', 'One wire closed the loop.'], door: ['Light on, door open.', 'Two branches, one battery.'], crane: ['The site is awake.', 'Beacon, hook and trolley, all on one battery.'], crossing: ['Down for the train. Up again after.', 'Every train on the table gets tested.'] };
let current = 'lift', game = null, idle = 0, touched = false, next = null;

const fit = (w, h) => {
  const s = stage.getBoundingClientRect(), low = h < 500 && w >= 600, phone = w <= 760 && !low, floor = h - (status.getBoundingClientRect().bottom - 26 - s.top) + 8;
  if (low) return { x: w * .3, y: h * .2, w: w * .68, h: h * .66 };
  if (phone) { const top = $('ask').getBoundingClientRect().bottom - s.top + 4; return { x: w * .02, y: floor, w: w * .96, h: Math.max(140, h - top - floor) }; }
  return { x: w * .36, y: Math.max(90, floor), w: w * .6, h: Math.max(180, h * .9 - Math.max(90, floor)) };
};
function words(a, b) { title.textContent = a; ask.textContent = b; }
function pick(slug, mine = true) {
  if (mine) { touched = true; audio.wake(); }
  current = slug; for (const b of machines.children) if (b.dataset.slug) b.setAttribute('aria-pressed', b.dataset.slug === slug);
  offer(false); game.open(slug);
}
function offer(on) {
  if (next) { next.remove(); next = null; }
  if (!on) return;
  const at = MACHINES.indexOf(current) + 1;
  next = at < MACHINES.length ? make('button', { className: 'key main', type: 'button', textContent: 'Next machine' }) : make('a', { className: 'key main', href: 'challenge/', textContent: 'Now try four wires' });
  if (at < MACHINES.length) next.addEventListener('click', () => pick(MACHINES[at]));
  machines.after(next); if (matchMedia('(max-width: 760px)').matches) next.classList.add('small');
}
try {
  game = window.circuits = new Game(canvas, {
    say(text, tone) { status.textContent = text; status.dataset.tone = tone; },
    level(level) { stage.dataset.theme = level.theme; words(LEVELS[current].title, LEVELS[current].ask); status.textContent = ''; },
    ready() { game.say(''); const k = [...game.level.answer][0]; game.board.hint = { k: k[0], ports: k[1], start: game.board.now }; clearTimeout(idle); idle = setTimeout(show, 9000); },
    miss() { if (!game.busy && !game.done) { const k = [...game.level.answer][0]; game.board.hint = { k: k[0], ports: k[1], start: game.board.now }; game.board.callSockets(); } },
    win() { words(...DONE[current]); offer(true); },
    settled() { clearTimeout(idle); if (!touched) idle = setTimeout(() => { if (!touched && game.visible && !document.hidden) pick(MACHINES[(MACHINES.indexOf(current) + 1) % MACHINES.length], false); }, 5000); },
  }, { solid: true, simple: true, fit });
  canvas.addEventListener('pointerleave', () => game.leave());
  for (const type of ['pointerdown', 'keydown']) canvas.addEventListener(type, () => { touched = true; clearTimeout(idle); });
  for (const b of machines.children) b.addEventListener('click', () => { clearTimeout(idle); if (b.dataset.slug !== current || game.done) pick(b.dataset.slug); });
  soundKey($('sound')); game.open(current); document.fonts.ready.then(() => game.layout());
} catch (error) { console.warn(error); $('fallback').hidden = false; stage.classList.add('flat'); words('Lay the wires. Watch it run.', 'This browser cannot draw the 3D board. The clips below show it running.'); }
/** Nobody touched it for a while: the wire drops in by itself, so whoever only watches still sees it run. */
function show() {
  if (touched || calm.matches || !game.visible || document.hidden || game.busy || game.done) { if (!touched && !game.done) idle = setTimeout(show, 4000); return; }
  game.change(new Map(game.level.answer));
}
// Phones have no room for the store buttons beside the headline: they sit under the board instead.
const small = matchMedia('(max-width: 760px) and (min-height: 500px)'), stores = document.querySelector('.intro .stores');
const place = () => { if (small.matches) deck.append(stores); else $('intro').append(stores); if (game && game.level) game.layout(); };
place(); small.addEventListener('change', place);

// The wire down the page.
const slabs = [...document.querySelectorAll('.slab')]; let due = false;
const light = () => {
  due = false; const end = scrollY + innerHeight > document.documentElement.scrollHeight - 60, mark = end ? innerHeight : innerHeight * .66;
  for (const s of slabs) { const r = s.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) { if (r.top < 0) s.classList.add('on'); continue; } s.style.setProperty('--lit', Math.max(0, mark - r.top) + 'px'); s.classList.toggle('on', mark - r.top > 130 || end); }
};
addEventListener('scroll', () => { if (!due) { due = true; requestAnimationFrame(light); } }, { passive: true }); addEventListener('resize', light); light();

// Clips scheduled on YouTube appear here an hour after they go public.
const now = Date.now(); let fresh = 0;
for (const li of document.querySelectorAll('[data-from]')) if (Date.parse(li.dataset.from) < now) { li.hidden = false; fresh++; li.parentElement.prepend(li); }
if (fresh) $('count').textContent = +$('count').textContent + fresh;
for (const reel of document.querySelectorAll('.reel')) {
  const all = [...reel.children].filter(li => !li.hidden), n = all.length, big = n % 4;
  reel.classList.toggle('trio', n === 3);
  if (n !== 3) (big === 1 ? [0] : big === 2 ? (n === 6 ? [0, 1] : [0, 7]) : big === 3 ? [0, 1, 2] : []).forEach(i => { const li = all[i], img = li.querySelector('img'); li.classList.add('big'); if (img.sizes) img.sizes = '(max-width: 700px) 74vw, (max-width: 1080px) 92vw, 620px'; });
}
