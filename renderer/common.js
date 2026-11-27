// Utilidades compartidas por las ventanas
window.UI = (() => {
  const L = window.I18N.lang;
  const t = window.I18N.t;
  const COLORS =
    L === 'en'
      ? [
          ['limon', 'Lemon'],
          ['durazno', 'Peach'],
          ['menta', 'Mint'],
          ['cielo', 'Sky'],
          ['lila', 'Lilac'],
          ['hueso', 'Bone'],
        ]
      : [
          ['limon', 'Limón'],
          ['durazno', 'Durazno'],
          ['menta', 'Menta'],
          ['cielo', 'Cielo'],
          ['lila', 'Lila'],
          ['hueso', 'Hueso'],
        ];

  const P = {
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    palette:
      '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-1 .8-1.7 1.9-1.7h2.1a3.7 3.7 0 0 0 3.7-3.7C20.5 6.9 16.7 3.5 12 3.5z"/><circle cx="7.7" cy="11" r="1"/><circle cx="10.5" cy="7.6" r="1"/><circle cx="15" cy="7.8" r="1"/>',
    pin: '<path d="M14.5 4.5l5 5-3.2 1.3-3.6 3.6.5 3.6-1.4 1.4-3.5-3.5L4 20.4"/><path d="M8.3 15.9L4.8 12.4l1.4-1.4 3.6.5 3.6-3.6z"/>',
    out: '<rect x="4" y="7" width="11" height="13" rx="1.5"/><path d="M13 4h7v7"/><path d="M20 4l-8 8"/>',
    trash: '<path d="M4.5 7h15"/><path d="M9.5 7V4.8h5V7"/><path d="M6.5 7l.9 12.2h9.2L17.5 7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>',
    gear:
      '<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4.9a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.4A7.5 7.5 0 0 0 7 6.4l-2.4-.9-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-.9a7.5 7.5 0 0 0 2.6 1.5l.4 2.4h4l.4-2.4a7.5 7.5 0 0 0 2.6-1.5l2.4.9 2-3.4z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    undo: '<path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5H15a5 5 0 0 1 0 10h-3"/>',
    phone: '<rect x="7" y="2.8" width="10" height="18.4" rx="2.2"/><path d="M11 17.6h2"/>',
    top: '<path d="M5 4.5h14"/><path d="M12 20V9"/><path d="M7.5 13.5L12 9l4.5 4.5"/>',
    panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    repeat: '<path d="M17 2.5l3 3-3 3"/><path d="M4 11.5v-1a5 5 0 0 1 5-5h11"/><path d="M7 21.5l-3-3 3-3"/><path d="M20 12.5v1a5 5 0 0 1-5 5H4"/>',
    more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
    list: '<rect x="3.5" y="4.5" width="5" height="5" rx="1"/><path d="M4.8 16.8l1.4 1.4 2.6-2.8"/><path d="M12 7h8.5M12 17h8.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    power: '<path d="M12 3.5v7.5"/><path d="M7.2 6.6a7.5 7.5 0 1 0 9.6 0"/>',
    link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  };

  function icon(name, cls = '') {
    return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;
  }

  function startOfDay(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
  }

  function dayDiff(ts, now = Date.now()) {
    return Math.round((startOfDay(ts) - startOfDay(now)) / 86400000);
  }

  function hm(ts) {
    return new Date(ts).toLocaleTimeString(L, { hour: 'numeric', minute: '2-digit' });
  }

  function cap(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function dayWord(ts, now = Date.now()) {
    const days = dayDiff(ts, now);
    const d = new Date(ts);
    if (days === 0) return t('today');
    if (days === 1) return t('tomorrow');
    if (days === -1) return t('yesterday');
    if (days > 1 && days < 7) return d.toLocaleDateString(L, { weekday: 'long' });
    return d.toLocaleDateString(L, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
  }

  /** Etiqueta corta para la nota: "En 25 min", "Hoy, 17:00", "Viernes, 9:00" */
  function when(ts, now = Date.now()) {
    const diff = ts - now;
    if (diff > 0 && diff < 60 * 60 * 1000) return t('inMin', Math.max(1, Math.round(diff / 60000)));
    return t('dayTime', cap(dayWord(ts, now)), hm(ts));
  }

  /** Frase para el aviso de vista previa: "Te aviso mañana a las 9:00" */
  function sentence(ts, now = Date.now()) {
    const diff = ts - now;
    if (diff < 60 * 60 * 1000) return t('remindIn', Math.max(1, Math.round(diff / 60000)));
    const days = dayDiff(ts, now);
    if (days === 0 || days === 1) return t('remindAt', dayWord(ts, now), hm(ts));
    const d = new Date(ts);
    const w =
      days < 7
        ? d.toLocaleDateString(L, { weekday: 'long' })
        : L === 'en'
        ? d.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })
        : d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
    return t('remindOn', w, hm(ts));
  }

  function escape(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function prettyShortcut(acc) {
    return String(acc || '')
      .replace('CommandOrControl', 'Ctrl')
      .split('+')
      .map((k) => (k === 'Space' && L === 'es' ? 'Espacio' : k))
      .map((k) => `<kbd>${escape(k)}</kbd>`)
      .join('<span class="plus">+</span>');
  }

  function autosize(ta) {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  }

  // ---------- Etiquetas y listas con casillas ----------
  const TAG_RE = /(^|[\s(])#([\p{L}\p{N}_-]{1,30})/gu;
  const CHECK_RE = /^(\s*)(?:[-*]\s*)?\[( |x|X)?\]\s?(.*)$/;

  function tags(text) {
    const out = new Set();
    for (const m of String(text).matchAll(TAG_RE)) out.add(m[2].toLowerCase());
    return [...out];
  }

  // Enlaces: "https://..." o "www..." se pueden abrir con un clic (en el navegador)
  const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<]+/gi;
  function withLinks(html) {
    return html.replace(URL_RE, (raw) => {
      const tail = (raw.match(/[.,;:!?)\]]+$/) || [''])[0];
      const url = tail ? raw.slice(0, -tail.length) : raw;
      const href = /^www\./i.test(url) ? 'https://' + url : url;
      let label = url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
      if (label.length > 34) label = label.slice(0, 32) + '…';
      return `<a class="link" href="${href}" target="_blank" rel="noreferrer" title="${href}">${label}</a>${tail}`;
    });
  }

  function withTags(html) {
    return withLinks(html).replace(TAG_RE, (_m, pre, tag) => `${pre}<span class="tag">#${tag}</span>`);
  }

  function checklist(text) {
    let done = 0;
    let total = 0;
    for (const line of String(text).split('\n')) {
      const m = line.match(CHECK_RE);
      if (m) {
        total++;
        if (m[2] && m[2].trim()) done++;
      }
    }
    return { done, total };
  }

  /** Texto de la nota a HTML: escapa, marca etiquetas y convierte "[ ] algo" en casillas */
  function renderText(text) {
    return String(text)
      .split('\n')
      .map((line, i) => {
        const m = line.match(CHECK_RE);
        if (!m) return `<span class="line">${withTags(escape(line)) || '&nbsp;'}</span>`;
        const on = !!(m[2] && m[2].trim());
        return `<span class="check${on ? ' on' : ''}" data-line="${i}" role="checkbox" aria-checked="${on}" tabindex="0"><span class="box"></span><span class="ctext">${withTags(escape(m[3]))}</span></span>`;
      })
      .join('');
  }

  function toggleLine(text, i) {
    const lines = String(text).split('\n');
    const m = lines[i] && lines[i].match(CHECK_RE);
    if (!m) return text;
    const on = !!(m[2] && m[2].trim());
    lines[i] = `${m[1]}[${on ? ' ' : 'x'}] ${m[3]}`;
    return lines.join('\n');
  }

  /** Convierte las líneas en casillas (si hay varias, la primera queda como título) */
  function toChecklist(text) {
    const lines = String(text).split('\n');
    if (lines.some((l) => CHECK_RE.test(l))) return text;
    const start = lines.length > 1 ? 1 : 0;
    return lines.map((l, i) => (i >= start && l.trim() ? '[ ] ' + l.replace(/^\s*[-*•]\s*/, '') : l)).join('\n');
  }

  // ---------- Tema y tamaño de letra ----------
  function applyLook(s) {
    if (!s) return;
    const theme = s.theme === 'auto' ? (s.systemDark ? 'dark' : 'light') : s.theme || 'dark';
    document.body.dataset.theme = theme;
    document.body.dataset.size = s.fontSize || 'm';
  }

  const REPEAT_KEYS = { daily: 'rDaily', weekdays: 'rWeekdays', weekly: 'rWeekly', monthly: 'rMonthly' };
  function repeatLabel(r) {
    return r && REPEAT_KEYS[r] ? t(REPEAT_KEYS[r]) : '';
  }

  return {
    COLORS,
    icon,
    when,
    sentence,
    escape,
    prettyShortcut,
    autosize,
    dayDiff,
    tags,
    renderText,
    checklist,
    toggleLine,
    toChecklist,
    applyLook,
    repeatLabel,
  };
})();
