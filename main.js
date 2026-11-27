const {
  app,
  BrowserWindow,
  ipcMain,
  globalShortcut,
  screen,
  Tray,
  Menu,
  Notification,
  nativeImage,
  safeStorage,
  shell,
  nativeTheme,
  powerMonitor,
} = require('electron');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const store = require('./src/store');
const dates = require('./src/dates');
const i18n = require('./src/i18n');
const { t } = i18n;
const { TelegramBridge } = require('./src/telegram');
const { FocusWatcher } = require('./src/focus');

const PANEL_WIDTH = 420;
const ICON = path.join(__dirname, 'assets', 'icon.png');
const COLORS = ['limon', 'durazno', 'menta', 'cielo', 'lila', 'hueso'];
const PROTOCOL = 'notas-app';
const REPEATS = ['daily', 'weekdays', 'weekly', 'monthly'];

let panel = null;
let capture = null;
let tray = null;
const floats = new Map();
let lastDeleted = null;
let pairCode = String(crypto.randomInt(1000, 9999));
let shortcutError = null;
let quitting = false;
let dndUntil = 0; // "No molestar" manual
let fullscreenBusy = false; // un juego o presentación en pantalla completa
let awaySince = 0; // desde cuándo no estás frente a la PC (0 = estás)
let suspendedAt = 0; // cuándo se durmió la PC
let update = { state: 'idle', version: null }; // actualizaciones automáticas

// Modo de prueba: datos de ejemplo en carpeta aparte y capturas de pantalla
const SHOT_DIR = process.env.NOTAS_SHOT || null;
if (SHOT_DIR) app.setPath('userData', path.join(SHOT_DIR, 'data'));

// ---------- Una sola instancia (el modo de prueba corre aparte) ----------
if (!SHOT_DIR) {
  if (!app.requestSingleInstanceLock()) app.quit();
  else
    app.on('second-instance', (_e, argv) => {
      const url = argv.find((a) => a.startsWith(PROTOCOL + '://'));
      if (url) handleUrl(url);
      else openPanel();
    });
}

app.setAppUserModelId(app.isPackaged ? 'io.github.d13g0arj.notas' : process.execPath);

// Botones de las notificaciones de Windows: abren notas-app://accion?id=...
function registerProtocol() {
  if (SHOT_DIR) return;
  if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL);
  else app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(app.getAppPath())]);
}

function handleUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return;
  }
  const action = u.hostname || u.pathname.replace(/\//g, '');
  const id = u.searchParams.get('id');
  if (!id || !findNote(id)) return openPanel();
  if (action === 'done' || action === 'snooze') noteAction(action, id, Number(u.searchParams.get('m')) || 10);
  else {
    ack(id);
    openPanel(id);
  }
}

/** Hecho / posponer, desde la notificación de Windows o desde Telegram */
function noteAction(action, id, minutes = 10) {
  const n = findNote(id);
  if (!n) return { gone: true };
  if (action === 'done') {
    if (n.done) return { already: true, note: n };
    closeToast(id);
    return { note: updateNote(id, { done: true }) };
  }
  if (action === 'snooze') {
    closeToast(id);
    return { note: updateNote(id, { remindAt: Date.now() + minutes * 60000, done: false }) };
  }
  return { note: n };
}

/** Ya viste el aviso: no hace falta repetirlo cuando vuelvas */
function ack(id) {
  const n = findNote(id);
  if (n && !n.ack) {
    n.ack = true;
    store.save();
  }
}

// ---------- Notas ----------
const S = () => store.get();
const notes = () => S().notes;
const findNote = (id) => notes().find((n) => n.id === id);

function broadcast() {
  const payload = notes();
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.send('notes:changed', payload);
  }
  updateTray();
}

function commit() {
  store.save();
  broadcast();
}

