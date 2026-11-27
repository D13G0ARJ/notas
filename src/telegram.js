// Puente con un bot de Telegram propio: lo que le escribas desde el celular
// aparece como post-it en la PC, y los recordatorios te llegan al teléfono.
const API = 'https://api.telegram.org/bot';
const { t } = require('./i18n');

class TelegramBridge {
  /**
   * hooks: getToken(), getChatId(), setChatId(id), getOffset(), setOffset(n),
   *        setBotName(name), getPairCode(), onText(text) -> note, listPending() -> notes,
   *        formatWhen(ts) -> string, onStatus(status)
   */
  constructor(hooks) {
    this.h = hooks;
    this.running = false;
    this.abort = null;
    this.status = { state: 'off', bot: null, error: null };
  }

  setStatus(patch) {
    this.status = { ...this.status, ...patch };
    this.h.onStatus(this.status);
  }

  async call(method, params = {}, signal) {
    const token = this.h.getToken();
    if (!token) throw new Error('sin token');
    const res = await fetch(API + token + '/' + method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal,
    });
    const json = await res.json().catch(() => ({ ok: false, description: 'respuesta inválida' }));
    if (!json.ok) {
      const e = new Error(json.description || 'error de Telegram');
      e.code = json.error_code || res.status;
      throw e;
    }
    return json.result;
  }

  async start() {
    this.stop();
    if (!this.h.getToken()) {
      this.setStatus({ state: 'off', bot: null, error: null });
      return;
    }
    this.running = true;
    const myRun = (this.runId = (this.runId || 0) + 1);
    this.setStatus({ state: 'connecting', error: null });
    try {
      const me = await this.call('getMe');
      this.h.setBotName(me.username);
      this.setStatus({ bot: me.username });
    } catch (e) {
      if (myRun !== this.runId) return;
      this.running = false;
      this.setStatus({
        state: 'error',
        error: e.code === 401 || e.code === 404 ? t('tgBadToken') : t('tgOffline'),
      });
      if (!(e.code === 401 || e.code === 404)) setTimeout(() => myRun === this.runId && this.start(), 15000);
      return;
    }
    this.setStatus({ state: this.h.getChatId() ? 'linked' : 'waiting', error: null });
    this.loop(myRun);
  }

  stop() {
    this.running = false;
    this.runId = (this.runId || 0) + 1;
    if (this.abort) this.abort.abort();
    this.abort = null;
  }

  async loop(runId) {
    while (this.running && runId === this.runId) {
      this.abort = new AbortController();
      try {
        const updates = await this.call(
          'getUpdates',
          { offset: this.h.getOffset(), timeout: 50, allowed_updates: ['message'] },
          this.abort.signal
        );
        for (const u of updates) {
          this.h.setOffset(u.update_id + 1);
          if (u.message) await this.handle(u.message).catch(() => {});
        }
        if (this.status.state === 'error') this.setStatus({ state: this.h.getChatId() ? 'linked' : 'waiting', error: null });
      } catch (e) {
        if (!this.running || runId !== this.runId) return;
        if (e.code === 401) {
          this.running = false;
          this.setStatus({ state: 'error', error: t('tgBadToken') });
          return;
        }
        this.setStatus({ state: 'error', error: t('tgOffline') });
        await new Promise((r) => setTimeout(r, 8000));
      }
    }
  }

  async handle(msg) {
    const chat = msg.chat && msg.chat.id;
    const text = (msg.text || '').trim();
    if (!chat || !text) return;
    const owner = this.h.getChatId();

    if (!owner) {
      const m = text.match(/^\/start(?:@\w+)?\s+(\d{4,6})$/);
      if (m && m[1] === this.h.getPairCode()) {
        this.h.setChatId(chat);
        this.setStatus({ state: 'linked' });
        await this.send(t('tgLinked'), chat);
      } else {
        await this.send(t('tgNeedCode'), chat);
      }
      return;
    }
    if (chat !== owner) return; // solo el dueño puede usar el bot

    if (/^\/(lista|pendientes|list)/i.test(text)) {
      const notes = this.h.listPending();
      if (!notes.length) return this.send(t('tgNothing'));
      const lines = notes.slice(0, 30).map((n) => '• ' + n.text + (n.remindAt ? '  (' + this.h.formatWhen(n.remindAt) + ')' : ''));
      return this.send(t('tgPending') + '\n' + lines.join('\n'));
    }
    if (/^\/(start|help|ayuda)/i.test(text)) {
      return this.send(t('tgHelp'));
    }

    const note = this.h.onText(text);
    await this.send(note.remindAt ? t('tgSavedWhen', this.h.formatWhen(note.remindAt)) : t('tgSaved'));
  }

  async send(text, chatId) {
    const id = chatId || this.h.getChatId();
    if (!id || !this.h.getToken()) return;
    try {
      await this.call('sendMessage', { chat_id: id, text });
    } catch (e) {
      /* sin conexión: el aviso en la PC igual sale */
    }
  }
}

module.exports = { TelegramBridge };
