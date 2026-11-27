<div align="center">

<img src="assets/icon.png" width="96" alt="Notas icon">

# Notas

**Sticky notes for your Windows desktop that actually remind you.**

Write *"call the bank tomorrow at 3"* and you get a notification tomorrow at 3 PM.<br>
No forms and no date pickers. You also don't need to text yourself on WhatsApp anymore.

[**Download for Windows**](https://github.com/D13G0ARJ/notas/releases/latest) · [Español](README.es.md)

<br>

<img src="docs/screenshots/hero-en.png" alt="Notas: the side panel, a quick note being typed and notes stuck on the desktop" width="100%">

</div>

<br>

## Why

You think *"I have to remember this tomorrow"*, and then you don't. Notas puts a small tab on the edge of your screen. Press **Ctrl + Alt + N** from any app, type what you can't forget, and press Enter. If your sentence includes a time, Notas finds it and reminds you then, on your PC and, if you want, on your phone.

## Features

<table>
<tr>
<td width="50%" valign="top">

### Write it how you'd say it
`tomorrow at 9`, `friday at 3pm`, `in 20 minutes`, `day after tomorrow`. The preview tells you exactly when you'll be reminded before you save. It works in English and Spanish.

### Reminders that repeat
`every monday at 9 take out the trash`, `every day`, `weekdays`, `on the 5th of every month`. Mark one done and Notas schedules the next one.

### Notifications you can act on
Windows notifications come with **Done**, **+10 min** and **+1 hour** buttons, so you can handle a reminder without opening anything. If one goes off while you're away from the PC (locked, asleep or just not there), Notas shows it again when you come back.

### "When I turn on my PC"
Write `when I turn on my computer bring the charger` and the reminder waits for the next time you start the PC, with no fixed time.

</td>
<td width="50%">
<img src="docs/screenshots/capture-en.png" alt="Quick note window with the reminder preview">
</td>
</tr>
<tr>
<td width="50%">
<img src="docs/screenshots/reminder-en.png" alt="Reminder menu with quick times and repeat options">
</td>
<td width="50%" valign="top">

### Checklists, pins and #tags
Start lines with `- ` or use *Turn into checklist*. Pin what matters so it stays on top. Add `#work` or `#home` anywhere in a note, then filter with one click.

### Stick notes on the desktop
Send any note out of the panel and it lands on your desktop with a piece of tape. You can edit it, check items off and resize it from the folded corner.

### A morning summary
The first time you use the PC each day, Notas shows you what's due today and what you missed.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Quiet while you play
When a game or video is full screen, reminders wait until you're done and the tab hides. Your phone still gets them on time. There's also a manual **Do not disturb** for 1 hour, 3 hours or until tomorrow, in the tray menu.

### From your phone, with Telegram
Link your own Telegram bot in two minutes. Anything you send it becomes a note on your PC, and reminders reach your phone too, with the same Done / +10 min / +1 hour buttons. Send `/list` to see what's pending.

### Light or dark, small or large
Dark, light or follow Windows. Three text sizes. Links in your notes open in your browser with one click.

</td>
<td width="50%">
<img src="docs/screenshots/settings-en.png" alt="Settings: shortcut, startup, full screen, appearance, language and phone">
</td>
</tr>
</table>

<div align="center">
<img src="docs/screenshots/desktop-notes-en.png" alt="Notes stuck on the desktop" width="100%">
<br><br>
<img src="docs/screenshots/light-en.png" alt="Light theme" width="49%">
<img src="docs/screenshots/summary-en.png" alt="Morning summary" width="49%">
</div>

## Install

1. Download **`Notas-Setup-x.y.z.exe`** from the [latest release](https://github.com/D13G0ARJ/notas/releases/latest).
2. Run it. The installer isn't code-signed yet, so Windows SmartScreen may show *"Windows protected your PC"*. Click **More info → Run anyway**.
3. A yellow tab appears on the right edge of your screen. That's Notas.

Requires Windows 10 or 11 (64-bit). Notas updates itself: new versions download in the background and install the next time you close it.

## How to use it

| To… | Do this |
| --- | --- |
| Write a note from anywhere | **Ctrl + Alt + N**, type, **Enter** |
| Open your notes | Hover over or click the tab on the right edge |
| Add a reminder | Put the time in the sentence, or use the bell on a note |
| Make a checklist | Start lines with `- `, or **⋯ → Turn into checklist** |
| Stick a note on the desktop | The arrow button on the note |
| Keep the panel open | The lock in the panel header |
| Pause reminders | Tray icon → **Do not disturb** |

### Phrases it understands

| English | Español |
| --- | --- |
| `pay rent tomorrow` → 9:00 AM | `pagar el alquiler mañana` → 9:00 |
| `call mom at 4` → 4:00 PM today | `llamar a mamá a las 4` → hoy 16:00 |
| `dentist friday at 10:30` | `dentista el viernes a las 10:30` |
| `check the oven in 20 minutes` | `revisar el horno en 20 minutos` |
| `meeting day after tomorrow at 3pm` | `reunión pasado mañana a las 3` |
| `every monday at 9 take out the trash` | `todos los lunes a las 9 sacar la basura` |
| `water the plants every day at 8pm` | `regar las plantas todos los días a las 8` |
| `pay the internet on the 5th of every month` | `pagar internet el 5 de cada mes` |
| `when I turn on my computer bring the charger` | `cuando prenda la PC llevar el cargador` |

A time with no AM/PM between 1 and 6 is read as afternoon, because nobody means *"call mom at 4 AM"*. A day with no time defaults to 9:00 AM.

## Link your phone (Telegram)

1. In Telegram, open **@BotFather**, send `/newbot` and follow the steps. You'll get a token.
2. In Notas, go to **Settings → Phone** and paste the token.
3. Open your new bot and send the `/start 1234` code that Notas shows you.

Only your Telegram account can use the bot. The token is stored encrypted with Windows' own data protection, and your notes never pass through any server except Telegram's.

## Privacy

Your notes are a JSON file in `%APPDATA%\Notas`. There are no accounts, no analytics and no cloud beyond the optional Telegram bot you create yourself.

## Build from source

```bash
git clone https://github.com/D13G0ARJ/notas.git
cd notas
npm install
npm start          # run in development
npm run dist       # build the installer into dist/
```

The screenshots in this README come from the app itself: setting `NOTAS_SHOT=<folder>` and `NOTAS_LANG=en|es` seeds sample notes into a separate data folder, runs functional checks and writes the images.

## Built with

[Electron](https://www.electronjs.org/) · [chrono-node](https://github.com/wanasit/chrono) for natural-language dates · [Shantell Sans](https://shantellsans.com/) and [Figtree](https://github.com/erikdkennedy/figtree) typefaces · the Telegram Bot API

## License

[MIT](LICENSE)