function createNote({ text, color, remindAt, parseDates = true, source = 'pc' }) {
  let t = String(text || '').trim();
  if (!t) return null;
  let when = remindAt || null;
  let repeat = null;
  let repeatDay = null;
  let onStartup = false;
  if (parseDates && !when) {
    const p = dates.parse(t, new Date(), i18n.lang());
    if (p) {
      onStartup = !!p.startup;
      when = p.remindAt;
      t = p.text;
      repeat = p.repeat || null;
      repeatDay = p.repeatDay || null;
    }
  }
  const now = Date.now();
  const note = {
    id: crypto.randomUUID(),
    text: t,
    color: COLORS.includes(color) ? color : 'limon',
    tilt: +(Math.random() * 3 - 1.5).toFixed(2),
    createdAt: now,
    updatedAt: now,
    remindAt: when,
    repeat,
    repeatDay,
    onStartup,
    startupSince: onStartup ? now : null,
    notified: false,
    phoneSent: false,
    pinned: false,
    done: false,
    doneAt: null,
    float: null,
    source,
  };
  notes().unshift(note);
  commit();
  return note;
}

function updateNote(id, patch) {
  const n = findNote(id);
  if (!n) return null;
  const allowed = ['text', 'color', 'remindAt', 'done', 'float', 'pinned'];
  for (const k of allowed) if (k in patch) n[k] = patch[k];
  if ('repeat' in patch) {
    n.repeat = REPEATS.includes(patch.repeat) ? patch.repeat : null;
    n.repeatDay = n.repeat === 'monthly' && n.remindAt ? new Date(n.remindAt).getDate() : null;
    if (n.repeat && !n.remindAt) {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
      n.remindAt = d.getTime();
    }
  }
  if ('remindAt' in patch) {
    n.notified = false;
    n.phoneSent = false;
    n.ack = false;
    n.renotified = false;
    if (!patch.remindAt) n.repeat = null;
    else n.onStartup = false;
  }
  if ('onStartup' in patch) {
    n.onStartup = !!patch.onStartup;
    n.startupSince = n.onStartup ? Date.now() : null;
    if (n.onStartup) {
      n.remindAt = null;
      n.repeat = null;
    }
  }
  let rescheduled = false;
  if (patch.done && n.repeat && n.remindAt) {
    // Un aviso que se repite no se archiva: salta a la próxima vez
    n.done = false;
    n.remindAt = dates.next(n.remindAt, n.repeat, Date.now(), n.repeatDay);
    n.notified = false;
    n.phoneSent = false;
    rescheduled = true;
  }
  if ('done' in patch) n.doneAt = n.done ? Date.now() : null;
  n.updatedAt = Date.now();
  if (n.done && floats.has(id)) requestPeel(id);
  commit();
  return { ...n, rescheduled };
}

function removeNote(id) {
  const i = notes().findIndex((n) => n.id === id);
  if (i < 0) return;
  lastDeleted = { note: notes()[i], index: i };
  notes().splice(i, 1);
  if (floats.has(id)) requestPeel(id);
  commit();
}

// ---------- Recordatorios ----------
function quiet() {
  return Date.now() < dndUntil || (S().settings.quietFullscreen && fullscreenBusy);
}

function checkReminders() {
  const now = Date.now();
  let changed = false;
  for (const n of notes()) {
    if (!n.remindAt || n.done || n.remindAt > now) continue;
    if (!n.phoneSent) {
      n.phoneSent = true;
      changed = true;
      telegram.sendReminder(n);
    }
    if (!n.notified && !quiet()) {
      n.notified = true;
      changed = true;
      fireReminder(n);
    }
  }
  if (changed) commit();
}

const xml = (s) =>
  String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

const activeToasts = new Set(); // evita que el recolector de basura se lleve las notificaciones

function showToast(opts, onClick) {
  if (!Notification.isSupported()) return;
  const notif = new Notification(opts);
  activeToasts.add(notif);
  const drop = () => activeToasts.delete(notif);
  notif.on('click', () => {
    drop();
    onClick && onClick();
  });
  notif.on('close', drop);
  notif.on('failed', () => {
    drop();
    // Si Windows rechaza la notificación con botones, se muestra una sencilla
    if (opts.toastXml) showToast({ title: opts.title, body: opts.body, icon: ICON }, onClick);
  });
  notif.show();
  return notif;
}

