// The controls round a live board: tray, TEST, undo, erase, hint, status line and the drop of the word PERFECT.
import { Game, pieceIcon, KIND_NAMES, KINDS, calm } from './play.js';
import * as audio from './audio.js';

export const ICONS = {
  test: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.6v14.8c0 1.2 1.3 2 2.4 1.3l11.4-7.4c.9-.6.9-2 0-2.6L9.4 3.3C8.300 2.600 7 3.400 7 4.600Z"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9h9a5.500 5.500 0 0 1 0 11H9M9 4 4 9l5 5"/></svg>',
  erase: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m13.700 3.600 6.700 6.700a2 2 0 0 1 0 2.800l-6 6H20v2.400H8.200L3.600 16.900a2 2 0 0 1 0-2.800L10.900 3.600a2 2 0 0 1 2.800 0ZM5.900 15.500l3.300 3.600h1.800l2.200-2.200-5.100-5.100Z"/></svg>',
  hint: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-4.200 12.600c.8.600 1.200 1.300 1.200 2.200v.2h6v-.2c0-.9.4-1.600 1.200-2.200A7 7 0 0 0 12 2ZM9 18.400h6v1.200c0 1.300-1.200 2.400-3 2.400s-3-1.100-3-2.400Z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path fill="currentColor" d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z"/><path class="on" d="M15.500 9.200a4 4 0 0 1 0 5.600M18.300 6.400a8 8 0 0 1 0 11.200"/><path class="off" d="m16 9.500 5 5m0-5-5 5"/></svg>',
};
const $ = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const [k, v] of Object.entries(props.attr || {})) e.setAttribute(k, v); e.append(...kids); return e; };
export { $ as make };

export function soundKey(button) {
  const show = () => { button.innerHTML = ICONS.sound; button.classList.toggle('muted', !audio.isOn()); button.setAttribute('aria-pressed', audio.isOn()); button.setAttribute('aria-label', audio.isOn() ? 'Sound is on' : 'Sound is off'); button.title = audio.isOn() ? 'Turn the sound off' : 'Turn the sound on'; };
  button.addEventListener('click', () => { audio.setOn(!audio.isOn()); show(); });
  show();
}

