// Detecta si hay un juego, video o presentación en pantalla completa.
// Usa la API de Windows SHQueryUserNotificationState desde un PowerShell que queda abierto
// en segundo plano (más liviano que lanzar uno nuevo cada vez).
const { spawn } = require('child_process');

// 2 = app en pantalla completa, 3 = juego Direct3D exclusivo, 4 = modo presentación, 7 = app de la Tienda
const BUSY = new Set([2, 3, 4, 7]);
const INIT =
  "Add-Type -Namespace NotasApp -Name Focus -MemberDefinition '[DllImport(\"shell32.dll\")] public static extern int SHQueryUserNotificationState(out int s); public static int Get(){ int s; SHQueryUserNotificationState(out s); return s; }'";

class FocusWatcher {
  constructor(onChange, intervalMs = 3000) {
    this.onChange = onChange;
    this.intervalMs = intervalMs;
    this.busy = false;
    this.ps = null;
    this.timer = null;
    this.buf = '';
  }

  start() {
    if (process.platform !== 'win32' || this.ps) return;
    try {
      this.ps = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', '-'], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
      });
    } catch {
      this.ps = null;
      return;
    }
    this.ps.on('exit', () => {
      this.ps = null;
      clearInterval(this.timer);
    });
    this.ps.stdout.setEncoding('utf8');
    this.ps.stdout.on('data', (chunk) => {
      this.buf += chunk;
      const lines = this.buf.split(/\r?\n/);
      this.buf = lines.pop();
      for (const line of lines) {
        const n = parseInt(line.trim(), 10);
        if (Number.isNaN(n)) continue;
        const busy = BUSY.has(n);
        if (busy !== this.busy) {
          this.busy = busy;
          this.onChange(busy);
        }
      }
    });
    this.ps.stdin.write(INIT + '\n');
    this.timer = setInterval(() => {
      if (this.ps && this.ps.stdin.writable) this.ps.stdin.write('[NotasApp.Focus]::Get()\n');
    }, this.intervalMs);
  }

  stop() {
    clearInterval(this.timer);
    if (this.ps) {
      try {
        this.ps.stdin.end('exit\n');
        this.ps.kill();
      } catch {
        /* ya estaba cerrado */
      }
    }
    this.ps = null;
  }
}

module.exports = { FocusWatcher };