const noteToasts = new Map(); // id de nota → notificación en pantalla
function closeToast(id) {
  const old = noteToasts.get(id);
  noteToasts.delete(id);
  if (old) {
    try {
      old.close();
    } catch {
      /* ya no estaba */
    }
  }
}

function fireReminder(n) {
  const url = (action, extra = '') => xml(`${PROTOCOL}://${action}?id=${n.id}${extra}`);
  const toastXml = `<toast scenario="reminder" activationType="protocol" launch="${url('open')}">
  <visual><binding template="ToastGeneric">
    <text>${xml(t('notifTitle'))}</text>
    <text>${xml(n.text)}</text>
    <image placement="appLogoOverride" src="${xml('file:///' + ICON.replace(/\\/g, '/'))}"/>
  </binding></visual>
  <actions>
    <action content="${xml(t('notifDone'))}" activationType="protocol" arguments="${url('done')}"/>
    <action content="+10 min" activationType="protocol" arguments="${url('snooze', '&m=10')}"/>
    <action content="${xml(t('notifHour'))}" activationType="protocol" arguments="${url('snooze', '&m=60')}"/>
  </actions>
  <audio src="ms-winsoundevent:Notification.Reminder"/>
</toast>`;
  closeToast(n.id);
  const title = n.awayRefire ? t('notifWhileAway') : t('notifTitle');
  n.firedAt = Date.now();
  n.ack = false;
  n.awayRefire = false;
  const notif = showToast({ title, body: n.text, icon: ICON, toastXml: toastXml.replace(xml(t('notifTitle')), xml(title)) }, () => {
    ack(n.id);
    openPanel(n.id);
  });
  if (notif) noteToasts.set(n.id, notif);
  if (panel && !panel.isDestroyed()) panel.webContents.send('reminder:fired', n.id);
}

// ---------- Avisar cuando vuelvas ----------
// Si un aviso salió mientras no estabas (PC bloqueada, dormida o sin tocar), se repite al volver.
const AWAY_AFTER = 120; // segundos sin mouse ni teclado

function markAway(since = Date.now()) {
  if (!awaySince) awaySince = since;
}

function markBack() {
  if (!awaySince) return;
  const since = awaySince - 60000; // incluye lo que salió justo antes de que te fueras
  awaySince = 0;
  let changed = false;
  for (const n of notes()) {
    if (n.done || !n.notified || n.ack || n.renotified || !n.firedAt || n.firedAt < since) continue;
    if (!n.remindAt || n.remindAt > Date.now()) continue;
    n.renotified = true;
    n.awayRefire = true;
    n.notified = false; // checkReminders lo vuelve a mostrar (respeta "No molestar" y los juegos)
    changed = true;
  }
  if (changed) {
    store.save();
    setTimeout(checkReminders, 1500);
  }
}

function watchPresence() {
  setInterval(() => {
    const idle = powerMonitor.getSystemIdleTime();
    if (idle >= AWAY_AFTER) markAway(Date.now() - idle * 1000);
    else if (awaySince && idle < 5 && powerMonitor.getSystemIdleState(AWAY_AFTER) === 'active') markBack();
  }, 5000);
  powerMonitor.on('lock-screen', () => markAway());
  powerMonitor.on('unlock-screen', () => setTimeout(markBack, 2000));
  powerMonitor.on('suspend', () => {
    suspendedAt = Date.now();
    markAway();
  });
  powerMonitor.on('resume', () => {
    // Dormida al menos 20 minutos cuenta como "prender la PC"
    if (suspendedAt && Date.now() - suspendedAt >= 20 * 60000) fireStartupNotes(suspendedAt);
    suspendedAt = 0;
  });
}

// ---------- "Cuando prenda la PC" ----------
function fireStartupNotes(before) {
  let changed = false;
  for (const n of notes()) {
    if (!n.onStartup || n.done || !(n.startupSince < before)) continue;
    n.onStartup = false;
    n.startupSince = null;
    n.remindAt = Date.now();
    n.notified = false;
    n.phoneSent = false;
    n.ack = false;
    n.renotified = false;
    changed = true;
  }
  if (changed) {
    commit();
    setTimeout(checkReminders, 4000);
  }
}

