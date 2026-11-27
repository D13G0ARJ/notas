// Modo demostración: se activa con la variable NOTAS_SHOT=<carpeta>.
// Carga notas de ejemplo, corre pruebas de funcionamiento y genera las capturas del README.
// No se usa en el día a día; los datos van a una carpeta aparte.
const fs = require('fs');
const path = require('path');
const { BrowserWindow } = require('electron');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[prueba]', ...a);

const SAMPLES = {
  es: {
    ideas: 'Video del setup\n[x] Grabar el escritorio\n[ ] Editar la intro\n[ ] Subir a YouTube #proyectos',
    bank: 'Llamar al banco por la tarjeta',
    report: 'Revisar el informe antes de la reunión #trabajo',
    laundry: 'Sacar la ropa de la lavadora',
    internet: 'Pagar internet',
    car: 'Llevar el carro al mecánico',
    birthday: 'Cumpleaños de Ana: comprar regalo',
    trash: 'Sacar la basura',
    hdmi: 'Comprar cable HDMI para el monitor #casa',
    phone: 'Probar la app de ejercicios',
    gpu: 'Actualizar drivers de la GPU',
    groceries: 'Súper\n[x] Café\n[ ] Pan\n[ ] Leche\n[ ] Huevos #casa',
    typed: 'todos los lunes a las 9 sacar la basura',
    created: 'pasado mañana a las 5 llamar a mamá',
    createdText: 'Llamar a mamá',
    startup: 'cuando prenda la PC llevar el cargador',
    startupText: 'Llevar el cargador',
    link: 'Ver el tutorial https://www.youtube.com/watch?v=abc123 antes de grabar',
  },
  en: {
    ideas: 'Setup video\n[x] Record the desk\n[ ] Edit the intro\n[ ] Upload to YouTube #projects',
    bank: 'Call the bank about the card',
    report: 'Review the report before the meeting #work',
    laundry: 'Take the laundry out',
    internet: 'Pay the internet bill',
    car: 'Take the car to the mechanic',
    birthday: "Ana's birthday: buy a gift",
    trash: 'Take out the trash',
    hdmi: 'Buy an HDMI cable for the monitor #home',
    phone: 'Try the workout app',
    gpu: 'Update GPU drivers',
    groceries: 'Groceries\n[x] Coffee\n[ ] Bread\n[ ] Milk\n[ ] Eggs #home',
    typed: 'every monday at 9 take out the trash',
    created: 'day after tomorrow at 5 call mom',
    createdText: 'Call mom',
    startup: 'when I turn on my computer bring the charger',
    startupText: 'Bring the charger',
    link: 'Watch the tutorial https://www.youtube.com/watch?v=abc123 before recording',
  },
};

const at = (days, hh, mm = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hh, mm, 0, 0);
  return d.getTime();
};

let ids = {};

function seed(x) {
  const lang = process.env.NOTAS_LANG === 'en' ? 'en' : 'es';
  const T = SAMPLES[lang];
  Object.assign(x.S().settings, { lang, theme: 'dark', fontSize: 'm', morning: false, lastSummary: null });
  x.S().notes = [];
  x.applyLang(false);
  const mk = (key, data, extra = {}) => {
    const n = x.createNote({ text: T[key], parseDates: false, ...data });
    Object.assign(n, extra);
    ids[key] = n.id;
    return n;
  };
  // El orden de creación importa: las más nuevas quedan arriba
  mk('gpu', { color: 'cielo' }, { done: true, doneAt: Date.now() });
  mk('groceries', { color: 'limon' });
  mk('phone', { color: 'menta', source: 'telegram' });
  mk('hdmi', { color: 'hueso' });
  mk('trash', { color: 'hueso', remindAt: at(3, 20) }, { repeat: 'weekly' });
  mk('birthday', { color: 'lila', remindAt: at(5, 10) });
  mk('car', { color: 'durazno', remindAt: at(1, 15) });
  mk('internet', { color: 'limon', remindAt: at(1, 9) }, { repeat: 'monthly', repeatDay: new Date(at(1, 9)).getDate() });
  mk('laundry', { color: 'menta', remindAt: Date.now() + 3 * 3600000 });
  mk('report', { color: 'cielo', remindAt: Date.now() + 25 * 60000 });
  mk('bank', { color: 'durazno', remindAt: Date.now() + 1000 }, { remindAt: Date.now() - 40 * 60000, notified: true, phoneSent: true });
  mk('ideas', { color: 'lila' }, { pinned: true });
  x.store.flush();
}

