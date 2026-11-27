// Entiende fechas escritas en español o inglés:
// "mañana a las 9", "el viernes", "en 2 horas", "tomorrow at 9", "on friday", "in 2 hours"...
const chrono = require('chrono-node');

const DEFAULT_HOUR = 9;
const AFTER_TOMORROW = /\b(pasado\s+ma(ñ|n)ana|(the\s+)?day\s+after\s+tomorrow)\b/i;
const CONNECTORS = /\b(a|el|para|este|esta|de|at|on|by|the|this|for|next)\s+$/i;

function cleanText(text, index, length) {
  const before = text.slice(0, index).replace(CONNECTORS, '');
  const after = text.slice(index + length);
  const t = (before + ' ' + after)
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/^[,.:;\-–]+\s*/, '')
    .replace(/\s*[,:;\-–]+$/, '')
    .trim();
  if (!t) return null;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// Primero el idioma de la app; si no encuentra nada, prueba el otro
function chronoParse(text, now, lang) {
  const order = lang === 'en' ? [chrono.en, chrono.es] : [chrono.es, chrono.en];
  for (const c of order) {
    const r = c.parse(text, now, { forwardDate: true });
    if (r.length) return r;
  }
  return [];
}

// ---------- Repeticiones ----------
const DAYS_ES = 'lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bados?|domingos?';
const DAYS_EN = 'mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?';
const REPEAT_RULES = [
  // mensual con día fijo: "el 5 de cada mes", "cada mes el 5", "every month on the 5th"
  { re: /\b(?:el\s+)?(\d{1,2})\s+de\s+cada\s+mes\b/i, repeat: 'monthly', day: 1 },
  { re: /\b(?:cada\s+mes|todos\s+los\s+meses)\s+(?:el\s+)?(?:d[íi]a\s+)?(\d{1,2})\b/i, repeat: 'monthly', day: 1 },
  { re: /\b(?:every\s+month|monthly)\s+on\s+the\s+(\d{1,2})(?:st|nd|rd|th)?\b/i, repeat: 'monthly', day: 1 },
  { re: /\bon\s+the\s+(\d{1,2})(?:st|nd|rd|th)?\s+of\s+every\s+month\b/i, repeat: 'monthly', day: 1 },
  { re: /\b(?:cada\s+mes|todos\s+los\s+meses|mensualmente|every\s+month|monthly)\b/i, repeat: 'monthly' },
  // semanal con día: "todos los lunes", "cada viernes", "every monday"
  { re: new RegExp(`\\b(?:todos\\s+los|cada)\\s+(${DAYS_ES})\\b`, 'i'), repeat: 'weekly', sub: (m) => 'el ' + m[1].replace(/^(s[áa]bado|domingo)s$/i, '$1') },
  { re: new RegExp(`\\bevery\\s+(${DAYS_EN})\\b`, 'i'), repeat: 'weekly', sub: (m) => m[1].replace(/s$/i, '') },
  // entre semana
  { re: /\b(?:entre\s+semana|de\s+lunes\s+a\s+viernes|d[íi]as\s+h[áa]biles|every\s+weekday|weekdays)\b/i, repeat: 'weekdays' },
  // diario
  { re: /\b(?:todos\s+los\s+d[íi]as|cada\s+d[íi]a|diariamente|a\s+diario|every\s+day|everyday|daily|each\s+day)\b/i, repeat: 'daily' },
  // semanal sin día
  { re: /\b(?:cada\s+semana|todas\s+las\s+semanas|semanalmente|every\s+week|weekly)\b/i, repeat: 'weekly' },
];