// ---------- Actualizaciones automáticas ----------
let autoUpdater = null;
function setupUpdates() {
  if (!app.isPackaged || SHOT_DIR) return;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  const set = (patch) => {
    update = { ...update, ...patch };
    sendSettings();
  };
  autoUpdater.on('checking-for-update', () => update.state !== 'ready' && set({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => set({ state: 'latest' }));
  autoUpdater.on('update-available', (info) => set({ state: 'downloading', version: info.version }));
  autoUpdater.on('error', () => update.state !== 'ready' && set({ state: 'error' }));
  autoUpdater.on('update-downloaded', (info) => {
    set({ state: 'ready', version: info.version });
    showToast({ title: t('updateReady', info.version), body: t('updateReadyBody'), icon: ICON }, installUpdate);
  });
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 20000);
  setInterval(check, 6 * 3600 * 1000);
}

function installUpdate() {
  if (!autoUpdater || update.state !== 'ready') return;
  quitting = true;
  store.flush();
  autoUpdater.quitAndInstall(true, true);
}

// ---------- Resumen de la mañana ----------
function dayKey(d = new Date()) {
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

function summaryItems() {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return notes()
    .filter((n) => !n.done && n.remindAt && n.remindAt <= end.getTime())
    .sort((a, b) => a.remindAt - b.remindAt);
}

function maybeMorningSummary(force = false) {
  const s = S().settings;
  if (!force && (!s.morning || s.lastSummary === dayKey())) return;
  if (!force && new Date().getHours() < 5) return;
  if (!force && powerMonitor.getSystemIdleTime() > 120) return; // espera a que estés frente a la PC
  s.lastSummary = dayKey();
  store.save();
  const items = summaryItems();
  if (!items.length && !force) return;
  if (!quiet()) {
    showToast(
      {
        title: t('summaryTitle', new Date().getHours()),
        body: items.length ? t('summaryBody', items.length) + '\n' + items.slice(0, 3).map((n) => '• ' + n.text).join('\n') : t('summaryNone'),
        icon: ICON,
      },
      () => openPanel(null, { summary: true })
    );
  }
  if (panel && !panel.isDestroyed()) panel.webContents.send('summary:show', items.map((n) => n.id));
}

// ---------- Pantalla completa (juegos) ----------
const focusWatch = new FocusWatcher((busy) => {
  fullscreenBusy = busy;
  const s = S().settings;
  if (!panel || panel.isDestroyed()) return;
  if (busy && s.hideTabFullscreen) panel.hide();
  else if (s.showTab && !panel.isVisible()) panel.showInactive();
  if (!busy) checkReminders(); // lo que se aguantó durante el juego sale ahora
});

function setDnd(minutes) {
  if (minutes === 'tomorrow') {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    dndUntil = d.getTime();
  } else dndUntil = minutes ? Date.now() + minutes * 60000 : 0;
  updateTray();
  sendSettings();
  if (!dndUntil) checkReminders();
}

// ---------- Telegram ----------
function getToken() {
  const t = S().settings.telegram;
  if (t.tokenEnc && safeStorage.isEncryptionAvailable()) {
    try {
      return safeStorage.decryptString(Buffer.from(t.tokenEnc, 'base64'));
    } catch {
      return null;
    }
  }
  return t.tokenPlain || null;
}

function setToken(token) {
  const t = S().settings.telegram;
  t.tokenEnc = null;
  t.tokenPlain = null;
  t.chatId = null;
  t.offset = 0;
  t.botName = null;
  if (token) {
    if (safeStorage.isEncryptionAvailable()) t.tokenEnc = safeStorage.encryptString(token).toString('base64');
    else t.tokenPlain = token;
  }
  pairCode = String(crypto.randomInt(1000, 9999));
  store.save();
}

const telegram = new TelegramBridge({
  getToken,
  getChatId: () => S().settings.telegram.chatId,
  setChatId: (id) => {
    S().settings.telegram.chatId = id;
    store.save();
  },
  getOffset: () => S().settings.telegram.offset || 0,
  setOffset: (n) => {
    S().settings.telegram.offset = n;
    store.save();
  },
  setBotName: (name) => {
    S().settings.telegram.botName = name;
    store.save();
  },
  getPairCode: () => pairCode,
  onText: (text) => {
    const n = createNote({ text, source: 'telegram' });
    if (panel && !panel.isDestroyed()) panel.webContents.send('note:arrived', n.id);
    return n;
  },
  listPending: () => notes().filter((n) => !n.done),
  onAction: (action, id, minutes) => noteAction(action, id, minutes),
  formatWhen: (ts) => dates.label(ts, i18n.lang()),
  onStatus: () => sendSettings(),
});

// ---------- Ajustes ----------
function publicSettings() {
  const s = S().settings;
  return {
    shortcut: s.shortcut,
    shortcutError,
    autostart: s.autostart,
    showTab: s.showTab,
    lang: s.lang || 'auto',
    theme: s.theme || 'dark',
    fontSize: s.fontSize || 'm',
    morning: s.morning !== false,
    quietFullscreen: s.quietFullscreen !== false,
    hideTabFullscreen: s.hideTabFullscreen !== false,
    dndUntil,
    systemDark: nativeTheme.shouldUseDarkColors,
    version: app.getVersion(),
    update: { ...update, enabled: !!autoUpdater },
    telegram: {
      hasToken: !!getToken(),
      linked: !!s.telegram.chatId,
      bot: s.telegram.botName,
      pairCode,
      status: telegram.status,
    },
  };
}

function sendSettings() {
  const ps = publicSettings();
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('settings:changed', ps);
}

function applyShortcut(acc) {
  globalShortcut.unregisterAll();
  shortcutError = null;
  let ok = false;
  try {
    ok = globalShortcut.register(acc, showCapture);
  } catch {
    ok = false;
  }
  if (!ok) shortcutError = t('shortcutTaken');
  return ok;
}

function applyAutostart(on) {
  if (!app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: [path.resolve(app.getAppPath())] });
  } else {
    app.setLoginItemSettings({ openAtLogin: on });
  }
}

