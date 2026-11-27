// Detecta si hay un juego, video o presentación en pantalla completa.
// Llama directo a la API de Windows SHQueryUserNotificationState (shell32.dll) con koffi,
// sin abrir procesos extra. Cada consulta tarda microsegundos.

// 2 = app en pantalla completa, 3 = juego Direct3D exclusivo, 4 = modo presentación, 7 = app de la Tienda
const BUSY = new Set([2, 3, 4, 7]);

let query = null;
function loadApi() {
  if (query !== null) return query;
  query = false;
  if (process.platform !== 'win32') return query;
  try {
    const koffi = require('koffi');
    const shell32 = koffi.load('shell32.dll');
    const fn = shell32.func('int __stdcall SHQueryUserNotificationState(_Out_ int *pquns)');
    query = () => {
      const out = [0];
      return fn(out) === 0 ? out[0] : null; // 0 = S_OK
    };
  } catch (e) {
    console.error('[focus] no se pudo cargar shell32:', e.message);
  }
  return query;
}

class FocusWatcher {
  constructor(onChange, intervalMs = 3000) {
    this.onChange = onChange;
    this.intervalMs = intervalMs;
    this.busy = false;
    this.timer = null;
  }

  /** Estado crudo de Windows (útil para pruebas); null si no se puede leer */
  state() {
    const q = loadApi();
    return q ? q() : null;
  }

  check() {
    const n = this.state();
    if (n === null) return;
    const busy = BUSY.has(n);
    if (busy !== this.busy) {
      this.busy = busy;
      this.onChange(busy);
    }
  }

  start() {
    if (this.timer || !loadApi()) return;
    this.timer = setInterval(() => this.check(), this.intervalMs);
    this.check();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = { FocusWatcher };
