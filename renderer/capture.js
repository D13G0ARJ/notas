(() => {
  const { icon, sentence, escape, autosize, COLORS, applyLook, repeatLabel } = window.UI;
  window.I18N.apply();
  document.title = window.I18N.t('quickNote');
  const sheet = document.getElementById('sheet');
  const text = document.getElementById('text');
  const preview = document.getElementById('preview');
  const previewText = document.getElementById('preview-text');
  const colors = document.getElementById('colors');

  let color = localStorage.getItem('capture-color') || 'limon';
  let skipDate = false;
  let leaving = false;
  let parseTimer = null;

  document.getElementById('preview-x').innerHTML = icon('x');
  colors.innerHTML = COLORS.map(
    ([c, name]) => `<button type="button" class="swatch c-${c}" data-color="${c}" title="${name}" aria-label="${name}" tabindex="-1"></button>`
  ).join('');

  function paint() {
    sheet.className = sheet.className.replace(/\bc-\w+/, 'c-' + color);
    colors.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === color)));
  }
  paint();

  colors.addEventListener('mousedown', (e) => e.preventDefault());
  colors.addEventListener('click', (e) => {
    const b = e.target.closest('.swatch');
    if (!b) return;
    color = b.dataset.color;
    localStorage.setItem('capture-color', color);
    paint();
  });

  async function updatePreview() {
    const v = text.value;
    const p = v.trim() && !skipDate ? await window.api.parse(v) : null;
    if (p) {
      const rep = p.repeat ? ', ' + repeatLabel(p.repeat).toLowerCase() : '';
      previewText.innerHTML = p.startup
        ? icon('power') + escape(window.I18N.t('startupPreview'))
        : icon(p.repeat ? 'repeat' : 'bell') + escape(sentence(p.remindAt) + rep);
      preview.hidden = false;
    } else preview.hidden = true;
  }

  text.addEventListener('input', () => {
    autosize(text);
    clearTimeout(parseTimer);
    parseTimer = setTimeout(updatePreview, 150);
  });

  document.getElementById('preview-x').addEventListener('mousedown', (e) => e.preventDefault());
  document.getElementById('preview-x').addEventListener('click', () => {
    skipDate = true;
    preview.hidden = true;
  });

  function hide(kind) {
    if (leaving) return;
    leaving = true;
    sheet.classList.remove('in');
    sheet.classList.add(kind);
    setTimeout(() => {
      window.api.hideCapture();
      sheet.classList.remove(kind);
      leaving = false;
    }, kind === 'fly' ? 480 : 160);
  }

  async function save() {
    const v = text.value.trim();
    if (!v) return hide('out');
    const skip = skipDate;
    text.value = '';
    skipDate = false;
    preview.hidden = true;
    hide('fly');
    await window.api.create({ text: v, color, parseDates: !skip });
    window.api.captureSaved();
  }

  text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      hide('out');
    }
  });

  window.api.on('settings:changed', applyLook);
  window.api.settings().then(applyLook);

  window.api.on('capture:open', () => {
    leaving = false;
    sheet.classList.remove('out', 'fly', 'in');
    void sheet.offsetWidth;
    sheet.classList.add('in');
    autosize(text);
    text.focus({ preventScroll: true });
    text.setSelectionRange(text.value.length, text.value.length);
    updatePreview();
  });

  // Al hacer clic fuera se guarda como borrador y se cierra
  window.api.on('capture:blur', () => {
    if (!leaving) hide('out');
  });
})();