// ---------- Ventanas ----------
const webPrefs = {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  spellcheck: false,
};

function placePanel() {
  if (!panel || panel.isDestroyed()) return;
  const wa = screen.getPrimaryDisplay().workArea;
  panel.setBounds({ x: wa.x + wa.width - PANEL_WIDTH, y: wa.y, width: PANEL_WIDTH, height: wa.height });
}

function createPanel() {
  panel = new BrowserWindow({
    width: PANEL_WIDTH,
    height: 800,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    title: 'Notas',
    icon: ICON,
    webPreferences: webPrefs,
  });
  panel.setAlwaysOnTop(true, 'floating');
  placePanel();
  panel.loadFile(path.join(__dirname, 'renderer', 'panel.html'));
  panel.once('ready-to-show', () => {
    panel.setIgnoreMouseEvents(true, { forward: true });
    if (S().settings.showTab) panel.showInactive();
  });
  panel.on('blur', () => panel.webContents.send('panel:blur'));
  panel.on('close', (e) => {
    if (!quitting) e.preventDefault();
  });
}

function openPanel(focusId, extra = {}) {
  if (!panel || panel.isDestroyed()) return;
  if (!panel.isVisible()) panel.showInactive();
  panel.setIgnoreMouseEvents(false);
  panel.focus();
  panel.webContents.send('panel:open', { focusId: focusId || null, ...extra });
}

function createCapture() {
  capture = new BrowserWindow({
    width: 560,
    height: 400,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    title: 'Nota rápida',
    icon: ICON,
    webPreferences: webPrefs,
  });
  capture.setAlwaysOnTop(true, 'screen-saver');
  capture.loadFile(path.join(__dirname, 'renderer', 'capture.html'));
  capture.on('blur', () => capture.webContents.send('capture:blur'));
  capture.on('close', (e) => {
    if (!quitting) e.preventDefault();
  });
}

