(() => {
  const { icon, when, renderText, toggleLine, applyLook, repeatLabel } = window.UI;
  const t = window.I18N.t;
  window.I18N.apply();
  const id = new URLSearchParams(location.search).get('id');
  const sheet = document.getElementById('sheet');
  const text = document.getElementById('text');
  const view = document.getElementById('view');
  const whenEl = document.getElementById('when');
  const bTop = document.getElementById('b-top');

  document.getElementById('b-done').innerHTML = icon('check');
  bTop.innerHTML = icon('top');
  document.getElementById('b-back').innerHTML = icon('panel');

  let note = null;
  let saveTimer = null;
  let closing = false;

  const puff = document.getElementById('puff');

  function paint(n) {
    note = n;
    sheet.className = sheet.className.replace(/\bc-\w+/, 'c-' + n.color);
    puff.className = puff.className.replace(/\bc-\w+/, 'c-' + n.color);
    sheet.style.setProperty('--tilt', (n.tilt || 0) * 0.6 + 'deg');
    if (document.activeElement !== text && text.value !== n.text) text.value = n.text;
    if (text.hidden) view.innerHTML = renderText(n.text);
    whenEl.innerHTML = n.remindAt ? icon(n.remindAt <= Date.now() ? 'bell' : n.repeat ? 'repeat' : 'clock') + when(n.remindAt) : '';
    whenEl.title = repeatLabel(n.repeat);
    const top = !!(n.float && n.float.onTop);
    bTop.setAttribute('aria-pressed', String(top));
    bTop.title = top ? t('notAlwaysOnTop') : t('alwaysOnTop');
    document.title = n.text.slice(0, 40);
  }

  async function load(list) {
    const n = (list || (await window.api.list())).find((x) => x.id === id);
    if (n) paint(n);
  }

  // Ver / editar: clic en el texto para escribir, clic en una casilla para marcarla
  view.addEventListener('click', async (e) => {
    if (e.target.closest('a.link')) return; // lo abre el navegador
    const check = e.target.closest('.check');
    if (check && note) {
      check.classList.toggle('on');
      await window.api.update(id, { text: toggleLine(note.text, +check.dataset.line) });
      return;
    }
    if (window.getSelection().toString()) return;
    view.hidden = true;
    text.hidden = false;
    text.focus();
    text.setSelectionRange(text.value.length, text.value.length);
  });
  text.addEventListener('blur', () => {
    const v = text.value.trim();
    clearTimeout(saveTimer);
    if (v && note && v !== note.text) window.api.update(id, { text: v });
    text.hidden = true;
    view.hidden = false;
    view.innerHTML = renderText(v || (note && note.text) || '');
  });
  text.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') text.blur();
  });

  text.addEventListener('input', () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const v = text.value.trim();
      if (v && note && v !== note.text) window.api.update(id, { text: v });
    }, 400);
  });

  document.getElementById('b-done').addEventListener('click', () => {
    if (closing) return;
    closing = true;
    sheet.insertAdjacentHTML(
      'beforeend',
      '<svg class="ink-check" viewBox="0 0 100 100" aria-hidden="true"><path d="M18 54 L40 76 L84 24"/></svg>'
    );
    setTimeout(() => peel(() => window.api.update(id, { done: true })), 520);
  });

  bTop.addEventListener('click', async () => {
    await window.api.floatToggleTop(id);
  });

  // ---------- Pegarse y despegarse ----------
  let landed = false;
  function slap() {
    if (landed) return;
    landed = true;
    sheet.classList.add('slap');
    puff.classList.add('go');
    sheet.addEventListener(
      'animationend',
      (e) => {
        if (e.animationName !== 'slap') return;
        sheet.classList.remove('slap');
        sheet.style.opacity = '1';
      },
      { once: false }
    );
  }
  window.api.on('float:show', slap);
  setTimeout(slap, 900); // por si la ventana ya estaba visible

  function peel(then) {
    sheet.classList.remove('slap');
    sheet.style.opacity = '1';
    sheet.classList.add('peel');
    setTimeout(then, 560);
  }

  function goBack() {
    if (closing) return;
    closing = true;
    peel(() => window.api.floatCloseNow(id));
  }
  document.getElementById('b-back').addEventListener('click', goBack);
  window.api.on('float:peel', goBack);

  // Redimensionar desde la esquina doblada
  const corner = document.getElementById('corner');
  corner.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    corner.setPointerCapture(e.pointerId);
    const sx = e.screenX;
    const sy = e.screenY;
    const sw = window.innerWidth;
    const sh = window.innerHeight;
    let raf = null;
    const move = (ev) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = null;
        window.api.floatResize(sw + ev.screenX - sx, sh + ev.screenY - sy);
      });
    };
    const up = () => {
      corner.removeEventListener('pointermove', move);
      corner.removeEventListener('pointerup', up);
      window.api.floatResized();
    };
    corner.addEventListener('pointermove', move);
    corner.addEventListener('pointerup', up);
  });

  window.api.on('notes:changed', (list) => load(list));
  window.api.on('settings:changed', applyLook);
  window.api.settings().then(applyLook);
  load();
  setInterval(() => note && paint(note), 30000);
})();