async function run(x) {
  const out = x.dir;
  const lang = x.i18n.lang();
  const T = SAMPLES[lang];
  const raw = path.join(out, 'raw');
  fs.mkdirSync(raw, { recursive: true });
  const sf = x.screen.getPrimaryDisplay().scaleFactor;
  const js = (w, code) => w.webContents.executeJavaScript(code);

  // Recorta una ventana a un elemento, con margen para la sombra
  async function crop(win, selector, name, pad = 28) {
    const r = await js(win, `(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const [ww, wh] = win.getContentSize();
    const x0 = Math.max(0, Math.floor(r.x - pad));
    const y0 = Math.max(0, Math.floor(r.y - pad));
    const rect = { x: x0, y: y0, width: Math.min(ww - x0, Math.ceil(r.w + pad * 2)), height: Math.min(wh - y0, Math.ceil(r.h + pad * 2)) };
    const img = await win.webContents.capturePage(rect);
    fs.writeFileSync(path.join(raw, name), img.toPNG());
    return { file: name, w: img.getSize().width / sf, h: img.getSize().height / sf };
  }

  await wait(2500);
  const panel = x.panel;

  // 1) Panel abierto
  x.openPanel();
  await js(panel, `document.getElementById('composer-input').blur()`);
  await wait(1400);
  const shots = {};
  shots.panel = await crop(panel, '#panel', 'panel.png');

  // 2) Menú de recordatorio con repetición
  await js(panel, `document.querySelector('.note[data-id="${ids.internet}"] [data-act="remind"]').click()`);
  await wait(600);
  shots.reminder = await crop(panel, '#panel', 'reminder.png');
  await js(panel, `document.getElementById('pop').hidden = true`);

  // 3) Resumen del día
  panel.webContents.send('summary:show', x.summaryItems().map((n) => n.id));
  await wait(1200);
  await js(panel, `document.getElementById('list').scrollTop = 0`);
  shots.summary = await crop(panel, '#panel', 'summary.png');
  await js(panel, `document.querySelector('[data-act="summary-ok"]').click()`);
  x.openPanel();
  await js(panel, `document.getElementById('composer-input').blur()`);
  await wait(800);

  // 4) Ajustes
  await js(panel, `document.getElementById('btn-settings').click()`);
  await wait(800);
  shots.settings = await crop(panel, '#panel', 'settings.png');
  await js(panel, `document.getElementById('btn-back').click()`);
  await wait(500);

  // 5) Tema claro
  x.S().settings.theme = 'light';
  x.sendSettings();
  await wait(700);
  shots.light = await crop(panel, '#panel', 'panel-light.png');
  x.S().settings.theme = 'dark';
  x.sendSettings();
  await wait(400);

  // 6) Nota rápida
  x.showCapture();
  await js(x.capture, `const t=document.getElementById('text'); t.value=${JSON.stringify(T.typed)}; t.dispatchEvent(new Event('input'));`);
  await wait(1300);
  shots.capture = await crop(x.capture, '#sheet', 'capture.png', 40);
  await js(x.capture, `document.getElementById('text').value=''`);
  x.capture.hide();

  // 7) Post-its en el escritorio
  x.openFloat(ids.groceries);
  await wait(1700);
  shots.note = await crop(x.floats.get(ids.groceries), '#sheet', 'note.png', 26);
  x.openFloat(ids.report);
  await wait(1700);
  shots.note2 = await crop(x.floats.get(ids.report), '#sheet', 'note2.png', 26);

  // ---------- Pruebas ----------
  const find = x.findNote;
  const before = x.notes().length;

  const internetAt = find(ids.internet).remindAt;
  const res = x.updateNote(ids.internet, { done: true });
  log('repetición salta a la próxima:', res.rescheduled && !res.done && res.remindAt > internetAt ? 'OK ' + new Date(res.remindAt).toLocaleDateString() : 'FALLA');

  await js(panel, `document.querySelector('.note[data-id="${ids.ideas}"] .check[data-line="2"]').click()`);
  await wait(700);
  log('casilla marcada:', /\[x\] (Editar|Edit)/.test(find(ids.ideas).text) ? 'OK' : 'FALLA ' + JSON.stringify(find(ids.ideas).text));

  await js(panel, `document.querySelector('.note[data-id="${ids.hdmi}"] [data-act="pin"]').click()`);
  await wait(500);
  log('fijar nota:', find(ids.hdmi).pinned ? 'OK' : 'FALLA');

  const tagName = lang === 'en' ? 'home' : 'casa';
  await js(panel, `document.querySelector('.tagbar [data-tag="${tagName}"]').click()`);
  await wait(500);
  const visible = await js(panel, `[...document.querySelectorAll('#list .note')].length`);
  log('filtro por etiqueta:', visible === 2 ? 'OK' : 'FALLA ' + visible);
  await js(panel, `document.querySelector('.tagbar [data-tag=""]').click()`);

  x.handleUrl(`notas-app://snooze?id=${ids.bank}&m=10`);
  const snoozed = find(ids.bank).remindAt - Date.now();
  log('botón +10 min de la notificación:', snoozed > 9 * 60000 && snoozed <= 10 * 60000 ? 'OK' : 'FALLA');
  x.handleUrl(`notas-app://done?id=${ids.laundry}`);
  log('botón Hecho de la notificación:', find(ids.laundry).done ? 'OK' : 'FALLA');

  const p = x.dates.parse(T.created, new Date(), lang);
  const nn = x.createNote({ text: T.created });
  log('crear con fecha:', nn.text === T.createdText && nn.remindAt === p.remindAt ? 'OK' : 'FALLA ' + nn.text);
  const rep = x.createNote({ text: T.typed });
  log('crear con repetición:', rep.repeat === 'weekly' ? 'OK' : 'FALLA');
  log('notas totales:', x.notes().length === before + 2 ? 'OK' : 'FALLA');

  // "Cuando prenda la PC"
  const st = x.createNote({ text: T.startup });
  log('nota al prender la PC:', st.onStartup && !st.remindAt && st.text === T.startupText ? 'OK' : 'FALLA ' + JSON.stringify(st));
  x.fireStartupNotes(st.startupSince - 1);
  log('no sale antes de apagar:', find(st.id).onStartup ? 'OK' : 'FALLA');
  x.fireStartupNotes(Date.now() + 1);
  const fired = find(st.id);
  log('sale al prender:', !fired.onStartup && fired.remindAt && fired.remindAt <= Date.now() ? 'OK' : 'FALLA');

  // Avisar cuando vuelvas
  x.checkReminders();
  log('aviso mostrado:', find(st.id).notified && find(st.id).firedAt ? 'OK' : 'FALLA');
  x.markAway(Date.now() - 5000);
  x.markBack();
  await wait(2500);
  const again = find(st.id);
  log('se repite al volver:', again.renotified && again.notified ? 'OK' : 'FALLA ' + JSON.stringify({ r: again.renotified, n: again.notified }));
  x.markAway(Date.now() - 5000);
  x.markBack();
  await wait(2000);
  log('solo se repite una vez:', !find(st.id).awayRefire ? 'OK' : 'FALLA');
  x.handleUrl(`notas-app://open?id=${ids.bank}`);
  log('abrir la notificación la marca como vista:', find(ids.bank).ack ? 'OK' : 'FALLA');

  // Botones en Telegram (sin red: se intercepta la API)
  const tg = x.telegram;
  const calls = [];
  const realCall = tg.call;
  const tgSet = x.S().settings.telegram;
  const prevChat = tgSet.chatId;
  tgSet.chatId = 777;
  tg.call = async (method, params) => {
    calls.push({ method, params });
    return {};
  };
  const hadToken = tg.h.getToken;
  tg.h.getToken = () => 'test';
  await tg.sendReminder(find(st.id));
  const kb = calls[0] && calls[0].params.reply_markup && calls[0].params.reply_markup.inline_keyboard[0];
  log('aviso al celular con botones:', kb && kb.length === 3 ? 'OK' : 'FALLA');
  const msg = { chat: { id: 777 }, message_id: 5, text: '⏰ ' + st.text };
  await tg.handleButton({ id: 'a', data: 'snooze10:' + st.id, message: msg });
  const sn = find(st.id).remindAt - Date.now();
  const edited = calls.find((c) => c.method === 'editMessageText');
  log('botón +10 min en Telegram:', sn > 9 * 60000 && sn <= 10 * 60000 && edited ? 'OK' : 'FALLA');
  await tg.handleButton({ id: 'b', data: 'done:' + st.id, message: msg });
  log('botón Hecho en Telegram:', find(st.id).done ? 'OK' : 'FALLA');
  calls.length = 0;
  await tg.handleButton({ id: 'c', data: 'done:' + st.id, message: { ...msg, chat: { id: 999 } } });
  log('Telegram ignora a otros:', !calls.some((c) => c.method === 'editMessageText') ? 'OK' : 'FALLA');
  tg.call = realCall;
  tg.h.getToken = hadToken;
  tgSet.chatId = prevChat;

  // Enlaces
  const ln = x.createNote({ text: T.link });
  await wait(700);
  const href = await js(panel, `(document.querySelector('.note[data-id="${ln.id}"] a.link') || {}).href || ''`);
  log('enlace en la nota:', href === 'https://www.youtube.com/watch?v=abc123' ? 'OK' : 'FALLA ' + href);

  // ---------- Composición para el README ----------
  await compose(out, raw, shots, lang, sf);
  x.quit();
}

// Dibuja en un <canvas> (sin el límite de tamaño de una ventana) y guarda el PNG.
// spec: { w, h, items: [{ file, x, y, w, h, rot }] } en píxeles lógicos; se dibuja a escala `scale`.
let composer = null;
async function draw(raw, file, spec, scale) {
  if (!composer) {
    composer = new BrowserWindow({ width: 400, height: 300, show: false, webPreferences: { offscreen: true } });
    await composer.loadURL('about:blank');
  }
  const items = spec.items.map((it) => ({ ...it, src: 'data:image/png;base64,' + fs.readFileSync(path.join(raw, it.file)).toString('base64') }));
  const dataUrl = await composer.webContents.executeJavaScript(`(async () => {
    const spec = ${JSON.stringify({ ...spec, items })};
    const k = ${scale};
    const c = document.createElement('canvas');
    c.width = Math.round(spec.w * k);
    c.height = Math.round(spec.h * k);
    const g = c.getContext('2d');
    g.scale(k, k);
    // Fondo: escritorio oscuro con luces suaves de los colores del papel
    const base = g.createLinearGradient(0, 0, spec.w, spec.h);
    base.addColorStop(0, '#2b3242'); base.addColorStop(0.55, '#1b1f28'); base.addColorStop(1, '#141821');
    g.fillStyle = base; g.fillRect(0, 0, spec.w, spec.h);
    const glow = (x, y, r, color) => {
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, spec.w, spec.h);
    };
    const m = Math.max(spec.w, spec.h);
    glow(spec.w * 0.12, spec.h * 0.15, m * 0.55, 'rgba(255,224,122,0.16)');
    glow(spec.w * 0.9, spec.h * 0.9, m * 0.5, 'rgba(191,221,255,0.17)');
    glow(spec.w * 0.65, spec.h * 0.05, m * 0.4, 'rgba(220,203,255,0.13)');
    for (const it of spec.items) {
      const im = new Image();
      im.src = it.src;
      await im.decode();
      g.save();
      g.translate(it.x + it.w / 2, it.y + it.h / 2);
      g.rotate(((it.rot || 0) * Math.PI) / 180);
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, -it.w / 2, -it.h / 2, it.w, it.h);
      g.restore();
    }
    return c.toDataURL('image/png');
  })()`);
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function compose(out, raw, s, lang, scale) {
  const put = (shot, x, y, rot = 0) => ({ file: shot.file, x, y, w: shot.w, h: shot.h, rot });

  // Portada: un escritorio con el panel, dos post-its pegados y la nota rápida
  const W = 1600;
  const H = Math.max(960, Math.round(s.panel.h + 60));
  await draw(raw, path.join(out, `hero-${lang}.png`), {
    w: W,
    h: H,
    items: [
      put(s.note, 110, 120, -2.5),
      put(s.note2, 150, H - s.note2.h - 110, 2),
      put(s.capture, 470, Math.round(H * 0.3 - s.capture.h / 2), 0),
      put(s.panel, W - s.panel.w + 10, Math.round((H - s.panel.h) / 2)),
    ],
  }, scale);

  // Cada función por separado, centrada sobre el mismo fondo
  const single = async (shot, name, w = 760) => {
    const h = Math.round(Math.max(shot.h + 60, 520));
    await draw(raw, path.join(out, `${name}-${lang}.png`), { w, h, items: [put(shot, Math.round((w - shot.w) / 2), Math.round((h - shot.h) / 2))] }, scale);
  };
  await single(s.panel, 'panel');
  await single(s.reminder, 'reminder');
  await single(s.summary, 'summary');
  await single(s.settings, 'settings');
  await single(s.light, 'light');
  await single(s.capture, 'capture', 760);
  await draw(raw, path.join(out, `desktop-notes-${lang}.png`), {
    w: 760,
    h: 470,
    items: [put(s.note, 70, 70, -2), put(s.note2, 400, 110, 1.5)],
  }, scale);
}

module.exports = { seed, run };