function showCapture() {
  if (!capture || capture.isDestroyed()) return;
  const pt = screen.getCursorScreenPoint();
  const wa = screen.getDisplayNearestPoint(pt).workArea;
  const [w, h] = capture.getSize();
  capture.setPosition(Math.round(wa.x + (wa.width - w) / 2), Math.round(wa.y + wa.height * 0.38 - h / 2));
  capture.show();
  capture.focus();
  capture.webContents.focus();
  capture.webContents.send('capture:open');
}

// Post-its sueltos en el escritorio
const FLOAT_MARGIN = 16;
function openFloat(id) {
  const n = findNote(id);
  if (!n) return;
  if (floats.has(id)) {
    floats.get(id).focus();
    return;
  }
  let b = n.float;
  if (!b) {
    const wa = screen.getPrimaryDisplay().workArea;
    const count = floats.size;
    b = {
      x: wa.x + wa.width - PANEL_WIDTH - 290 - count * 28,
      y: wa.y + 110 + count * 28,
      width: 290,
      height: 285,
      onTop: true,
    };
    n.float = b;
    commit();
  }
  const win = new BrowserWindow({
    x: b.x,
    y: b.y,
    width: b.width,
    height: b.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: !!b.onTop,
    show: false,
    title: 'Nota',
    icon: ICON,
    webPreferences: { ...webPrefs, additionalArguments: ['--note-id=' + id] },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'note.html'), { query: { id } });
  win.once('ready-to-show', () => {
    win.showInactive();
    setTimeout(() => !win.isDestroyed() && win.webContents.send('float:show'), 30);
  });
  let t = null;
  const remember = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const note = findNote(id);
      if (!note || win.isDestroyed()) return;
      const nb = win.getBounds();
      note.float = { ...(note.float || {}), x: nb.x, y: nb.y, width: nb.width, height: nb.height };
      store.save();
    }, 300);
  };
  win.on('moved', remember);
  win.on('resized', remember);
  win.on('closed', () => floats.delete(id));
  floats.set(id, win);
}

// Pide a la ventana que se despegue con animación y luego se cierra
function requestPeel(id) {
  const w = floats.get(id);
  if (!w || w.isDestroyed()) return closeFloat(id, true);
  w.webContents.send('float:peel');
  setTimeout(() => floats.get(id) === w && closeFloat(id, true), 1200);
}

function closeFloat(id, clearPosition = true) {
  const w = floats.get(id);
  if (w && !w.isDestroyed()) w.destroy();
  floats.delete(id);
  const n = findNote(id);
  if (n && clearPosition) {
    n.float = null;
    commit();
  }
}

// ---------- Bandeja ----------
function updateTray() {
  if (!tray) return;
  const pending = notes().filter((n) => !n.done).length;
  tray.setToolTip(pending ? t('trayPending', pending) : t('trayTip'));
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: t('trayOpen'), click: () => openPanel() },
      { label: t('trayQuick'), accelerator: S().settings.shortcut, click: showCapture },
      { type: 'separator' },
      {
        label: t('trayShowTab'),
        type: 'checkbox',
        checked: S().settings.showTab,
        click: (item) => setShowTab(item.checked),
      },
      {
        label: dndUntil > Date.now() ? t('dndActive', new Date(dndUntil).toLocaleTimeString(i18n.lang(), { hour: 'numeric', minute: '2-digit' })) : t('dnd'),
        submenu: [
          { label: t('dnd1h'), click: () => setDnd(60) },
          { label: t('dnd3h'), click: () => setDnd(180) },
          { label: t('dndTomorrow'), click: () => setDnd('tomorrow') },
          { type: 'separator' },
          { label: t('dndOff'), enabled: dndUntil > Date.now(), click: () => setDnd(0) },
        ],
      },
      { label: t('trayData'), click: () => shell.showItemInFolder(store.file()) },
      { type: 'separator' },
      { label: t('trayQuit'), click: () => app.quit() },
    ])
  );
}

function setShowTab(on) {
  S().settings.showTab = on;
  store.save();
  if (on) panel.showInactive();
  else panel.hide();
  updateTray();
  sendSettings();
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png'));
  tray = new Tray(img.resize({ width: 16, height: 16 }));
  tray.on('click', () => openPanel());
  updateTray();
}

