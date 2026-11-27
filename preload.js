const { contextBridge, ipcRenderer } = require('electron');

const CHANNELS = [
  'notes:changed',
  'panel:open',
  'panel:blur',
  'capture:open',
  'capture:blur',
  'reminder:fired',
  'note:arrived',
  'settings:changed',
  'tab:bump',
  'float:show',
  'float:peel',
  'summary:show',
];

contextBridge.exposeInMainWorld('api', {
  lang: ipcRenderer.sendSync('lang:get'),
  list: () => ipcRenderer.invoke('notes:list'),
  create: (data) => ipcRenderer.invoke('notes:create', data),
  update: (id, patch) => ipcRenderer.invoke('notes:update', id, patch),
  remove: (id) => ipcRenderer.invoke('notes:remove', id),
  undo: () => ipcRenderer.invoke('notes:undo'),
  clearDone: () => ipcRenderer.invoke('notes:clearDone'),
  parse: (text) => ipcRenderer.invoke('dates:parse', text),
  summaryItems: () => ipcRenderer.invoke('summary:items'),

  mouse: (capture) => ipcRenderer.send('panel:mouse', capture),
  focusPanel: () => ipcRenderer.send('panel:focus'),
  hideCapture: () => ipcRenderer.send('capture:hide'),
  captureSaved: () => ipcRenderer.send('capture:saved'),

  floatOpen: (id) => ipcRenderer.invoke('float:open', id),
  floatClose: (id) => ipcRenderer.invoke('float:close', id),
  floatCloseNow: (id) => ipcRenderer.invoke('float:closeNow', id),
  floatToggleTop: (id) => ipcRenderer.invoke('float:toggleTop', id),
  floatResize: (w, h) => ipcRenderer.send('float:resize', w, h),
  floatResized: () => ipcRenderer.send('float:resized'),

  settings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  setTelegramToken: (t) => ipcRenderer.invoke('telegram:setToken', t),
  unlinkTelegram: () => ipcRenderer.invoke('telegram:unlink'),
  updateInstall: () => ipcRenderer.invoke('update:install'),
  updateCheck: () => ipcRenderer.invoke('update:check'),
  quit: () => ipcRenderer.invoke('app:quit'),

  on: (channel, fn) => {
    if (!CHANNELS.includes(channel)) return;
    ipcRenderer.on(channel, (_e, ...args) => fn(...args));
  },
});