/** Builds the controls inside `deck` and returns the game. */
export function createStage({ canvas, deck, stage, hooks = {}, options = {} }) {
  const status = $('p', { className: 'status', attr: { role: 'status', 'aria-live': 'polite' } }), rows = $('ul', { className: 'rows', hidden: true }), tray = $('div', { className: 'tray', attr: { role: 'group', 'aria-label': 'Wires in your tray' } }), actions = $('div', { className: 'actions' });
  const undo = $('button', { className: 'key round', type: 'button', innerHTML: ICONS.undo, title: 'Undo', attr: { 'aria-label': 'Undo' } }), test = $('button', { className: 'key main test', type: 'button', innerHTML: ICONS.test + '<span>Test</span>' }), erase = $('button', { className: 'key round', type: 'button', innerHTML: ICONS.erase, title: 'Erase', attr: { 'aria-label': 'Erase wires', 'aria-pressed': 'false' } }), hint = $('button', { className: 'key round', type: 'button', innerHTML: ICONS.hint, title: 'Hint', attr: { 'aria-label': 'Show a hint' } });
  actions.append(undo, test, erase, hint); deck.append(status, rows, tray, actions);
  const tiles = {}; let game = null;
  const change = () => {
    if (!game || !game.session) return;
    for (const kind of KINDS) {
      const t = tiles[kind]; if (!t) continue;
      const left = game.session.remaining(kind); t.lastChild.textContent = left; t.classList.toggle('empty', left <= 0); t.setAttribute('aria-pressed', game.armed === kind); t.setAttribute('aria-label', KIND_NAMES[kind] + ', ' + left + ' left');
    }
    undo.disabled = game.busy || !game.session.canUndo; erase.disabled = game.busy || !game.session.placed.size; erase.setAttribute('aria-pressed', game.erasing); test.disabled = game.busy; hint.disabled = game.busy;
    test.classList.toggle('ready', !game.busy && !game.done && game.session.left === 0);
    if (hooks.change) hooks.change();
  };
  game = new Game(canvas, {
    ...hooks, change,
    say(text, tone) { status.textContent = text; status.dataset.tone = tone; },
    busy(on) { stage.classList.toggle('busy', on); change(); if (hooks.busy) hooks.busy(on); },
    level(level) {
      stage.dataset.theme = level.theme; tray.replaceChildren(); for (const k of Object.keys(tiles)) delete tiles[k];
      for (const kind of KINDS) { if (kind === 'bridge' && !level.inventory.bridge || kind === 'tee' && !level.inventory.tee && level.inventory.bridge) continue; tray.append(tiles[kind] = tile(kind)); }
      if (hooks.level) hooks.level(level);
    },
    rows(list, at) {
      rows.hidden = !list; if (!list) return;
      if (rows.children.length !== list.length) rows.replaceChildren(...list.map(r => $('li', { textContent: r.name })));
      [...rows.children].forEach((li, i) => { li.className = at < 0 ? '' : i < at ? 'done' : i === at ? 'now' : ''; });
    },
    cursor(x, y, filled) { status.textContent = `Column ${x + 1}, row ${y + 1}, ${filled ? 'a wire. Enter turns it, Delete lifts it.' : 'empty. Enter places a wire.'}`; status.dataset.tone = ''; },
  }, { solid: true, ...options });

  function tile(kind) {
    const t = $('button', { className: 'tile', type: 'button', innerHTML: pieceIcon(kind) + `<span>${KIND_NAMES[kind]}</span><b></b>` });
    let drag = null;
    t.addEventListener('pointerdown', e => { if (e.button || game.busy || game.session.remaining(kind) <= 0) return; audio.wake(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, icon: null }; try { t.setPointerCapture(e.pointerId); } catch {} });
    t.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
      if (!drag.icon && far > 9) { drag.icon = $('div', { className: 'carried', innerHTML: pieceIcon(kind) }); document.body.append(drag.icon); audio.play('select'); game.touch(); }
      // On a phone the piece floats above the finger, so the socket stays in view.
      if (drag.icon) { const lift = e.pointerType === 'touch' ? 46 : 0; drag.icon.style.transform = `translate(${e.clientX}px,${e.clientY - lift}px)`; const over = game.dragOver(kind, e.clientX, e.clientY - lift); drag.icon.style.opacity = over >= 0 ? .25 : 1; }
    });
    const end = (e, cancelled) => { if (!drag || drag.id !== e.pointerId) return; const { icon } = drag; drag = null; if (!icon) return; icon.remove(); t.dataset.dragged = '1'; setTimeout(() => delete t.dataset.dragged, 60); if (cancelled) game.board.ghost = null; else game.drop(kind, e.clientX, e.clientY - (e.pointerType === 'touch' ? 46 : 0)); };
    t.addEventListener('pointerup', e => end(e)); t.addEventListener('pointercancel', e => end(e, true));
    t.addEventListener('click', () => { if (t.dataset.dragged || game.busy) return; audio.wake(); game.arm(kind); });
    return t;
  }
  undo.addEventListener('click', () => { audio.wake(); game.undo(); }); test.addEventListener('click', () => game.test()); erase.addEventListener('click', () => { audio.wake(); game.erase(); }); hint.addEventListener('click', () => { audio.wake(); game.hint(); });
  canvas.addEventListener('pointerleave', () => game.leave());
  return { game, status, tray, actions, test, rows };
}

/** PERFECT falls in letter by letter, each with its note. */
export function shout(stage, word) {
  const box = $('div', { className: 'shout', attr: { 'aria-hidden': 'true' } });
  [...word].forEach((c, i) => { const s = $('span', { textContent: c }); s.style.setProperty('--i', i); box.append(s); if (!calm.matches) setTimeout(() => audio.ding(i), 330 + i * 70); });
  stage.append(box); setTimeout(() => box.remove(), 4700);
}