// "cuando prenda la PC", "al encender la compu", "when I turn on my computer", "at startup"
const DEVICE = String.raw`(?:la\s+|mi\s+|el\s+|the\s+|my\s+)?(?:pc|compu(?:tadora)?|computador|ordenador|laptop|port[áa]til|computer)`;
const END = String.raw`(?=$|[\s,.;:!?])`;
const STARTUP_RULES = [
  new RegExp(String.raw`(?:^|\s)(?:cuando|al)\s+(?:vuelva\s+a\s+)?(?:prend[ae]r?|enciend[ae]|encender|abr[ae]r?|arranc[ae]r?|us[ae]r?)\s+` + DEVICE + END, 'i'),
  new RegExp(String.raw`(?:^|\s)(?:when|next\s+time)\s+i\s+(?:turn\s+on|switch\s+on|start(?:\s+up)?|boot(?:\s+up)?|open|use)\s+` + DEVICE + END, 'i'),
  new RegExp(String.raw`(?:^|\s)(?:at|on)\s+(?:next\s+)?(?:startup|boot)` + END, 'i'),
];

function detectStartup(text) {
  for (const re of STARTUP_RULES) {
    const m = text.match(re);
    if (m) {
      const lead = m[0].length - m[0].trimStart().length;
      return { index: m.index + lead, length: m[0].length - lead };
    }
  }
  return null;
}

function detectRepeat(text) {
  for (const rule of REPEAT_RULES) {
    const m = text.match(rule.re);
    if (!m) continue;
    const day = rule.day ? Math.min(31, Math.max(1, parseInt(m[rule.day], 10))) : null;
    return { repeat: rule.repeat, index: m.index, length: m[0].length, sub: rule.sub ? rule.sub(m) : '', day };
  }
  return null;
}

function addMonthsClamped(d, n, day) {
  const x = new Date(d);
  const want = day || x.getDate();
  x.setDate(1);
  x.setMonth(x.getMonth() + n);
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
  x.setDate(Math.min(want, last));
  return x;
}

/** Siguiente vez que toca un aviso que se repite, siempre en el futuro */
function next(ts, repeat, now = Date.now(), day = null) {
  let d = new Date(ts);
  const step = () => {
    if (repeat === 'daily') d.setDate(d.getDate() + 1);
    else if (repeat === 'weekly') d.setDate(d.getDate() + 7);
    else if (repeat === 'monthly') d = addMonthsClamped(d, 1, day);
    else if (repeat === 'weekdays') {
      do d.setDate(d.getDate() + 1);
      while (d.getDay() === 0 || d.getDay() === 6);
    }
  };
  let guard = 0;
  do step();
  while (d.getTime() <= now && ++guard < 1000);
  return d.getTime();
}

/**
 * Devuelve { remindAt, text, matched, repeat, repeatDay } o null si no hay fecha en el texto.
 */
function parse(input, now = new Date(), lang = 'es') {
  const text = String(input || '');
  if (!text.trim()) return null;
  const st = detectStartup(text);
  if (st) {
    return { remindAt: null, startup: true, text: cleanText(text, st.index, st.length) || text, matched: text.substr(st.index, st.length) };
  }
  const rep = detectRepeat(text);
  if (!rep) return parseOnce(text, now, lang);

  // Se reemplaza la frase de repetición ("todos los lunes" → "el lunes") y se busca la hora en el resto
  const swapped = text.slice(0, rep.index) + rep.sub + text.slice(rep.index + rep.length);
  const base = parseOnce(swapped, now, lang);
  let remindAt;
  let clean;
  if (base) {
    remindAt = base.remindAt;
    clean = base.text;
  } else {
    clean = cleanText(text, rep.index, rep.length) || text;
    const d = new Date(now);
    d.setHours(DEFAULT_HOUR, 0, 0, 0);
    remindAt = d.getTime();
  }
  if (rep.repeat === 'monthly' && rep.day) {
    const d = new Date(remindAt);
    d.setDate(1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(rep.day, last));
    remindAt = d.getTime();
  }
  if (rep.repeat === 'weekdays') {
    const d = new Date(remindAt);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    remindAt = d.getTime();
  }
  if (remindAt <= now.getTime()) remindAt = next(remindAt, rep.repeat, now.getTime(), rep.day);
  return { remindAt, text: clean, matched: text.substr(rep.index, rep.length), repeat: rep.repeat, repeatDay: rep.day };
}

