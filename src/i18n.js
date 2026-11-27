// Textos del proceso principal (notificaciones, bandeja, bot de Telegram)
const STR = {
  es: {
    notifTitle: 'No te olvides',
    trayOpen: 'Abrir notas',
    trayQuick: 'Nota rápida',
    trayShowTab: 'Mostrar pestaña en el borde',
    trayData: 'Abrir carpeta de datos',
    trayQuit: 'Salir',
    trayTip: 'Notas',
    trayPending: (n) => `Notas: ${n} pendiente${n === 1 ? '' : 's'}`,
    shortcutTaken: 'Otro programa ya usa ese atajo. Prueba con otra combinación.',
    tgBadToken: 'El token no es válido. Cópialo de nuevo desde BotFather.',
    tgOffline: 'Sin conexión con Telegram. Reintentando…',
    tgLinked:
      'Listo, quedamos conectados.\n\nEscríbeme cualquier cosa y aparece como post-it en tu PC. Si pones una fecha ("mañana a las 9 pagar internet") te aviso aquí y en la PC.\n\n/lista muestra lo pendiente.',
    tgNeedCode: 'Para conectar, escribe /start seguido del código que ves en la app de Notas (Ajustes → Celular).',
    tgNothing: 'No tienes nada pendiente.',
    tgPending: 'Pendiente:',
    tgHelp: 'Escríbeme lo que no se te puede olvidar y lo pego en tu PC. /lista muestra lo pendiente.',
    tgSaved: 'Pegado en tu PC.',
    tgSavedWhen: (w) => `Pegado. Te aviso ${w}.`,
    notifDone: 'Hecho',
    notifHour: '+1 hora',
    summaryTitle: (h) => (h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'),
    summaryBody: (n) => (n === 1 ? 'Hoy tienes 1 cosa pendiente:' : `Hoy tienes ${n} cosas pendientes:`),
    summaryNone: 'Hoy no tienes nada pendiente.',
    dnd: 'No molestar',
    dndActive: (hm) => `No molestar hasta las ${hm}`,
    dnd1h: 'Por 1 hora',
    dnd3h: 'Por 3 horas',
    dndTomorrow: 'Hasta mañana a las 8:00',
    dndOff: 'Desactivar',
    notifWhileAway: 'Mientras no estabas',
    tgSavedStartup: 'Pegado. Te aviso cuando prendas la PC.',
    tgAckDone: '✓ Hecho',
    tgAckNext: (w) => `✓ Hecho. El próximo: ${w}`,
    tgAckSnooze: (w) => `⏰ Te aviso de nuevo ${w}`,
    tgAlready: 'Ya estaba hecha.',
    tgGone: 'Esa nota ya no existe.',
    updateReady: (v) => `Notas ${v} está lista`,
    updateReadyBody: 'Se instala sola cuando cierres la app. Haz clic para reiniciar ahora.',
  },
  en: {
    notifTitle: "Don't forget",
    trayOpen: 'Open notes',
    trayQuick: 'Quick note',
    trayShowTab: 'Show edge tab',
    trayData: 'Open data folder',
    trayQuit: 'Quit',
    trayTip: 'Notes',
    trayPending: (n) => `Notes: ${n} pending`,
    shortcutTaken: 'Another app already uses that shortcut. Try a different one.',
    tgBadToken: "That token isn't valid. Copy it again from BotFather.",
    tgOffline: 'Telegram is unreachable. Retrying…',
    tgLinked:
      "You're connected.\n\nSend me anything and it shows up as a sticky note on your PC. Add a date (\"tomorrow at 9 pay the internet bill\") and I'll remind you here and on your PC.\n\n/list shows what's pending.",
    tgNeedCode: 'To connect, send /start followed by the code shown in the Notes app (Settings → Phone).',
    tgNothing: 'Nothing pending.',
    tgPending: 'Pending:',
    tgHelp: "Send me what you can't forget and I'll stick it on your PC. /list shows what's pending.",
    tgSaved: 'Stuck on your PC.',
    tgSavedWhen: (w) => `Stuck. I'll remind you ${w}.`,
    notifDone: 'Done',
    notifHour: '+1 hour',
    summaryTitle: (h) => (h < 12 ? 'Good morning' : h < 19 ? 'Good afternoon' : 'Good evening'),
    summaryBody: (n) => (n === 1 ? 'You have 1 thing today:' : `You have ${n} things today:`),
    summaryNone: 'Nothing due today.',
    dnd: 'Do not disturb',
    dndActive: (hm) => `Do not disturb until ${hm}`,
    dnd1h: 'For 1 hour',
    dnd3h: 'For 3 hours',
    dndTomorrow: 'Until tomorrow 8:00 AM',
    dndOff: 'Turn off',
    notifWhileAway: 'While you were away',
    tgSavedStartup: "Stuck. I'll remind you when you turn on your PC.",
    tgAckDone: '✓ Done',
    tgAckNext: (w) => `✓ Done. Next one: ${w}`,
    tgAckSnooze: (w) => `⏰ I'll remind you again ${w}`,
    tgAlready: 'That one was already done.',
    tgGone: 'That note no longer exists.',
    updateReady: (v) => `Notes ${v} is ready`,
    updateReadyBody: 'It installs by itself when you close the app. Click to restart now.',
  },
};

let current = 'es';

function setLang(l) {
  current = l === 'en' ? 'en' : 'es';
}

function lang() {
  return current;
}

function t(key, ...args) {
  const v = (STR[current] && STR[current][key]) ?? STR.es[key];
  return typeof v === 'function' ? v(...args) : v;
}

module.exports = { t, setLang, lang };
