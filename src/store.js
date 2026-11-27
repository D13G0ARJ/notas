// Guardado local en un archivo JSON dentro de %APPDATA%\notas-app
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  notes: [],
  settings: {
    shortcut: 'CommandOrControl+Alt+N',
    autostart: true,
    showTab: true,
    lang: 'auto',
    theme: 'dark',
    fontSize: 'm',
    morning: true,
    lastSummary: null,
    quietFullscreen: true,
    hideTabFullscreen: true,
    telegram: { tokenEnc: null, tokenPlain: null, chatId: null, offset: 0, botName: null },
  },
};

let file = null;
let data = null;
let timer = null;

function init(dir) {
  fs.mkdirSync(dir, { recursive: true });
  file = path.join(dir, 'notas.json');
  try {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (fs.existsSync(file)) {
      // Archivo dañado: se guarda una copia antes de empezar de cero
      fs.copyFileSync(file, file + '.danado-' + Date.now());
    }
    data = structuredClone(DEFAULTS);
  }
  data.notes = Array.isArray(data.notes) ? data.notes : [];
  const s = data.settings || {};
  data.settings = {
    ...DEFAULTS.settings,
    ...s,
    telegram: { ...DEFAULTS.settings.telegram, ...(s.telegram || {}) },
  };
  // Ctrl+Shift+N chocaba con la ventana de incógnito de Chrome
  if (data.settings.shortcut === 'CommandOrControl+Shift+N') data.settings.shortcut = DEFAULTS.settings.shortcut;
}

function get() {
  return data;
}

function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 200);
}

function flush() {
  clearTimeout(timer);
  if (!file || !data) return;
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

module.exports = { init, get, save, flush, file: () => file };