// ---------- IPC ----------
ipcMain.handle('notes:list', () => notes());
ipcMain.handle('notes:create', (_e, d) => createNote(d || {}));
ipcMain.handle('notes:update', (_e, id, patch) => updateNote(id, patch || {}));
ipcMain.handle('notes:remove', (_e, id) => removeNote(id));
ipcMain.handle('notes:undo', () => {
  if (!lastDeleted) return null;
  const { note, index } = lastDeleted;
  lastDeleted = null;
  notes().splice(Math.min(index, notes().length), 0, note);
  commit();
  if (note.float) openFloat(note.id);
  return note;
});
ipcMain.handle('notes:clearDone', () => {
  S().notes = notes().filter((n) => !n.done);
  lastDeleted = null;
  commit();
});
ipcMain.handle('dates:parse', (_e, text) => {
  const p = dates.parse(text, new Date(), i18n.lang());
  return p ? { ...p, label: dates.label(p.remindAt, i18n.lang()) } : null;
});

ipcMain.on('panel:mouse', (_e, capture) => {
  if (!panel || panel.isDestroyed()) return;
  if (capture) panel.setIgnoreMouseEvents(false);
  else panel.setIgnoreMouseEvents(true, { forward: true });
});
ipcMain.on('panel:focus', () => panel && panel.focus());
ipcMain.on('capture:hide', () => capture && capture.hide());
ipcMain.on('capture:saved', () => {
  if (panel && !panel.isDestroyed()) panel.webContents.send('tab:bump');
});

ipcMain.handle('float:open', (_e, id) => openFloat(id));
ipcMain.handle('float:close', (_e, id) => requestPeel(id));
ipcMain.handle('float:closeNow', (_e, id) => closeFloat(id, true));
ipcMain.handle('float:toggleTop', (_e, id) => {
  const n = findNote(id);
  const w = floats.get(id);
  if (!n || !w) return false;
  const on = !(n.float && n.float.onTop);
  n.float = { ...(n.float || {}), onTop: on };
  w.setAlwaysOnTop(on);
  commit();
  return on;
});
ipcMain.on('float:resize', (e, width, height) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return;
  const b = w.getBounds();
  w.setBounds({ x: b.x, y: b.y, width: Math.max(200, Math.round(width)), height: Math.max(170, Math.round(height)) });
});
ipcMain.on('float:resized', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w) w.emit('resized');
});

ipcMain.handle('settings:get', () => publicSettings());
ipcMain.on('lang:get', (e) => {
  e.returnValue = i18n.lang();
});

// Idioma: "auto" sigue el idioma de Windows
function applyLang(reloadWindows) {
  const l = S().settings.lang;
  i18n.setLang(l === 'es' || l === 'en' ? l : app.getLocale().toLowerCase().startsWith('es') ? 'es' : 'en');
  if (shortcutError) shortcutError = t('shortcutTaken');
  updateTray();
  if (!reloadWindows) return;
  // Recargar las ventanas para que tomen los textos nuevos
  setTimeout(() => {
    if (capture && !capture.isDestroyed()) capture.reload();
    for (const w of floats.values()) if (!w.isDestroyed()) w.reload();
    if (panel && !panel.isDestroyed()) {
      panel.webContents.once('did-finish-load', () => {
        panel.setIgnoreMouseEvents(false);
        panel.webContents.send('panel:open', { focusId: null, settings: true });
      });
      panel.reload();
    }
    if (telegram.status.state === 'error') telegram.start();
  }, 50);
}
ipcMain.handle('settings:set', (_e, patch) => {
  const s = S().settings;
  if (typeof patch.shortcut === 'string' && patch.shortcut) {
    const old = s.shortcut;
    if (applyShortcut(patch.shortcut)) s.shortcut = patch.shortcut;
    else {
      const err = shortcutError;
      applyShortcut(old);
      shortcutError = err;
    }
  }
  if (typeof patch.autostart === 'boolean') {
    s.autostart = patch.autostart;
    applyAutostart(patch.autostart);
  }
  if (typeof patch.showTab === 'boolean') setShowTab(patch.showTab);
  if (['dark', 'light', 'auto'].includes(patch.theme)) s.theme = patch.theme;
  if (['s', 'm', 'l'].includes(patch.fontSize)) s.fontSize = patch.fontSize;
  for (const k of ['morning', 'quietFullscreen', 'hideTabFullscreen']) if (typeof patch[k] === 'boolean') s[k] = patch[k];
  if (patch.hideTabFullscreen === false && s.showTab && panel && !panel.isVisible()) panel.showInactive();
  if (['auto', 'es', 'en'].includes(patch.lang) && patch.lang !== s.lang) {
    s.lang = patch.lang;
    store.save();
    applyLang(true);
  }
  store.save();
  updateTray();
  sendSettings();
  return publicSettings();
});
ipcMain.handle('summary:items', () => summaryItems().map((n) => n.id));
ipcMain.handle('telegram:setToken', async (_e, token) => {
  const t = String(token || '').trim();
  setToken(t || null);
  await telegram.start();
  return publicSettings();
});
ipcMain.handle('telegram:unlink', async () => {
  setToken(null);
  telegram.stop();
  telegram.setStatus({ state: 'off', bot: null, error: null });
  return publicSettings();
});
ipcMain.handle('app:quit', () => app.quit());
ipcMain.handle('update:install', () => installUpdate());
ipcMain.handle('update:check', () => {
  if (autoUpdater) autoUpdater.checkForUpdates().catch(() => {});
});