function parseOnce(input, now, lang) {
  const text = String(input || '');
  if (!text.trim()) return null;

  // "pasado mañana" / "day after tomorrow" se resuelve a mano (chrono lo confunde con "mañana")
  const pm = text.match(AFTER_TOMORROW);
  if (pm) {
    const rest = text.slice(0, pm.index) + ' '.repeat(pm[0].length) + text.slice(pm.index + pm[0].length);
    const timeRes = chronoParse(rest, now, lang).find((r) => r.start.isCertain('hour') && !r.start.isCertain('day'));
    const d = new Date(now);
    d.setDate(d.getDate() + 2);
    let h = timeRes ? timeRes.start.get('hour') : DEFAULT_HOUR;
    if (timeRes && !timeRes.start.isCertain('meridiem') && h >= 1 && h <= 6) h += 12;
    d.setHours(h, timeRes ? timeRes.start.get('minute') || 0 : 0, 0, 0);
    let clean = text;
    const cuts = [{ i: pm.index, l: pm[0].length }];
    if (timeRes) cuts.push({ i: timeRes.index, l: timeRes.text.length });
    cuts.sort((a, b) => b.i - a.i).forEach((c) => {
      clean = cleanText(clean, c.i, c.l) || clean;
    });
    return { remindAt: d.getTime(), text: clean, matched: pm[0] };
  }

  const r = chronoParse(text, now, lang)[0];
  if (!r) return null;
  if (/^\d+$/.test(r.text.trim())) return null; // "comprar 2 cosas" no es una fecha

  const s = r.start;
  const d = s.date();

  if (!s.isCertain('hour')) {
    if (sameDay(d, now)) {
      // "hoy" sin hora: esta tarde, o en una hora si ya es tarde
      const evening = new Date(now);
      evening.setHours(18, 0, 0, 0);
      const t = evening > now ? evening : new Date(now.getTime() + 60 * 60 * 1000);
      d.setTime(t.getTime());
      d.setSeconds(0, 0);
    } else {
      d.setHours(DEFAULT_HOUR, 0, 0, 0);
    }
  } else if (!s.isCertain('meridiem')) {
    const h = s.get('hour');
    const onlyTime = !s.isCertain('day') && !s.isCertain('weekday') && !s.isCertain('month');
    if (h >= 1 && h <= 6) {
      d.setHours(h + 12); // nadie pone "a las 4" para las 4 de la madrugada
    } else if (onlyTime && h < 12) {
      // "a las 8" dicho a las 3 de la tarde: seguramente son las 8 de la noche de hoy
      const pmToday = new Date(now);
      pmToday.setHours(h + 12, s.get('minute') || 0, 0, 0);
      if (pmToday > now && pmToday < d) d.setTime(pmToday.getTime());
    }
  }

  if (d.getTime() <= now.getTime()) return null;

  const clean = cleanText(text, r.index, r.text.length);
  return { remindAt: d.getTime(), text: clean || text, matched: r.text };
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Frase para mensajes: "mañana a las 9:00" / "tomorrow at 9:00 AM" */
function label(ts, lang = 'es', now = Date.now()) {
  const d = new Date(ts);
  const hm = d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((startOfDay(d) - startOfDay(new Date(now))) / 86400000);
  if (lang === 'en') {
    if (days === 0) return 'today at ' + hm;
    if (days === 1) return 'tomorrow at ' + hm;
    if (days > 1 && days < 7) return 'on ' + d.toLocaleDateString('en', { weekday: 'long' }) + ' at ' + hm;
    return 'on ' + d.toLocaleDateString('en', { month: 'long', day: 'numeric' }) + ' at ' + hm;
  }
  if (days === 0) return 'hoy a las ' + hm;
  if (days === 1) return 'mañana a las ' + hm;
  if (days > 1 && days < 7) return 'el ' + d.toLocaleDateString('es', { weekday: 'long' }) + ' a las ' + hm;
  return 'el ' + d.toLocaleDateString('es', { day: 'numeric', month: 'long' }) + ' a las ' + hm;
}

module.exports = { parse, label, next };
