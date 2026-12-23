// Video cards: a still, a short silent preview when you point at it, and the YouTube player only after a click.
const cards = [...document.querySelectorAll('a.clip[data-id]')], still = matchMedia('(prefers-reduced-motion: reduce)');
let dialog = null, order = [], at = 0;

function build() {
  dialog = document.createElement('dialog'); dialog.className = 'player';
  dialog.innerHTML = '<div class="screen"></div><div class="caption"><p></p><div><button class="key" data-step="-1" type="button">Previous</button><button class="key" data-step="1" type="button">Next</button><a class="key" target="_blank" rel="noopener">Open on YouTube</a><button class="key main" data-close type="button">Close</button></div></div>';
  dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); const step = e.target.closest('[data-step]'); if (step) show(at + +step.dataset.step); });
  dialog.addEventListener('close', () => { dialog.querySelector('.screen').replaceChildren(); order[at].focus({ preventScroll: true }); });
  dialog.addEventListener('keydown', e => { if (e.key === 'ArrowRight') show(at + 1); if (e.key === 'ArrowLeft') show(at - 1); });
  document.body.append(dialog);
}
function show(i) {
  at = (i + order.length) % order.length;
  const card = order[at], id = card.dataset.id, wide = 'wide' in card.dataset, frame = document.createElement('iframe'), name = card.dataset.title || card.querySelector('.name').textContent;
  frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&loop=1&playlist=${id}`; frame.title = name; frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
  dialog.classList.toggle('wide', wide); dialog.querySelector('.screen').replaceChildren(frame); dialog.querySelector('p').textContent = name; dialog.querySelector('a').href = card.href;
  for (const b of dialog.querySelectorAll('[data-step]')) b.hidden = order.length < 2;
  if (dialog.open && !dialog.querySelector('.caption').contains(document.activeElement)) dialog.querySelector('[data-close]').focus();
}
for (const card of cards) {
  card.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || typeof HTMLDialogElement === 'undefined') return;
    e.preventDefault(); if (!dialog) build(); order = cards.filter(c => c.offsetParent); show(order.indexOf(card)); dialog.showModal();
    dialog.querySelector('[data-close]').focus({ focusVisible: false }); // not the video: the arrow keys and Esc have to reach the dialog
  });
  const film = card.querySelector('video');
  if (!film) continue;
  const play = () => { if (still.matches) return; if (!film.src) film.src = film.dataset.src; film.play().then(() => card.classList.add('moving'), () => {}); }, stop = () => { card.classList.remove('moving'); film.pause(); };
  card.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') play(); }); card.addEventListener('pointerleave', stop); card.addEventListener('focus', play); card.addEventListener('blur', stop);
  card.start = play; card.stop = stop;
}
// Without a mouse, the card in the middle of the screen moves on its own.
if (matchMedia('(hover: none)').matches && !still.matches && !(navigator.connection && navigator.connection.saveData)) {
  const near = new Set(); let live = null, due = 0;
  const pick = () => { due = 0; let best = null, close = 1e9; for (const c of near) { const r = c.getBoundingClientRect(), d = Math.hypot(r.left + r.width / 2 - innerWidth / 2, (r.top + r.height / 2 - innerHeight / 2) * 1.2); if (d < close) { close = d; best = c; } } if (best !== live) { if (live) live.stop(); live = best; if (live) live.start(); } };
  const ask = () => { if (!due) due = setTimeout(pick, 160); };
  const eye = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) near.add(e.target); else near.delete(e.target); ask(); }, { threshold: .75 });
  cards.filter(c => c.start).forEach(c => eye.observe(c)); addEventListener('scroll', ask, { passive: true }); document.querySelectorAll('.reel').forEach(r => r.addEventListener('scroll', ask, { passive: true }));
}
