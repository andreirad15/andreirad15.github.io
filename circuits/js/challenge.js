// The challenge page: five real boards on one wire, starting with four missing wires and two lifts.
import { createStage, soundKey, shout, make, ICONS } from './stage.js';
import { LEVELS, LADDER } from './levels.js';
import { key } from './rules.js';
import * as audio from './audio.js';

const stage = document.getElementById('stage'), canvas = document.getElementById('board'), deck = document.getElementById('deck'), title = document.getElementById('title'), ask = document.getElementById('ask'), fact = document.getElementById('fact'), ladder = document.getElementById('ladder'), stores = document.getElementById('stores');
const WON = {
  challenge: 'There were 13,440 ways to lay those four wires. You found the one that works.',
  crossed: 'Crossing the wires turned the current around, so the motor lifts the door.',
  still: 'The two sides balance. No current crosses the lift, so it stays put.',
  hook: 'Beacon on, hook up. The site is open.',
  train: 'Barrier down for the train, up again once it has passed.',
};
let saved = {}; try { saved = JSON.parse(localStorage.getItem('circuits-boards') || '{}') || {}; } catch {}
let current = 'challenge', panel = null, helped = false;

const fit = (w, h) => {
  const s = stage.getBoundingClientRect(), phone = w < 760, low = h < 640 && w >= 600, line = panel || deck.querySelector('.status'), text = document.getElementById('intro').getBoundingClientRect();
  const under = line ? line.getBoundingClientRect() : deck.getBoundingClientRect(), floor = h - ((panel ? under.top : under.bottom - 26) - s.top) + (panel ? 4 : 8);
  // Short windows keep the controls in the right corner, so the board gets the full height on the left.
  if (low) return { x: w * .03, y: h * .07, w: w * .74, h: h * .8 };
  const top = phone ? (stage.classList.contains('show') ? 58 : text.bottom - s.top + 2) : h * .095, bottom = Math.max(100, floor);
  return { x: w * (phone ? .02 : .05), y: bottom, w: w * (phone ? .96 : .9), h: Math.max(120, h - top - bottom) };
};

let ui;
try {
  ui = createStage({ canvas, deck, stage, options: { fit }, hooks: {
    level(level) { stage.classList.remove('show'); title.innerHTML = level.title.replace('. ', '. <br>'); ask.textContent = level.ask; fact.hidden = level.slug !== 'challenge'; [...ladder.querySelectorAll('button')].forEach(b => { if (b.dataset.slug === level.slug) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); },
    ready() {
      const g = ui.game;
      g.say(g.level.slug === 'challenge' ? 'Drag from the gold terminal to lay a wire, or tap a socket.' : 'Drag to draw. Tap a wire to turn it, hold it to lift it.');
      if (g.level.slug === 'challenge' && !helped) g.showStroke([key(2, 4), key(2, 3), key(2, 2)]);
    },
    busy(on) { if (on && !ui.game.done) stage.classList.add('show'); else if (!on && !ui.game.done) stage.classList.remove('show'); },
    change() { if (ui && ui.game.session && ui.game.session.moves) helped = true; },
    win({ perfect, tests, moves }) {
      saved[current] = true; try { localStorage.setItem('circuits-boards', JSON.stringify(saved)); } catch {}
      light(); if (perfect) shout(stage, 'PERFECT');
      const run = ui.game.run; setTimeout(() => { if (ui.game.run === run) finish({ perfect, tests, moves }); }, perfect ? 2600 : 1500);
    },
  } });
} catch (error) {
  console.warn(error); document.getElementById('fallback').hidden = false; stage.classList.add('flat');
  deck.append(make('p', { className: 'status', textContent: 'This browser cannot draw the 3D board, but your phone can.' }), stores.content.cloneNode(true));
}

function light() { for (const b of ladder.querySelectorAll('button')) b.classList.toggle('lit', !!saved[b.dataset.slug]); }
function clear() { if (panel) { panel.remove(); panel = null; stage.classList.remove('show'); } for (const e of [ui.status, ui.tray, ui.actions]) e.hidden = false; }
function go(slug) { clear(); current = slug; audio.wake(); history.replaceState(null, '', slug === 'challenge' ? location.pathname + location.search : '#' + slug); ui.game.open(slug); }

function finish({ perfect, tests }) {
  const at = LADDER.indexOf(current), next = LADDER[at + 1], box = panel = make('div', { className: 'won' });
  const again = make('button', { className: 'key', type: 'button', textContent: 'Play it again' }); again.addEventListener('click', () => go(current));
  const share = make('button', { className: 'key', type: 'button', textContent: 'Share' }); share.addEventListener('click', () => pass(share));
  const choices = make('div', { className: 'choices' });
  box.append(make('h2', { textContent: perfect ? 'Right on the first test' : `Solved in ${tests} test${tests > 1 ? 's' : ''}` }), make('p', { textContent: WON[current] }), choices);
  if (next) { const on = make('button', { className: 'key main', type: 'button', innerHTML: `<span>Next: ${LEVELS[next].name.toLowerCase()}</span>` }); on.addEventListener('click', () => go(next)); choices.append(on, share, again); }
  else { box.children[1].textContent += ' That was the fifth board. The game has 160.'; choices.append(share, again); }
  if (at === 0 || !next) box.append(stores.content.cloneNode(true));
  for (const e of [ui.status, ui.tray, ui.actions]) e.hidden = true; ui.rows.hidden = true;
  deck.append(box); (choices.firstChild).focus({ preventScroll: true }); ui.game.layout(true);
}
async function pass(button) {
  const url = 'https://andreirad15.github.io/circuits/challenge/', text = 'Four wires, two lifts, one way that works. Can you find it?';
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Four wires. Two lifts.', text, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; }
  catch { const field = make('input', { value: url, readOnly: true, className: 'copy', attr: { 'aria-label': 'Link to this puzzle' } }); button.replaceWith(field); field.focus(); field.select(); return; }
  setTimeout(() => { button.textContent = 'Share'; }, 2200);
}

if (ui) {
  LADDER.forEach((slug, i) => { const b = make('button', { type: 'button', title: LEVELS[slug].name, attr: { 'aria-label': `Board ${i + 1} of ${LADDER.length}: ${LEVELS[slug].name}` } }); b.dataset.slug = slug; b.addEventListener('click', () => { if (slug !== current || panel) go(slug); }); ladder.append(make('li', {}, b)); });
  light(); soundKey(document.getElementById('sound'));
  const asked = location.hash.slice(1); if (LADDER.includes(asked)) current = asked;
  ui.game.open(current); window.circuits = ui.game;
  document.fonts.ready.then(() => ui.game.layout());
}
void ICONS;
