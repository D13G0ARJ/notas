(() => {
  const { icon, when, sentence, escape, prettyShortcut, autosize, dayDiff, COLORS, tags, renderText, checklist, toggleLine, toChecklist, applyLook, repeatLabel } =
    window.UI;
  const t = window.I18N.t;
  window.I18N.apply();
  document.title = t('appTitle');
  const $ = (s, el = document) => el.querySelector(s);

  const body = document.body;
  const tab = $('#tab');
  const tabCount = $('#tab-count');
  const panelEl = $('#panel');
  const list = $('#list');
  const pop = $('#pop');
  const toastEl = $('#toast');
  const composer = $('#composer');
  const input = $('#composer-input');
  const preview = $('#composer-preview');
  const searchBox = $('#search');
  const searchInput = $('#search-input');

  const S = {
    notes: [],
    known: new Set(),
    loaded: false,
    open: false,
    locked: false,
    color: localStorage.getItem('color') || 'limon',
    query: '',
    showDone: false,
    skipDate: false,
    parsed: null,
    editing: null,
    pendingRender: false,
    animating: new Set(),
    settings: null,
    recording: false,
    tag: null,
    summary: null,
  };

  const nodes = new Map();

  // ---------- Íconos fijos ----------
  $('#btn-search').innerHTML = icon('search');
  $('#btn-lock').innerHTML = icon('lock');
  $('#dnd-badge').innerHTML = icon('moon');
  $('#btn-settings').innerHTML = icon('gear');
  $('#btn-back').innerHTML = icon('back');
  $('.search-ico').innerHTML = icon('search');
  $('.preview-x').innerHTML = icon('x');

  // ---------- Abrir / cerrar ----------
  let hoverTimer = null;
  let closeTimer = null;
  let capturing = false;

  function setCapture(on) {
    if (on === capturing) return;
    capturing = on;
    window.api.mouse(on);
  }

  function open({ focusComposer = false, focusId = null } = {}) {
    clearTimeout(closeTimer);
    if (!S.open) {
      S.open = true;
      body.classList.add('open');
      panelEl.setAttribute('aria-hidden', 'false');
      tab.setAttribute('aria-expanded', 'true');
    }
    setCapture(true);
    if (focusComposer) {
      window.api.focusPanel();
      setTimeout(() => input.focus({ preventScroll: true }), 60);
    }
    if (focusId) setTimeout(() => highlight(focusId), 350);
  }

  function close() {
    if (!S.open) return;
    if (S.editing) finishEdit(true);
    closePop();
    S.open = false;
    body.classList.remove('open');
    panelEl.setAttribute('aria-hidden', 'true');
    tab.setAttribute('aria-expanded', 'false');
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    setCapture(false);
  }

  function busy() {
    const a = document.activeElement;
    const typing = a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') && a.value.trim();
    return S.locked || !!typing || !!S.editing || !pop.hidden || S.recording;
  }

  function scheduleClose(ms = 550) {
    clearTimeout(closeTimer);
    if (!S.open || busy()) return;
    closeTimer = setTimeout(() => {
      if (!busy()) close();
    }, ms);
  }

  // El ratón atraviesa la ventana salvo cuando está sobre la pestaña, el panel o un menú
  let inside = false;
  document.addEventListener('mousemove', (e) => {
    const now = !!e.target.closest('#tab, #panel, #pop');
    if (now === inside) return;
    inside = now;
    if (now) {
      setCapture(true);
      clearTimeout(closeTimer);
    } else {
      if (!S.open || !busy()) setCapture(false);
      if (S.open) scheduleClose();
    }
  });
  document.documentElement.addEventListener('mouseleave', () => {
    inside = false;
    if (S.open) scheduleClose();
    else setCapture(false);
  });

  tab.addEventListener('mouseenter', () => {
    tab.classList.add('peek');
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => open(), 380);
  });
  tab.addEventListener('mouseleave', () => {
    clearTimeout(hoverTimer);
    tab.classList.remove('peek');
  });
  tab.addEventListener('click', () => {
    clearTimeout(hoverTimer);
    open({ focusComposer: true });
  });

  $('#btn-lock').addEventListener('click', () => {
    S.locked = !S.locked;
    $('#btn-lock').setAttribute('aria-pressed', String(S.locked));
    $('#btn-lock').title = S.locked ? t('stopKeepOpen') : t('keepOpen');
  });

  window.api.on('panel:open', async ({ focusId, settings, summary }) => {
    if (summary) {
      S.summary = await window.api.summaryItems();
      render();
    }
    open({ focusComposer: !focusId && !settings && !summary, focusId });
    if (settings) showSettings(true);
  });
  window.api.on('summary:show', (ids) => {
    S.summary = ids;
    showSettings(false);
    render();
    open();
  });
  window.api.on('panel:blur', () => {
    if (!S.locked && !S.recording) close();
  });
  window.api.on('tab:bump', bumpTab);
  window.api.on('note:arrived', (id) => {
    bumpTab();
    if (S.open) setTimeout(() => highlight(id), 300);
  });
  window.api.on('reminder:fired', (id) => {
    if (S.open) setTimeout(() => highlight(id), 300);
  });

  function bumpTab() {
    tab.classList.remove('bump');
    void tab.offsetWidth;
    tab.classList.add('bump');
  }

  // ---------- Teclado ----------
  document.addEventListener('keydown', (e) => {
    if (S.recording) return;
    if (e.key === 'Escape') {
      if (!pop.hidden) return closePop();
      if (S.editing) return finishEdit(false);
      if (!searchBox.hidden && S.query) {
        searchInput.value = '';
        S.query = '';
        return render();
      }
      if (body.classList.contains('settings')) return showSettings(false);
      return close();
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleSearch(true);
    }
  });

  // ---------- Buscador ----------
  function toggleSearch(force) {
    const show = force !== undefined ? force : searchBox.hidden;
    searchBox.hidden = !show;
    $('#btn-search').setAttribute('aria-pressed', String(show));
    if (show) searchInput.focus({ preventScroll: true });
    else {
      searchInput.value = '';
      S.query = '';
      render();
    }
  }
  $('#btn-search').addEventListener('click', () => toggleSearch());
  searchInput.addEventListener('input', () => {
    S.query = searchInput.value;
    render();
  });

  // ---------- Compositor ----------
  const swatchBox = $('#composer-colors');
  swatchBox.innerHTML = COLORS.map(
    ([c, name]) => `<button type="button" class="swatch c-${c}" data-color="${c}" title="${name}" aria-label="${name}"></button>`
  ).join('');
  function paintComposer() {
    composer.className = 'composer paper hand c-' + S.color;
    swatchBox.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === S.color)));
  }
  paintComposer();
  swatchBox.addEventListener('click', (e) => {
    const b = e.target.closest('.swatch');
    if (!b) return;
    S.color = b.dataset.color;
    localStorage.setItem('color', S.color);
    paintComposer();
    input.focus({ preventScroll: true });
  });

  let parseTimer = null;
  input.addEventListener('input', () => {
    autosize(input);
    clearTimeout(parseTimer);
    parseTimer = setTimeout(updatePreview, 160);
  });

  async function updatePreview() {
    const text = input.value;
    S.parsed = text.trim() && !S.skipDate ? await window.api.parse(text) : null;
    if (S.parsed) {
      preview.hidden = false;
      const rep = S.parsed.repeat ? ', ' + repeatLabel(S.parsed.repeat).toLowerCase() : '';
      $('.preview-text', preview).innerHTML = S.parsed.startup
        ? icon('power') + escape(t('startupPreview'))
        : icon(S.parsed.repeat ? 'repeat' : 'bell') + escape(sentence(S.parsed.remindAt) + rep);
    } else {
      preview.hidden = true;
    }
  }

  $('.preview-x').addEventListener('click', () => {
    S.skipDate = true;
    preview.hidden = true;
    input.focus({ preventScroll: true });
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  });
  composer.addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
  });

  async function submit() {
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    autosize(input);
    preview.hidden = true;
    const skip = S.skipDate;
    S.skipDate = false;
    S.parsed = null;
    const note = await window.api.create({ text, color: S.color, parseDates: !skip });
    if (note) setTimeout(() => scrollToNote(note.id), 50);
  }

  // ---------- Agrupar ----------
  function grouped() {
    const now = Date.now();
    const q = S.query.trim().toLowerCase();
    const match = (n) => (!q || n.text.toLowerCase().includes(q)) && (!S.tag || tags(n.text).includes(S.tag));
    const pinned = [];
    const late = [];
    const today = [];
    const tomorrow = [];
    const later = [];
    const undated = [];
    const done = [];
    for (const n of S.notes) {
      if (!match(n)) continue;
      if (n.done) done.push(n);
      else if (n.pinned) pinned.push(n);
      else if (!n.remindAt) undated.push(n);
      else if (n.remindAt <= now) late.push(n);
      else {
        const d = dayDiff(n.remindAt, now);
        (d === 0 ? today : d === 1 ? tomorrow : later).push(n);
      }
    }
    const asc = (a, b) => a.remindAt - b.remindAt;
    late.sort((a, b) => b.remindAt - a.remindAt);
    today.sort(asc);
    tomorrow.sort(asc);
    later.sort(asc);
    done.sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    const groups = [
      ['pinned', t('gPinned'), pinned],
      ['late', t('gLate'), late],
      ['today', t('gToday'), today],
      ['tomorrow', t('gTomorrow'), tomorrow],
      ['later', t('gLater'), later],
      ['undated', t('gUndated'), undated],
    ].filter((g) => g[2].length);
    // Lo vencido o de hoy que está fijado también cuenta para la pestaña
    const now2 = Date.now();
    const lateAll = late.concat(pinned.filter((n) => n.remindAt && n.remindAt <= now2));
    const todayAll = today.concat(pinned.filter((n) => n.remindAt && n.remindAt > now2 && dayDiff(n.remindAt, now2) === 0));
    return { groups, done, late: lateAll, today: todayAll };
  }

  // ---------- Post-it ----------
  function noteInner(n) {
    const late = n.remindAt && !n.done && n.remindAt <= Date.now();
    const cl = checklist(n.text);
    const progress = cl.total ? `<span class="progress${cl.done === cl.total ? ' full' : ''}">${cl.done}/${cl.total}</span>` : '';
    const meta = n.remindAt
      ? `<span class="when" title="${escape(repeatLabel(n.repeat))}">${icon(late ? 'bell' : n.repeat ? 'repeat' : 'clock')}${escape(when(n.remindAt))}</span>`
      : n.onStartup
      ? `<span class="when">${icon('power')}${escape(t('onStartup'))}</span>`
      : n.source === 'telegram'
      ? `<span class="from">${icon('phone')}${t('fromPhone')}</span>`
      : '';
    const floatTitle = n.float ? t('unstickDesktop') : t('stickDesktop');
    const pinTitle = n.pinned ? t('unpin') : t('pin');
    return `
      ${n.float ? `<span class="badge-out" title="${t('alsoDesktop')}"></span>` : ''}
      ${n.pinned ? `<span class="pin-dot" title="${t('gPinned')}"></span>` : ''}
      <div class="note-text" title="${t('clickToEdit')}">${renderText(n.text)}</div>
      ${
        late
          ? `<div class="snooze">
              <button data-act="done" class="primary">${t('done')}</button>
              <button data-snooze="10">+10 min</button>
              <button data-snooze="60">${t('plus60')}</button>
              <button data-snooze="tomorrow">${t('tomorrowBtn')}</button>
            </div>`
          : ''
      }
      <footer class="note-foot">
        <span class="meta">${meta}${progress}</span>
        <div class="tools">
          <button class="tbtn done" data-act="done" title="${t('markDone')}" aria-label="${t('markDone')}">${icon('check')}</button>
          <button class="tbtn" data-act="remind" title="${t('remindMe')}" aria-label="${t('remindMe')}">${icon('bell')}</button>
          <button class="tbtn${n.pinned ? ' on' : ''}" data-act="pin" title="${pinTitle}" aria-label="${pinTitle}" aria-pressed="${!!n.pinned}">${icon('pin')}</button>
          <button class="tbtn" data-act="float" title="${floatTitle}" aria-label="${floatTitle}">${icon('out')}</button>
          <button class="tbtn" data-act="more" title="${t('more')}" aria-label="${t('more')}">${icon('more')}</button>
        </div>
      </footer>`;
  }

  function noteEl(n) {
    let el = nodes.get(n.id);
    const fresh = !el;
    if (!el) {
      el = document.createElement('article');
      el.dataset.id = n.id;
      nodes.set(n.id, el);
    }
    if (!S.animating.has(n.id)) {
      el.className = `note paper hand c-${n.color}`;
      el.style.setProperty('--tilt', (n.tilt || 0) + 'deg');
      const html = noteInner(n);
      if (el._html !== html) {
        el.innerHTML = html;
        el._html = html;
      }
    }
    if (fresh && S.loaded && !S.known.has(n.id)) {
      el.classList.add('enter');
      el.addEventListener('animationend', () => el.classList.remove('enter'), { once: true });
    }
    return el;
  }

  // ---------- Pintar ----------
  function render() {
    if (S.editing) {
      S.pendingRender = true;
      return;
    }
    S.pendingRender = false;

    const first = new Map();
    if (S.open) {
      for (const [id, el] of nodes) if (el.isConnected) first.set(id, el.getBoundingClientRect());
    }

    const { groups, done, late, today } = grouped();
    const seen = new Set();
    const frag = [];

    if (S.summary) {
      const items = S.summary.map(byId).filter((n) => n && !n.done);
      const h = new Date().getHours();
      const card = document.createElement('section');
      card.className = 'summary';
      card.innerHTML = `
        <h3>${t('summaryTitle', h)}</h3>
        <p>${items.length ? t('summaryBody', items.length) : t('summaryNone')}</p>
        ${
          items.length
            ? `<ul>${items
                .slice(0, 6)
                .map(
                  (n) =>
                    `<li data-id="${n.id}" class="c-${n.color}"><span class="chip"></span><span class="txt">${escape(n.text.split('\n')[0])}</span><span class="at">${escape(when(n.remindAt))}</span></li>`
                )
                .join('')}</ul>`
            : ''
        }
        <button class="btn" data-act="summary-ok">${t('gotIt')}</button>`;
      frag.push(card);
    }

    const allTags = new Map();
    for (const n of S.notes) if (!n.done) for (const tg of tags(n.text)) allTags.set(tg, (allTags.get(tg) || 0) + 1);
    if (S.tag && !allTags.has(S.tag)) S.tag = null;
    if (allTags.size) {
      const bar = document.createElement('div');
      bar.className = 'tagbar';
      bar.innerHTML =
        `<button class="tchip${S.tag ? '' : ' on'}" data-tag="">${t('allTags')}</button>` +
        [...allTags.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([tg, c]) => `<button class="tchip${S.tag === tg ? ' on' : ''}" data-tag="${escape(tg)}">#${escape(tg)}<span>${c}</span></button>`)
          .join('');
      frag.push(bar);
    }
    const onlyUndated = groups.length === 1 && groups[0][0] === 'undated' && !S.tag;

    for (const [key, label, items] of groups) {
      const g = document.createElement('section');
      g.className = 'group ' + key;
      if (!onlyUndated) {
        g.innerHTML = `<h3 class="group-head">${label}<span class="count">${items.length}</span></h3>`;
      }
      const grid = document.createElement('div');
      grid.className = 'grid';
      for (const n of items) {
        seen.add(n.id);
        grid.appendChild(noteEl(n));
      }
      g.appendChild(grid);
      frag.push(g);
    }

    if (!groups.length) {
      const e = document.createElement('div');
      e.className = 'empty';
      if (S.query.trim() || S.tag) {
        e.innerHTML = `<p><strong>${escape(t('noMatch', S.query.trim() || '#' + S.tag))}</strong>${t('tryOther')}</p>`;
      } else {
        e.innerHTML = `
          <div class="empty-stack"><div class="paper c-lila"></div><div class="paper c-menta"></div><div class="paper c-limon"></div></div>
          <p><strong>${t('emptyTitle')}</strong>${t('emptyBody')}</p>
          <div class="keys">${prettyShortcut(S.settings ? S.settings.shortcut : 'CommandOrControl+Alt+N')}</div>`;
      }
      frag.push(e);
    }

    if (done.length) {
      const d = document.createElement('section');
      d.className = 'group done';
      d.innerHTML = `
        <button class="done-toggle" aria-expanded="${S.showDone}">${icon('chevron')}${t('gDone')}<span class="count">${done.length}</span></button>
        ${
          S.showDone
            ? `<div class="done-list">${done
                .slice(0, 60)
                .map(
                  (n) => `
              <div class="done-row c-${n.color}" data-id="${n.id}">
                <span class="chip"></span>
                <span class="txt">${escape(n.text.replace(/\n+/g, ' '))}</span>
                <button class="row-btn" data-act="undone" title="${t('backToPending')}" aria-label="${t('backToPending')}">${icon('undo')}</button>
                <button class="row-btn" data-act="delete-row" title="${t('delete')}" aria-label="${t('delete')}">${icon('trash')}</button>
              </div>`
                )
                .join('')}</div>
              <button class="clear-done" data-act="clear-done">${t('clearDone')}</button>`
            : ''
        }`;
      frag.push(d);
    }

    list.replaceChildren(...frag);

    for (const [id, el] of nodes) {
      if (!seen.has(id)) nodes.delete(id);
    }

    // Animación FLIP: las notas se deslizan a su nuevo lugar
    if (first.size) {
      for (const id of seen) {
        const el = nodes.get(id);
        const a = first.get(id);
        if (!el || !a || S.animating.has(id) || el.classList.contains('enter')) continue;
        const b = el.getBoundingClientRect();
        const dx = a.left - b.left;
        const dy = a.top - b.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
            duration: 480,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          });
        }
      }
    }

    // Pestaña
    const urgent = late.length + today.length;
    tabCount.textContent = urgent ? String(urgent) : '';
    tab.classList.toggle('has-count', urgent > 0);
    tab.classList.toggle('alert', late.length > 0);
    tab.title = late.length ? t('tabLate', late.length) : t('appTitle');

    S.known = new Set(S.notes.map((n) => n.id));
    S.loaded = true;
  }

  function scrollToNote(id) {
    const el = nodes.get(id);
    if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function highlight(id) {
    const el = nodes.get(id);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('highlight');
    void el.offsetWidth;
    el.classList.add('highlight');
  }

  // ---------- Acciones sobre notas ----------
  const byId = (id) => S.notes.find((n) => n.id === id);

  list.addEventListener('click', async (e) => {
    const toggle = e.target.closest('.done-toggle');
    if (toggle) {
      S.showDone = !S.showDone;
      return render();
    }
    const chip = e.target.closest('[data-tag]');
    if (chip) {
      S.tag = chip.dataset.tag && S.tag !== chip.dataset.tag ? chip.dataset.tag : null;
      return render();
    }
    if (e.target.closest('.note-text a.link')) return; // lo abre el navegador
    const tagInNote = e.target.closest('.note-text .tag');
    if (tagInNote) {
      S.tag = tagInNote.textContent.slice(1).toLowerCase();
      return render();
    }
    if (e.target.closest('[data-act="summary-ok"]')) {
      S.summary = null;
      render();
      return close();
    }
    const check = e.target.closest('.note-text .check');
    if (check) {
      const hid = check.closest('[data-id]').dataset.id;
      const n = byId(hid);
      if (n) {
        check.classList.toggle('on');
        await window.api.update(hid, { text: toggleLine(n.text, +check.dataset.line) });
      }
      return;
    }
    const actBtn = e.target.closest('[data-act]');
    const snoozeBtn = e.target.closest('[data-snooze]');
    const holder = e.target.closest('[data-id]');
    const id = holder && holder.dataset.id;

    if (actBtn) {
      const act = actBtn.dataset.act;
      if (act === 'clear-done') {
        await window.api.clearDone();
        return showToast(t('toastCleared'));
      }
      if (!id) return;
      if (act === 'done') return finish(id);
      if (act === 'delete') return removeWithAnimation(id);
      if (act === 'remind') return openReminderPop(id, actBtn);
      if (act === 'color') return openColorPop(id, actBtn);
      if (act === 'more') return openMorePop(id, actBtn);
      if (act === 'pin') {
        const n = byId(id);
        return window.api.update(id, { pinned: !(n && n.pinned) });
      }
      if (act === 'float') {
        const n = byId(id);
        if (n && n.float) return window.api.floatClose(id);
        return peelToDesktop(id);
      }
      if (act === 'undone') return window.api.update(id, { done: false });
      if (act === 'delete-row') {
        await window.api.remove(id);
        return showToast(t('toastDeleted'), true);
      }
    }
    if (snoozeBtn && id) {
      const v = snoozeBtn.dataset.snooze;
      let at;
      if (v === 'tomorrow') {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        d.setHours(9, 0, 0, 0);
        at = d.getTime();
      } else at = Date.now() + Number(v) * 60000;
      await window.api.update(id, { remindAt: at });
      return;
    }
    if (e.target.closest('.note-text') && id) startEdit(id);
  });

  function finish(id) {
    const el = nodes.get(id);
    if (!el || S.animating.has(id)) return window.api.update(id, { done: true });
    S.animating.add(id);
    el.classList.add('finishing');
    el.insertAdjacentHTML(
      'beforeend',
      '<svg class="ink-check" viewBox="0 0 100 100" aria-hidden="true"><path d="M18 54 L40 76 L84 24"/></svg>'
    );
    setTimeout(() => el.classList.add('fold'), 560);
    setTimeout(async () => {
      S.animating.delete(id);
      nodes.delete(id);
      const prev = byId(id);
      const prevAt = prev && prev.remindAt;
      const res = await window.api.update(id, { done: true });
      if (res && res.rescheduled) showToast(t('nextOne', when(res.remindAt)), true, async () => window.api.update(id, { remindAt: prevAt }));
      else showToast(t('toastDone'), true, async () => window.api.update(id, { done: false }));
    }, 900);
  }

  // La nota se despega del panel y sale volando hacia el escritorio
  function peelToDesktop(id) {
    const el = nodes.get(id);
    if (!el || S.animating.has(id)) return window.api.floatOpen(id);
    S.animating.add(id);
    el.classList.add('peel-out');
    setTimeout(() => window.api.floatOpen(id), 300);
    setTimeout(() => {
      S.animating.delete(id);
      el._html = null;
      render(); // repinta la nota con su cinta de "también en el escritorio"
      el.classList.remove('peel-out');
      el.classList.add('enter');
      el.addEventListener('animationend', () => el.classList.remove('enter'), { once: true });
    }, 620);
  }

  function removeWithAnimation(id) {
    const el = nodes.get(id);
    S.animating.add(id);
    if (el) el.classList.add('leave');
    setTimeout(async () => {
      S.animating.delete(id);
      nodes.delete(id);
      await window.api.remove(id);
      showToast(t('toastDeleted'), true);
    }, el ? 420 : 0);
  }

  // ---------- Editar ----------
  function startEdit(id) {
    if (S.editing === id) return;
    if (S.editing) finishEdit(true);
    const n = byId(id);
    const el = nodes.get(id);
    if (!n || !el) return;
    S.editing = id;
    const txt = $('.note-text', el);
    const ta = document.createElement('textarea');
    ta.className = 'note-edit';
    ta.value = n.text;
    ta.rows = 1;
    txt.replaceWith(ta);
    autosize(ta);
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(ta.value.length, ta.value.length);
    ta.addEventListener('input', () => autosize(ta));
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || !e.shiftKey)) {
        e.preventDefault();
        finishEdit(true);
      }
    });
    ta.addEventListener('blur', () => finishEdit(true), { once: true });
  }

  async function finishEdit(save) {
    const id = S.editing;
    if (!id) return;
    const el = nodes.get(id);
    const ta = el && $('.note-edit', el);
    const value = ta ? ta.value.trim() : '';
    S.editing = null;
    if (el) el._html = null; // forzar repintado
    if (save && ta) {
      const n = byId(id);
      if (!value) return removeWithAnimation(id);
      if (n && value !== n.text) {
        await window.api.update(id, { text: value });
        return;
      }
    }
    render();
  }

  // ---------- Menús emergentes ----------
  let popFor = null;

  function placePop(anchor) {
    pop.hidden = false;
    const a = anchor.getBoundingClientRect();
    const p = panelEl.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    let left = Math.min(Math.max(a.left + a.width / 2 - w / 2, p.left + 10), p.right - w - 10);
    let top = a.bottom + 8;
    let oy = '0%';
    // El menú no debe salirse del panel: si no cabe abajo, se abre hacia arriba
    if (top + h > p.bottom - 10) {
      top = a.top - h - 8;
      oy = '100%';
    }
    top = Math.max(p.top + 10, Math.min(top, p.bottom - h - 10));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.style.setProperty('--ox', a.left + a.width / 2 - left + 'px');
    pop.style.setProperty('--oy', oy);
    pop.style.animation = 'none';
    void pop.offsetWidth;
    pop.style.animation = '';
  }

  function closePop() {
    if (pop.hidden) return;
    pop.hidden = true;
    pop.innerHTML = '';
    popFor = null;
  }

  document.addEventListener('mousedown', (e) => {
    if (!pop.hidden && !e.target.closest('#pop') && !e.target.closest('[data-act="remind"],[data-act="more"]')) closePop();
  });
  list.addEventListener('scroll', closePop, { passive: true });

  function nextAt(h, m = 0, addDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + addDays);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  }

  function quickOptions() {
    const now = new Date();
    const hm = (ts) => new Date(ts).toLocaleTimeString(window.I18N.lang, { hour: 'numeric', minute: '2-digit' });
    const opts = [];
    const inHour = Date.now() + 3600000;
    opts.push([t('in1h'), hm(inHour), inHour]);
    if (now.getHours() < 17) opts.push([t('thisAfternoon'), hm(nextAt(18)), nextAt(18)]);
    else if (now.getHours() < 20) opts.push([t('tonight'), hm(nextAt(21)), nextAt(21)]);
    else {
      const later = Date.now() + 3 * 3600000;
      opts.push([t('in3h'), hm(later), later]);
    }
    opts.push([t('tomorrowBtn'), hm(nextAt(9, 0, 1)), nextAt(9, 0, 1)]);
    const daysToMon = ((8 - now.getDay()) % 7) || 7;
    opts.push([t('monday'), hm(nextAt(9, 0, daysToMon)), nextAt(9, 0, daysToMon)]);
    return opts;
  }

  function openReminderPop(id, anchor) {
    if (popFor === id + ':remind') return closePop();
    const n = byId(id);
    if (!n) return;
    popFor = id + ':remind';
    const opts = quickOptions();
    pop.innerHTML = `
      <h4>${t('remindMe')}</h4>
      <div class="quick">
        ${opts.map((o, i) => `<button data-i="${i}">${o[0]}<small>${o[1]}</small></button>`).join('')}
        <button class="wide" data-startup aria-pressed="${!!n.onStartup}">${icon('power')}<span>${t('onStartup')}<small>${t('onStartupHint')}</small></span></button>
      </div>
      <input type="text" id="pop-when" placeholder="${t('typeWhenPh')}" autocomplete="off" />
      <div class="parsed" id="pop-parsed">${n.remindAt ? escape(t('nowWhen', when(n.remindAt))) : n.onStartup ? escape(t('nowWhen', t('onStartup').toLowerCase())) : ''}</div>
      <h4 class="sub">${t('repeatTitle')}</h4>
      <div class="repeat-row">
        ${[['', 'rNone'], ['daily', 'rDaily'], ['weekdays', 'rWeekdays'], ['weekly', 'rWeekly'], ['monthly', 'rMonthly']]
          .map(([v, k]) => `<button data-repeat="${v}" aria-pressed="${(n.repeat || '') === v}">${t(k)}</button>`)
          .join('')}
      </div>
      ${n.remindAt || n.onStartup ? `<button class="remove" id="pop-remove">${t('removeReminder')}</button>` : ''}`;
    placePop(anchor);
    pop.querySelectorAll('[data-repeat]').forEach((b) =>
      b.addEventListener('click', async () => {
        pop.querySelectorAll('[data-repeat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        await window.api.update(id, { repeat: b.dataset.repeat || null });
        const fresh = byId(id);
        const parsed = $('#pop-parsed', pop);
        if (fresh && fresh.remindAt && parsed) parsed.textContent = t('nowWhen', when(fresh.remindAt));
      })
    );

    const apply = async (at, repeat) => {
      closePop();
      const patch = { remindAt: at };
      if (repeat) patch.repeat = repeat;
      await window.api.update(id, patch);
      setTimeout(() => highlight(id), 450);
    };
    pop.querySelectorAll('.quick button[data-i]').forEach((b) => b.addEventListener('click', () => apply(opts[+b.dataset.i][2])));
    const applyStartup = async () => {
      closePop();
      await window.api.update(id, { onStartup: true });
      setTimeout(() => highlight(id), 450);
    };
    $('[data-startup]', pop).addEventListener('click', applyStartup);
    const field = $('#pop-when', pop);
    const parsedEl = $('#pop-parsed', pop);
    let found = null;
    let typeTimer = null;
    field.addEventListener('input', () => {
      clearTimeout(typeTimer);
      typeTimer = setTimeout(async () => {
        found = field.value.trim() ? await window.api.parse(field.value) : null;
        parsedEl.className = 'parsed' + (found ? ' ok' : '');
        parsedEl.textContent = field.value.trim()
          ? found
            ? found.startup
              ? t('startupPreview')
              : sentence(found.remindAt)
            : t('badDate')
          : '';
      }, 140);
    });
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && found) found.startup ? applyStartup() : apply(found.remindAt, found.repeat);
    });
    const rm = $('#pop-remove', pop);
    if (rm)
      rm.addEventListener('click', async () => {
        if (n.onStartup) await window.api.update(id, { onStartup: false });
        apply(null);
      });
  }

  function openColorPop(id, anchor) {
    if (popFor === id + ':color') return closePop();
    const n = byId(id);
    if (!n) return;
    popFor = id + ':color';
    pop.innerHTML = `<div class="swatches">${COLORS.map(
      ([c, name]) =>
        `<button class="swatch c-${c}" data-color="${c}" title="${name}" aria-label="${name}" aria-pressed="${n.color === c}"></button>`
    ).join('')}</div>`;
    pop.style.width = 'auto';
    placePop(anchor);
    pop.querySelectorAll('.swatch').forEach((b) =>
      b.addEventListener('click', async () => {
        closePop();
        pop.style.width = '';
        await window.api.update(id, { color: b.dataset.color });
      })
    );
  }

  function updText(u) {
    if (!u || !u.enabled) return '';
    if (u.state === 'checking') return t('updChecking');
    if (u.state === 'downloading') return t('updDownloading', u.version);
    if (u.state === 'ready') return t('updReady', u.version);
    if (u.state === 'error') return t('updError');
    if (u.state === 'latest') return t('updLatest');
    return t('updAuto');
  }

  function openMorePop(id, anchor) {
    if (popFor === id + ':more') return closePop();
    const n = byId(id);
    if (!n) return;
    popFor = id + ':more';
    pop.innerHTML = `
      <div class="swatches">${COLORS.map(
        ([c, name]) =>
          `<button class="swatch c-${c}" data-color="${c}" title="${name}" aria-label="${name}" aria-pressed="${n.color === c}"></button>`
      ).join('')}</div>
      <div class="menu">
        ${checklist(n.text).total ? '' : `<button data-m="list">${icon('list')}${t('makeList')}</button>`}
        <button data-m="delete" class="danger">${icon('trash')}${t('delete')}</button>
      </div>`;
    placePop(anchor);
    pop.querySelectorAll('.swatch').forEach((b) =>
      b.addEventListener('click', async () => {
        pop.querySelectorAll('.swatch').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        await window.api.update(id, { color: b.dataset.color });
      })
    );
    pop.querySelectorAll('[data-m]').forEach((b) =>
      b.addEventListener('click', async () => {
        closePop();
        if (b.dataset.m === 'delete') return removeWithAnimation(id);
        if (b.dataset.m === 'list') await window.api.update(id, { text: toChecklist(n.text) });
      })
    );
  }

  // ---------- Aviso inferior ----------
  let toastTimer = null;
  function showToast(text, undo = false, onUndo = null) {
    toastEl.innerHTML = `<span>${escape(text)}</span>${undo ? `<button>${icon('undo')}${t('undo')}</button>` : ''}`;
    const b = $('button', toastEl);
    if (b)
      b.addEventListener('click', async () => {
        toastEl.classList.remove('show');
        if (onUndo) await onUndo();
        else await window.api.undo();
      });
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 5000);
  }

  // ---------- Ajustes ----------
  function showSettings(on) {
    body.classList.toggle('settings', on);
    $('#view-settings').setAttribute('aria-hidden', String(!on));
    if (on) renderSettings();
  }
  $('#btn-settings').addEventListener('click', () => showSettings(!body.classList.contains('settings')));
  $('#btn-back').addEventListener('click', () => showSettings(false));

  function renderSettings() {
    const s = S.settings;
    if (!s) return;
    const box = $('#settings-body');
    const active = document.activeElement;
    if (active && box.contains(active) && active.tagName === 'INPUT') return;

    const tg = s.telegram;
    const st = tg.status || {};
    let phone;
    if (!tg.hasToken) {
      phone = `
        <ol class="steps">
          <li class="now">${t('step1')}</li>
          <li>${t('step2')}
            <div class="token-row">
              <input id="tg-token" type="password" placeholder="123456789:ABC…" spellcheck="false" />
              <button class="btn" id="tg-connect">${t('connect')}</button>
            </div>
          </li>
          <li>${t('step3')}</li>
        </ol>`;
    } else if (!tg.linked) {
      phone = `
        <ol class="steps">
          <li class="ok">${t('stepBotOk')}</li>
          <li class="ok">${t('stepTokenOk')}</li>
          <li class="now">${t('stepSend', tg.bot ? `<b>@${escape(tg.bot)}</b>` : t('yourBot'))}<br /><span class="code">/start ${escape(tg.pairCode)}</span></li>
        </ol>
        <div class="status ${st.state === 'error' ? 'error' : 'waiting'}"><span class="dot"></span>${
          st.state === 'error' ? escape(st.error || t('error')) : st.state === 'connecting' ? t('connecting') : t('waiting')
        }</div>
        <div class="linked-actions"><button class="btn ghost" id="tg-unlink">${t('changeToken')}</button></div>`;
    } else {
      phone = `
        <div class="status ${st.state === 'error' ? 'error' : 'linked'}"><span class="dot"></span>${
          st.state === 'error' ? escape(st.error || t('error')) : `${t('connectedWith')} <b>&nbsp;@${escape(tg.bot || t('yourBot'))}</b>`
        }</div>
        <p class="desc" style="margin-top:12px">${t('tryIt')}</p>
        <div class="linked-actions"><button class="btn ghost" id="tg-unlink">${t('disconnect')}</button></div>`;
    }

    box.innerHTML = `
      <div class="set-group">
        <h3>${t('quickTitle')}</h3>
        <p class="desc">${t('quickDesc')}</p>
        <div class="row">
          <span class="row-label">${t('shortcut')}</span>
          <button class="shortcut-btn" id="set-shortcut" title="${t('changeShortcut')}">${prettyShortcut(s.shortcut)}</button>
        </div>
        ${s.shortcutError ? `<p class="error">${escape(s.shortcutError)}</p>` : ''}
      </div>

      <div class="set-group">
        <h3>${t('tabStartTitle')}</h3>
        <div class="row">
          <span class="row-label">${t('autostart')}</span>
          <button class="switch" role="switch" id="set-autostart" aria-checked="${s.autostart}" aria-label="${t('autostart')}"></button>
        </div>
        <div class="row">
          <span class="row-label">${t('showTab')}<small>${t('showTabHint')}</small></span>
          <button class="switch" role="switch" id="set-tab" aria-checked="${s.showTab}" aria-label="${t('showTab')}"></button>
        </div>
        <div class="row">
          <span class="row-label">${t('morningTitle')}<small>${t('morningDesc')}</small></span>
          <button class="switch" role="switch" data-flag="morning" aria-checked="${s.morning}" aria-label="${t('morningTitle')}"></button>
        </div>
      </div>

      <div class="set-group">
        <h3>${t('fullscreenTitle')}</h3>
        <div class="row">
          <span class="row-label">${t('quietFs')}<small>${t('quietFsHint')}</small></span>
          <button class="switch" role="switch" data-flag="quietFullscreen" aria-checked="${s.quietFullscreen}" aria-label="${t('quietFs')}"></button>
        </div>
        <div class="row">
          <span class="row-label">${t('hideTabFs')}</span>
          <button class="switch" role="switch" data-flag="hideTabFullscreen" aria-checked="${s.hideTabFullscreen}" aria-label="${t('hideTabFs')}"></button>
        </div>
      </div>

      <div class="set-group">
        <h3>${t('appearance')}</h3>
        <p class="label">${t('theme')}</p>
        <div class="seg" role="radiogroup" aria-label="${t('theme')}">
          ${[['dark', t('themeDark')], ['light', t('themeLight')], ['auto', t('themeAuto')]]
            .map(([v, name]) => `<button role="radio" data-set="theme" data-v="${v}" aria-checked="${(s.theme || 'dark') === v}">${name}</button>`)
            .join('')}
        </div>
        <p class="label">${t('textSize')}</p>
        <div class="seg" role="radiogroup" aria-label="${t('textSize')}">
          ${[['s', t('sizeS')], ['m', t('sizeM')], ['l', t('sizeL')]]
            .map(([v, name]) => `<button role="radio" data-set="fontSize" data-v="${v}" aria-checked="${(s.fontSize || 'm') === v}">${name}</button>`)
            .join('')}
        </div>
      </div>

      <div class="set-group">
        <h3>${t('language')}</h3>
        <div class="seg" role="radiogroup" aria-label="${t('language')}">
          ${[['auto', t('langAuto')], ['es', 'Español'], ['en', 'English']]
            .map(([v, name]) => `<button role="radio" data-lang="${v}" aria-checked="${(s.lang || 'auto') === v}">${name}</button>`)
            .join('')}
        </div>
      </div>

      <div class="set-group">
        <h3>${t('phoneTitle')}</h3>
        <p class="desc">${t('phoneDesc')}</p>
        ${phone}
      </div>

      <div class="set-group upd">
        <div class="row">
          <span class="row-label">${t('version', s.version)}<small id="upd-status">${updText(s.update)}</small></span>
          ${
            s.update && s.update.state === 'ready'
              ? `<button class="btn" id="upd-go">${t('updRestart')}</button>`
              : s.update && s.update.enabled
              ? `<button class="btn ghost" id="upd-check" ${s.update.state === 'checking' || s.update.state === 'downloading' ? 'disabled' : ''}>${t('updCheck')}</button>`
              : ''
          }
        </div>
      </div>

      <div class="foot-links">
        <span>${t('localOnly')}</span>
        <button id="set-quit">${t('quit')}</button>
      </div>`;

    $('#set-autostart', box).addEventListener('click', async () => {
      S.settings = await window.api.setSettings({ autostart: !s.autostart });
      renderSettings();
    });
    $('#set-tab', box).addEventListener('click', async () => {
      S.settings = await window.api.setSettings({ showTab: !s.showTab });
      renderSettings();
    });
    $('#set-shortcut', box).addEventListener('click', recordShortcut);
    box.querySelectorAll('[data-flag]').forEach((b) =>
      b.addEventListener('click', async () => {
        const key = b.dataset.flag;
        b.setAttribute('aria-checked', String(!s[key]));
        S.settings = await window.api.setSettings({ [key]: !s[key] });
        renderSettings();
      })
    );
    box.querySelectorAll('[data-set]').forEach((b) =>
      b.addEventListener('click', async () => {
        box.querySelectorAll(`[data-set="${b.dataset.set}"]`).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
        S.settings = await window.api.setSettings({ [b.dataset.set]: b.dataset.v });
        applyLook(S.settings);
      })
    );
    box.querySelectorAll('[data-lang]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.getAttribute('aria-checked') === 'true') return;
        box.querySelectorAll('[data-lang]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
        window.api.setSettings({ lang: b.dataset.lang });
      })
    );
    $('#set-quit', box).addEventListener('click', () => window.api.quit());
    const updGo = $('#upd-go', box);
    if (updGo) updGo.addEventListener('click', () => window.api.updateInstall());
    const updCheck = $('#upd-check', box);
    if (updCheck)
      updCheck.addEventListener('click', () => {
        updCheck.disabled = true;
        $('#upd-status', box).textContent = t('updChecking');
        window.api.updateCheck();
      });
    const connect = $('#tg-connect', box);
    if (connect) {
      const field = $('#tg-token', box);
      const go = async () => {
        const v = field.value.trim();
        if (!/^\d+:[\w-]{20,}$/.test(v)) {
          field.style.borderColor = 'var(--alert)';
          field.focus({ preventScroll: true });
          return;
        }
        connect.disabled = true;
        connect.textContent = t('connecting');
        field.blur();
        S.settings = await window.api.setTelegramToken(v);
        renderSettings();
      };
      connect.addEventListener('click', go);
      field.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    }
    const unlink = $('#tg-unlink', box);
    if (unlink)
      unlink.addEventListener('click', async () => {
        S.settings = await window.api.unlinkTelegram();
        renderSettings();
      });
  }

  function recordShortcut() {
    const btn = $('#set-shortcut');
    S.recording = true;
    btn.classList.add('recording');
    btn.textContent = t('pressKeys');
    const onKey = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') return done(null);
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      if (!e.ctrlKey && !e.altKey) {
        btn.textContent = t('needModifier');
        return;
      }
      let key = null;
      if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
      else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
      else if (/^F\d{1,2}$/.test(e.code)) key = e.code;
      else if (e.code === 'Space') key = 'Space';
      if (!key) return;
      const parts = [];
      if (e.ctrlKey) parts.push('CommandOrControl');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');
      parts.push(key);
      done(parts.join('+'));
    };
    const done = async (acc) => {
      window.removeEventListener('keydown', onKey, true);
      S.recording = false;
      if (acc) S.settings = await window.api.setSettings({ shortcut: acc });
      renderSettings();
      render();
    };
    window.addEventListener('keydown', onKey, true);
  }

  function paintLook() {
    applyLook(S.settings);
    const dnd = S.settings && S.settings.dndUntil > Date.now();
    const badge = $('#dnd-badge');
    badge.hidden = !dnd;
    badge.title = t('dndOn');
  }

  window.api.on('settings:changed', (s) => {
    S.settings = s;
    paintLook();
    if (body.classList.contains('settings')) renderSettings();
  });

  // ---------- Datos ----------
  window.api.on('notes:changed', (notes) => {
    S.notes = notes;
    render();
  });

  (async () => {
    S.settings = await window.api.settings();
    paintLook();
    S.notes = await window.api.list();
    render();
  })();

  // Refrescar etiquetas ("En 5 min") y mover notas de grupo con el tiempo
  setInterval(() => {
    if (!S.editing && pop.hidden) render();
  }, 30000);
})();

// Seguro: los contenedores con overflow oculto nunca deben quedar desplazados
(() => {
  const keep = [document.scrollingElement, document.body, document.getElementById('panel'), document.querySelector('.views')];
  for (const el of keep) {
    if (!el) continue;
    (el === document.scrollingElement ? window : el).addEventListener(
      'scroll',
      () => {
        if (el.scrollLeft || el.scrollTop) {
          el.scrollLeft = 0;
          el.scrollTop = 0;
        }
      },
      { passive: true }
    );
  }
})();