// Los enlaces de las notas se abren en el navegador, nunca dentro de la app
function openExternalSafe(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'http:' || u.protocol === 'https:') shell.openExternal(u.href);
  } catch {
    /* enlace inválido */
  }
}
app.on('web-contents-created', (_e, wc) => {
  wc.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (ev, url) => {
    if (url.startsWith('file:')) return;
    ev.preventDefault();
    openExternalSafe(url);
  });
});

// ---------- Arranque ----------
app.whenReady().then(() => {
  store.init(app.getPath('userData'));
  applyLang(false);
  const s = S().settings;

  const showcase = SHOT_DIR ? require('./src/showcase') : null;
  if (showcase) showcase.seed(internals());

  createPanel();
  createCapture();
  createTray();
  applyShortcut(s.shortcut);
  registerProtocol();
  if (!SHOT_DIR) applyAutostart(s.autostart);
  if (showcase) showcase.run(internals());

  for (const n of notes()) if (n.float && !n.done) openFloat(n.id);

  screen.on('display-metrics-changed', placePanel);
  screen.on('display-added', placePanel);
  screen.on('display-removed', placePanel);

  setTimeout(checkReminders, 3000);
  setInterval(checkReminders, 10000);
  if (!SHOT_DIR) {
    setTimeout(() => maybeMorningSummary(), 8000);
    setInterval(() => maybeMorningSummary(), 60000);
    focusWatch.start();
    watchPresence();
    setupUpdates();
    // Las notas "cuando prenda la PC" escritas antes de este encendido salen ahora
    fireStartupNotes(Date.now() - os.uptime() * 1000);
    nativeTheme.on('updated', sendSettings);
    const url = process.argv.find((a) => a.startsWith(PROTOCOL + '://'));
    if (url) setTimeout(() => handleUrl(url), 1500);
  }

  telegram.start();
});

// Acceso interno para el modo de demostración (src/showcase.js)
function internals() {
  return {
    app, S, store, notes, findNote, createNote, updateNote, commit, applyLang, i18n,
    get panel() { return panel; },
    get capture() { return capture; },
    floats, openPanel, openFloat, showCapture, globalShortcut, maybeMorningSummary,
    sendSettings, summaryItems, handleUrl, dates, screen, telegram, noteAction,
    markAway, markBack, fireStartupNotes, checkReminders, noteToasts,
    shortcutError: () => shortcutError,
    quit: () => {
      quitting = true;
      app.quit();
    },
    dir: SHOT_DIR,
  };
}

app.on('before-quit', () => {
  quitting = true;
  telegram.stop();
  focusWatch.stop();
  store.flush();
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', (e) => e.preventDefault());
