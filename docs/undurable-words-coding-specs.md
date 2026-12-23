# Undurable Words: spec for the coding agent

**Name:** Undurable Words, subtitle Scripta volant (Latin: written words fly, the inverse of the proverb verba volant, scripta manent). Domain words.undurable.com, repo undurable/words. Part of the Undurable umbrella.\
**Reference:** the single-file HTML prototype (`docs/undurable-words.html`) is the behavioral source of truth. Where this spec and the prototype disagree, ask before deciding. Known exceptions: the prototype has no live Markdown, Markdown download or copy link, and its writing screen is replaced by the blank sheet; for those features this spec decides (section 4).\
**Language:** spec and code in English; UI copy is i18n-ready with `it` as default.

## 1. Goal

A writing app whose only job is to get a person from ‘I should write’ to the first sentence in seconds, with zero decisions. Target user: someone who likes writing but cannot start (no time, no focus, doubt, procrastination).

Principles. Each one must be testable.

- **P1 Zero decisions before the first keystroke.** The app opens directly on the writing surface. No login, menu, project picker or onboarding after the first run.
- **P2 Time starts with the first character**, not with a button.
- **P3 Write forward, or edit freely.** Ordinary sessions are a plain editor: paste, selection, caret movement, deleting anywhere and undo all work. ‘Di getto’ sessions (M5) go forward only: the caret stays at the end, nothing is pasted or deleted.
- **P4 Nothing is precious.** Older words fade while writing, on screen only: the whole text stays available to copy, export or send until the session is left. At the end only one chosen sentence survives in the app. Impermanence lowers the cost of starting. The user may take a copy of the session away, as a Markdown file or through the clipboard, while writing or on the `End` screen (section 4), but the app itself never keeps it.
- **P5 The page holds only the user’s own words.** The first session starts on a blank sheet, with no example text. From then on, the ‘next line’ written at the end of the previous session is already on the page, as the start of the text: the user keeps it, corrects it or deletes it like any other words (fixed only in ‘Di getto’ sessions, section 5).
- **P6 No guilt.** No streaks, no word targets, no leaderboards, no punitive decay.
- **P7 The app never writes prose for the user.** v1 has no AI at all.

## 2. Non-goals (v1)

Long-form manuscript management, revision tools, full-text export beyond the per-session Markdown download and copy, collaboration, social features, accounts, sync, analytics, AI generation.

## 3. Platform and stack (proposal, see section 11)

- Mobile-first PWA, installable, fully offline, usable on desktop.
- React + TypeScript + Vite. No backend in v1. Local-first storage in IndexedDB (`idb`). No telemetry, no network requests after load, with one opt-in exception: once the user links a Telegram bot (M5), sessions they send go to `api.telegram.org`, and nowhere else.
- Open source. Code and docs in English. UI strings in an i18n table, `it` default, `en` second.

## 4. Screens and state machine

Flow: `Write` -> (`TimeUp`) -> `NextLine` -> `Seed` -> `End` -> `Write`.

### Write

- The whole window is the sheet: no header, border, label, hint or duration choice. On load, focus the writing surface. First run: a blank sheet with a steady caret (it never blinks). Later: the user’s own next line is the start of the session text, followed by a space, with the caret after it and no label. It is ordinary text: it can be edited or deleted like the rest, and it is drawn, faded and styled like the rest. In ‘Di getto’ sessions it stays a fixed scaffold instead: drawn before the text in muted italic, outside the text, so it cannot be deleted (section 5).
- Before the first keystroke the only controls are three icons, bottom left: a question mark (‘Che cos’è Undurable Words’), a stopwatch and a full-screen icon (‘Schermo intero’). The question mark opens an about page over the sheet, as a modal dialog: the wordmark UNDURABLE WORDS with scripta volant under it, a language switch (‘Italiano’ · ‘English’, each named in itself; it changes the whole UI and is kept in `Settings.locale`), four short paragraphs on what the app is for and how it works (the `about.p1`–`about.p4` strings: focus and motivation through short, timed sessions with no distractions; forward only, with words that fade on screen but are never lost; ending when you choose, then copying, downloading or sending; the writing does not stay in the app, you choose where to entrust it), and ‘Torna al foglio’ (Esc also closes it). Closing returns focus to the page. The stopwatch (label ‘Durata della sessione: 10 min’) opens a small list: 5 min, 10 min (default), 20 min, ‘Senza limite’; dev builds add 30 s. The choice is kept in `Settings.defaultDurationSec` and returns focus to the page. ‘Senza limite’ has no time line and no `TimeUp`: the session ends with ‘Ho finito’.
- The full-screen icon is shown where the Fullscreen API exists (not on iPhone). Browsers require a tap or click, so the app cannot open full screen by itself. Entering returns focus to the page. In full screen its label is ‘Esci da schermo intero’ and the icon points inward; Esc and the back gesture also work.
- After the first keystroke every control is hidden, and so is the mouse pointer while typing. The controls appear when the mouse comes within 140 px of the bottom edge, on a tap anywhere, or on keyboard focus: the full-screen icon, ‘Copia’, ‘Esporta (.md)’, ‘Invia’ (only where the system share sheet exists) and ‘Ho finito’. They stay visible during `TimeUp`.
- ‘Copia’, ‘Esporta (.md)’ and ‘Invia’ work at any time on the whole text so far, like those on `End`. The exported or sent file has no closing lines yet.
- The timer starts on the first `input` event. Progress line fixed at the top of the viewport, 2 px, accent color, shrinking linearly. No numeric countdown anywhere.
- Fade: word opacity depends on its distance `d` from the last word (from the word at the caret, when it is elsewhere; section 5). `d < 30` gives 1. Otherwise `max(0.14, 1 - (d - 30) / 70)`. The scroll container masks the top 56 px with a gradient and stays scrolled to the caret.
- Pasting works in ordinary sessions. In ‘Di getto’ sessions it shows a toast for 1.8 s: ‘Qui si scrive, non si incolla.’
- ‘Ho finito’, bottom right, exists after the first keystroke (hidden while typing, as above) and goes to `NextLine`.
- Live Markdown: the view styles `**bold**`, `*italic*` / `_italic_` (only closed pairs; underscores only at word edges), `#`–`###` headings, `-` / `*` / `+` and `1.` / `1)` list items, and `>` quotes. Markers stay visible in the `mute` color; headings are larger (1.5, 1.3, 1.12 em), quotes muted italic, bold weight 500. The text itself never changes and there is no toolbar: syntax is typed like everything else. In ‘Di getto’ sessions, a first line that is a heading, list item or quote starts on its own line after the scaffold. The fade still works per word over the whole text. The ‘Di getto’ scaffold, the `Seed` list and the `End` cards show inline styles only.

### TimeUp

Panel ‘Tempo. Puoi fermarti qui.’ with \[Ancora 5 minuti\] and \[Chiudi\]. ‘Ancora 5 minuti’ restarts the line for 300 s and can repeat without limit. ‘Chiudi’ goes to `NextLine`.

### NextLine

Heading ‘Cosa succede subito dopo?’. Single-line input, Enter confirms. \[Avanti\] and a link ‘Non lo so ancora’. If the field is empty or skipped, the next line becomes the last sentence written in this session.

### Seed

- Split the session text into sentences with `Intl.Segmenter` (granularity `sentence`, locale from settings). Show the last 14.
- The user picks exactly one, or none (‘Non tenere niente’).
- On confirm, every non-chosen sentence dissolves: opacity to 0, blur 7 px, translateY 8 px, 1.6 s, staggered by 110 ms. The chosen one stays. Then go to `End`.

### End

Shows ‘A domani.’, the next line (‘Domani riparti da qui’), the kept sentence (‘La frase che resta’) and one line of stats (‘N parole in X. Il resto è sfumato.’).

Below them, a download button ‘Scarica il testo (.md)’ saves the session as a Markdown file, with a note that the full text lives only on this page and disappears with ‘Fatto’. The download is optional, never prompted, and can be repeated while `End` is shown. After a download, the button and note switch to the `downloaded` strings (section 9). The file:

- Name: `undurable-words-YYYY-MM-DD-HHmm.md`, local time of the session start, so two sessions on the same day do not collide.
- UTF-8 Markdown (`text/markdown`), `\n` line endings, ending with a newline. Blocks separated by a blank line, in order: `# Undurable Words · YYYY-MM-DD`, the ‘Di getto’ scaffold as a quote (`> …`, left out when there is none: always in ordinary sessions, where the next line is part of the text), the session text exactly as typed (so the user’s own Markdown carries over), `---`, `**Domani riparti da qui:** <nextLine>` and, if a seed was kept, `**La frase che resta:** <seed>`. Labels come from the i18n table.
- Generated on the device (a `Blob` and an object URL on the web), with no network request. Saving goes through the `platform` interface (section 13) so a native shell can use its own file or share sheet.

Under the download, a quiet link ‘Copia il testo’ puts the session text alone on the clipboard (trimmed, without the ‘Di getto’ scaffold, the new next line or the seed). For 2 s it then reads ‘Copiato’, or ‘Non sono riuscito a copiare’ if the platform refuses. Copying also goes through the `platform` interface. The copied text keeps its Markdown markers.

Beside it, a quiet link ‘Invia il testo’ hands the same `.md` file to the system share sheet (Web Share), from which the user picks Telegram, mail, notes or any other app. It is shown only where the platform has a share sheet (most phones; most desktop browsers have none). The file goes as a file where the platform accepts files, else as text. The app itself makes no network request: the receiving app does the sending. For 2 s the link then reads ‘Inviato’, or ‘Non sono riuscito a inviare’ on failure; cancelling the sheet says nothing. Sharing goes through the `platform` interface.

A dev-only button ‘Simula domani’ returns to `Write` as if it were the next day. In production, a quiet ‘Fatto’ returns to an idle screen.

**On leaving `End`, the full session text is deleted.** Only `nextLine` and the kept `Seed` are persisted. The download, the copy and the share do not change this: the app keeps no record of them.

## 5. Editing and writing forward

Ordinary sessions:

- The textarea behaves as a plain editor: typing, deleting, cut, paste, drop, undo, redo, select-all and caret movement all work anywhere in the text.
- The text is drawn in a separate view with its own layout (fade, live Markdown), so the view draws the caret at the textarea's caret and marks the selection. A click or tap places the caret at the point under it in the view; a mouse drag selects, a double click selects a word. Up, Down, Home and End follow the view's lines. The wheel and a finger drag scroll the view. Native touch selection handles are not mapped to the view.
- The fade counts each word's distance from the word at the caret (section 4), which is the last word while writing at the end.
- The previous next line opens the text (section 4) and is edited like the rest. Editing it is an `input` event, so it starts the timer.
- A page emptied by deleting, or still holding only the next line as it was opened, leaves no draft.

‘Di getto’ sessions (M5) go forward only:

- The next line is a fixed scaffold before the text (section 4), not part of it: it cannot be edited or deleted.
- The caret always stays at the end of the text: force it there on focus, click and select. Block cut, paste, drop, undo, redo, select-all, arrow keys, Home, End, PageUp, PageDown. Paste shows ‘Qui si scrive, non si incolla.’
- Nothing can be deleted, not even at the end. `beforeinput` deletions are cancelled, and the append-only guard (`lib/guard.ts`) puts back whatever a mobile keyboard changes anyway; only the word being composed may change. Each refusal shows ‘Di getto: si va solo avanti.’ for 1.8 s.

## 6. Timer and persistence

- Store `startedAt` (epoch ms) and `durationSec`. Compute remaining time from the clock, never by counting `setTimeout` ticks. On `visibilitychange` and resume, recompute and show `TimeUp` if elapsed.
- Autosave the in-progress session every 5 s and on `visibilitychange` and `pagehide` to IndexedDB as `draft`.
- If a draft exists at launch, show ‘Hai una sessione interrotta’ with \[Chiudi la sessione\], which goes to `NextLine`. Never discard a draft silently.
- The draft is kept through `NextLine` and `Seed`, and deleted when `nextLine` and the seed are saved (on entering `End`). A session interrupted on `End` therefore does not come back as a draft.
- Request a screen wake lock during a session where supported. Fail silently.

## 7. Data model

```ts
type Settings = { locale: 'it' | 'en'; defaultDurationSec: number; reminderTime?: string; seedDecay?: boolean; telegram?: { token: string; chatId: string }; getto?: boolean }; // defaultDurationSec: 0 = no limit; reminderTime 'HH:mm'; seedDecay: M3 opt-in; telegram, getto: M5 opt-in
type Draft = { id: string; startedAt: number; durationSec: number; extensions: number; text: string; scaffold: string; updatedAt: number; getto?: boolean }; // scaffold: '' in ordinary sessions, where the next line is part of text (older drafts may still hold one); updatedAt: last autosave, ends the session clock on recovery; getto: sent to the archive when recovered
type Seed = { id: string; text: string; createdAt: number; renewedAt: number; sourceSessionId: string }; // renewedAt: last visit, decay counts from here (createdAt for older seeds)
type AppState = { nextLine: string | null; seeds: Seed[]; settings: Settings };
type OutboxItem = { id: string; file: { name: string; content: string; type: string }; createdAt: number; attempts: number }; // M5, key 'outbox'
```

Session text is never stored after the close ritual. Stats (words, seconds) are shown once and not kept in v1. The Markdown download is built from the in-memory session at `End` and adds nothing to the data model.

The one exception is the outbox (M5): a session sent to the linked Telegram archive is stored first, as its `.md`, and deleted as soon as Telegram accepts it. It waits there while offline or while the link is broken, and is retried at launch, on `online` and when the app comes back to the front. An item is never dropped unsent; unlinking the bot keeps the waiting items for the next link. The bot token and chat id stay on the device, in `Settings`, and are never part of the seeds export.

## 8. Visual design

One quiet column, max width 700 px, side gutter 16 px. The writing sheet fills the window with the `sheet` color, and its text keeps the same column. The only bold color is the time line.

| Token | Light | Dark |
| --- | --- | --- |
| bg | #E7ECED | #0E1518 |
| sheet | #F5F8F8 | #141D21 |
| ink | #15252C | #E3ECEE |
| mute | #5F737B | #8CA0A8 |
| rule | #C9D3D6 | #27363C |
| time | #C23B22 | #FF7B5A |

Follow `prefers-color-scheme`, with a manual override through `data-theme`.

Typography: **Jost** everywhere (Google Fonts, self-host in the build). Writing text weight 300, size `clamp(1.3rem, 1.05rem + 1.4vw, 1.8rem)`, line-height 1.6. Headings weight 300, `clamp(1.9rem, 1.4rem + 2vw, 2.5rem)`. UI weight 400. Header: wordmark UNDURABLE WORDS (uppercase, 0.78 rem, letter-spacing 0.2 em) on the left, subtitle scripta volant (italic, weight 300, letter-spacing 0.06 em) on the right. No date in the header. `Write` has no header. ‘Di getto’ scaffold line: italic, `mute` color.

Motion: only the progress line, the fading controls and the dissolve. With `prefers-reduced-motion`, disable transitions and make the dissolve instant.

Accessibility: the writing textarea has an `aria-label` that says text can be deleted only from the end. Toasts use `aria-live=polite`. Visible focus state. Text contrast at least 4.5:1. Primary buttons at least 44 px tall.

## 9. Copy (it, default)

| Key | String |
| --- | --- |
| btn.done | Ho finito |
| write.copy | Copia |
| write.export | Esporta (.md) |
| write.share | Invia |
| duration.current | Durata della sessione: {value} |
| duration.none | Senza limite |
| fullscreen.enter | Schermo intero |
| fullscreen.exit | Esci da schermo intero |
| about.open | Che cos’è Undurable Words |
| about.close | Torna al foglio |
| about.lang | Lingua |
| timeup.title | Tempo. Puoi fermarti qui. |
| timeup.more | Ancora 5 minuti |
| timeup.close | Chiudi |
| next.title | Cosa succede subito dopo? |
| next.help | Scrivi una riga sola. Domani la pagina si apre da qui e non ricominci da zero. |
| next.skip | Non lo so ancora |
| seed.title | Tieni una frase. |
| seed.help | Il resto sfuma. Scegli quella che ti fa venire voglia di tornare. |
| seed.keep | Tieni questa |
| seed.none | Non tenere niente |
| end.title | A domani. |
| end.next | Domani riparti da qui |
| end.seed | La frase che resta |
| end.download | Scarica il testo (.md) |
| end.downloadNote | Il testo intero resta solo su questa pagina. Con «Fatto» sparisce. |
| end.downloaded | Scaricato · scarica di nuovo |
| end.downloadedNote | {file} è sul tuo dispositivo. Qui il testo sparisce con «Fatto». |
| end.copy | Copia il testo |
| end.copied | Copiato |
| end.copyFailed | Non sono riuscito a copiare |
| end.share | Invia il testo |
| share.done | Inviato |
| share.failed | Non sono riuscito a inviare |
| end.done | Fatto |
| toast.noPaste | Qui si scrive, non si incolla. |
| toast.getto | Di getto: si va solo avanti. |
| draft.recovered | Hai una sessione interrotta |
| draft.close | Chiudi la sessione |
| install.text | Aggiungila alla Home: si apre con un tocco, senza barra del browser. |
| install.cta | Aggiungi alla Home |
| install.dismiss | No, grazie |
| install.iosSteps | Tocca Condividi, poi «Aggiungi alla schermata Home». |
| install.ok | Ho capito |
| reminder.title | Vuoi un promemoria ogni giorno? |
| reminder.help | Il calendario del telefono te lo ricorda all’ora che scegli, con un link che riapre la pagina. Lo cambi o lo togli da lì quando vuoi. |
| reminder.time | Ora |
| reminder.add | Aggiungi al calendario |
| reminder.skip | No, grazie |
| reminder.added | Apri il file e conferma: il calendario te lo ricorderà ogni giorno alle {time}. |
| reminder.eventSummary | Undurable Words |
| reminder.eventDescription | Una riga, anche imperfetta. |
| seeds.link, seeds.title | Semi |
| seeds.help | Le frasi che hai tenuto, la più recente in alto. Toccane una per rileggerla. |
| seeds.empty | Ancora nessun seme. Alla fine di ogni sessione puoi tenerne uno. |
| seeds.restart | Riparti da qui |
| seeds.back | Torna indietro |
| seeds.decay | Lascia sfumare i semi che non rileggi |
| seeds.decayHelp | Un seme non riletto si accorcia: dopo 7 giorni ne resta una parte, dopo 21 qualche parola. Non sparisce mai, e rileggerlo lo fa tornare intero. |
| seeds.export | Esporta i semi (.json) |
| seeds.import | Importa semi (.json) |
| seeds.imported.one / .other | 1 seme importato. / {n} semi importati. |
| seeds.importNone | Nessun seme nuovo nel file. |
| seeds.importError | Questo file non contiene semi di Undurable Words. |

## 10. Roadmap

- **M0** Port the prototype to React + TypeScript. Unit tests for the fade function, sentence splitting and the input guard.
- **M1** PWA, IndexedDB, draft recovery, wake lock, robust timer.
- **M2** One daily reminder tied to a time the user chooses, as a recurring event in the device calendar (decided 2026-12-20, see below). Maximum one notification per day.
  - Offered once, on the `End` screen of the first completed session (not at first run, which would break P1): ‘Vuoi un promemoria ogni giorno?’, a time field (default: the current time, down to the quarter hour), \[Aggiungi al calendario\] and ‘No, grazie’. It never appears again, whatever the answer.
  - \[Aggiungi al calendario\] hands over `undurable-words-promemoria.ics` (through `platform.saveTextFile`, `text/calendar`): one `VEVENT` with a stable UID, `DTSTART` at the chosen floating local time (today if still ahead, else tomorrow), `RRULE:FREQ=DAILY`, 10 minutes, an alarm at start, and the app URL in `URL` and `DESCRIPTION`. Summary ‘Undurable Words’, description ‘Una riga, anche imperfetta.’ (no guilt, P6). The chosen time is stored in `Settings.reminderTime`.
  - From then on the calendar owns the reminder: the user changes or removes it there. Importing the file again updates the same event (same UID) in calendars that honor it.
  - Decision gate: a PWA cannot schedule local notifications. The calendar event meets the requirement with no server and no store; the Capacitor shell (section 13) stays available if in-app notifications become necessary.
- **M3** Undurable decay of kept seeds, opt-in: a seed that is not revisited shrinks over days (sentence, then clause, then keywords). Rewriting or re-reading it renews it. Never punitive. Decided 2026-12-20:
  - A ‘Semi’ page lists the kept seeds, newest first, with their date. It opens from a quiet ‘Semi’ link on `End` (beside ‘Fatto’; going back returns to `End` with the session intact). `Write` has no link to it, to keep the sheet blank. The app still opens on the writing surface (P1).
  - Decay is off until the user ticks ‘Lascia sfumare i semi che non rileggi’ on that page. With it on, a seed unvisited for 7 days shows its first clause (up to the first `,` `;` `:` or dash, else the first half of the words, followed by `…`; seeds of three words or fewer stay whole); after 21 days its three longest words in original order, joined by ` · `. It stops there and is never deleted. Decayed seeds are shown muted and italic, without Markdown.
  - The full text is always kept. Tapping a seed shows it whole and renews it (re-reading). ‘Riparti da qui’ under an open seed makes it the next line, so it opens the next session’s text, and renews it (rewriting).
  - No counters, no warnings, no ‘you lost’ messages (P6).
- **M4** JSON export and import of seeds. Sync stays out of scope. On the ‘Semi’ page:
  - ‘Esporta i semi (.json)’ saves `undurable-words-semi-YYYY-MM-DD.json`: `{ "format": "undurable-words/seeds", "version": 1, "exportedAt": ISO, "seeds": Seed[] }`. Only seeds: no session text, settings or flags.
  - ‘Importa semi (.json)’ reads such a file and merges by `id`: new seeds are added; an existing seed keeps its text and takes the most recent `renewedAt`. Missing optional fields are filled (`id` generated, `createdAt` now, `renewedAt` = `createdAt`, `sourceSessionId` ‘import’). A file that is not a seeds export, or a seed without text, is rejected with ‘Questo file non contiene semi di Undurable Words.’ The result is announced: ‘N semi importati.’ or ‘Nessun seme nuovo nel file.’
- **M5** An external archive of sessions, and ‘Di getto’ sessions. Decided 2026-12-22.
  - ‘Invia’ (`Write`) and ‘Invia il testo’ (`End`) hand the `.md` to the system share sheet where one exists (section 4). No network request from the app.
  - Telegram archive, opt-in, on the ‘Semi’ page: ‘Archivio su Telegram’, two lines of help (create a bot with @BotFather, add it to the chat or channel as an admin), ‘Token del bot’, ‘Chat o canale’ and \[Collega\]. Linking sends a test message (‘Undurable Words è collegato. Qui arriveranno i tuoi testi.’) and keeps the link only if Telegram accepts it; otherwise it says why (bad format, refused, offline). Once linked: ‘Collegato a <chat>.’ and ‘Scollega’, plus ‘N testi aspettano di partire.’ while the outbox is not empty. No invitation anywhere: the section is only there (P1, P6).
  - With a link, ‘Invia a Telegram’ appears beside ‘Invia’ in `Write` and on `End`. It sends the session `.md` as a document (`sendDocument`, caption: its heading), through the outbox (section 7): ‘Inviato a Telegram’, ‘Partirà appena torni online’ or ‘Telegram rifiuta: ricollega il bot nei Semi’, for 2.5 s. Requests are FormData with no custom header (CORS simple requests: the Bot API answers preflights with 501). Errors: network, 429 and 5xx are retried; other 4xx mean the link must be fixed.
  - ‘Di getto’: with a link, a paper-plane icon joins the stopwatch before the first keystroke (label ‘Di getto: niente cancellazioni né incolla, e allo scadere il testo parte da solo per Telegram’, pressed when on, accent color). The choice is remembered in `Settings.getto`. In a ‘Di getto’ session: the first keystroke also enters full screen where supported; the caret stays at the end and nothing can be pasted or deleted (section 5); ‘Senza limite’ is not offered, and a stored ‘no limit’ becomes 10 min; copy, export and send are hidden while writing (only full screen and ‘Ho finito’ remain); there is no `TimeUp`. At time-up, or on ‘Ho finito’, the text as written (no closing lines) goes to the outbox and is sent, and the flow continues to `NextLine`. `End` then reads ‘Il testo è partito per Telegram.’, ‘Il testo partirà per Telegram appena torni online.’ or the refusal line. A recovered ‘Di getto’ draft is sent the same way when closed.

## 11. Open decisions

- Availability of words.undurable.com and the undurable/words repository, plus a trademark check on the name.
- Default copy language at launch, Italian or English. (Since 2026-12-22 the user can switch on the about page; the default is still Italian.)
- Whether to keep a local, private session log (no streaks) for a gentle rhythm view.

Decided:

- 2026-12-22: the session can be sent to another app through the system share sheet (‘Invia’ in `Write`, ‘Invia il testo’ on `End`), as a step towards an external archive of sessions (Telegram, mail). No network request from the app. An opt-in Telegram bot and a ‘Di getto’ mode (no deleting, sent automatically at time-up) are planned next.
- 2026-12-22 (M5): an opt-in Telegram bot archives sessions, the only network requests the app makes, and only after the user links it. Email was left out: a browser cannot send mail without a server, and ‘Invia’ through the share sheet already reaches mail apps. ‘Di getto’ (the user’s ‘kamikaze’ mode, renamed) is offered only with a linked bot, since only the bot can send without a tap.
- 2026-12-22: ‘Schermo intero’ becomes an icon, and a question-mark icon before it opens an about page (wordmark, subtitle, a short explanation of the project). Shown before the first keystroke only, like the stopwatch. Its copy lives in the i18n table (`about.*`).
- 2026-12-20: each session can be downloaded from the `End` screen (section 4), as a `.md` file since the Markdown decision of the same day (first planned as `.txt`). The app still keeps no session text.
- 2026-12-20: the `End` screen can also copy the session text (text only) to the clipboard (section 4).
- 2026-12-20 (M3, M4): seeds are browsable on a ‘Semi’ page (section 10), where decay is opted into and seeds are exported and imported. Decay at 7 and 21 days; re-reading or restarting from a seed renews it.
- 2026-12-20 (M2): the daily reminder is a recurring calendar event (`.ics`), not a push server or a Capacitor shell. It is offered on the first completed session’s `End`; the install invitation moves to the second one, so each `End` shows at most one invitation.
- 2026-12-23: in ordinary sessions the previous next line is the start of the session text, editable and deletable, instead of a read-only scaffold above it: the user felt stuck with a line they could not remove. ‘Di getto’ keeps the fixed scaffold.
- 2026-12-23: ordinary sessions edit freely (paste, selection, caret movement, deleting anywhere, undo), at the user's request; forward-only writing and the paste refusal stay for ‘Di getto’ sessions only (section 5).
- 2026-12-22: the session length is back, as a stopwatch icon beside ‘Schermo intero’ before the first keystroke: 5, 10, 20 min or no limit, remembered.
- 2026-12-21: deleting is allowed (from the end), replacing the append-only guard, which the user found too extreme. An offline spelling helper (Hunspell, Italian dictionary) was tried and removed the same day: too heavy (2 MB) and not minimal. Added: copy and export while writing, and controls at the bottom edge. The caret does not blink.
- 2026-12-21: the writing screen is a blank sheet (section 4, Write). Removed: the example line, label, hint, duration chips, micro-prompts, the ‘Semi’ link and the header on `Write`. Added: full screen, and controls hidden while typing. Provisional: the user asked for it ‘for now’.
- 2026-12-20: Markdown support. Live styling while writing (section 4, Write) and a `.md` download in place of the `.txt` (section 4, End).
- 2026-12-20 (M1): the install invitation is shown on the `End` screen of the first completed session only, whether or not the user acts on it. The manifest has one `theme_color` and `background_color` (the light `sheet`, since the app opens on it); `index.html` sets `theme-color` per color scheme. The time line keeps moving under `prefers-reduced-motion`, because it carries information.

## 12. Test plan

**Unit:** the fade function at boundary distances; sentence splitting for `it` and `en` with abbreviations and ellipses; timer remaining time across a suspended clock; the Markdown file builder (file name, content order, with and without a kept seed); the Markdown parser (inline pairs, unclosed markers while typing, snake_case, blocks) and its per-word fade; the reminder `.ics` builder (first occurrence, RFC 5545 escaping and 75-octet folding, daily rule); seed decay (stage boundaries, opt-in, renewal, first clause, keywords, Markdown stripped); the seeds export (round trip, defaults, rejection, merge by id).

**E2E (Playwright, mobile viewport):**

1. First run is a blank, focused sheet whose only controls are the about, stopwatch and full-screen icons; full screen toggles and typing works right after it.
2. Typing starts the timer and hides every control; the bottom edge or a tap brings them back.
3. Ordinary sessions edit freely: Home and End move the caret, a click places it where the text is drawn, Shift+Home draws a selection that typing replaces, paste inserts, undo reverts. Copy and export work while writing. The previous next line opens the text, followed by a space; Backspace deletes it, and a page left as it was opened stores no draft.
4. Time-up, then ‘Ancora 5 minuti’.
5. NextLine fallback uses the last sentence.
6. After Seed and End, storage holds only `nextLine` and the kept seed.
7. On End, ‘Scarica il testo’ downloads a `.md` whose content contains the full session text, and makes no network request. ‘Copia il testo’ puts exactly the session text on the clipboard. ‘Invia il testo’ hands the `.md` to the share sheet (stubbed), with no network request.
8. Reload mid-session recovers the draft.
9. Offline load works.
10. Reduced motion makes the dissolve instant.
11. Typed Markdown is styled live (heading, bold, italic, list, quote) while the textarea value is unchanged.
12. The first `End` offers the reminder; the `.ics` has the chosen time and a daily rule; it is not offered again.
13. ‘Semi’ opens from `End`; going back returns to `End`; ‘Riparti da qui’ makes the seed the start of the next session’s text.
14. With decay on, a seed unvisited for 30 days shows keywords, reading renews it, 8 more days show its first clause; with decay off nothing changes.
15. Seeds export to JSON (no session text) and import in a fresh browser; importing again adds nothing; an invalid file is rejected.
16. M5: linking a (mocked) Telegram bot sends a test message; ‘Invia a Telegram’ sends the `.md` as a document; offline, the session waits in the outbox and goes on `online`; a refused token is not linked.
17. M5: ‘Di getto’ is absent without a link; with one, Backspace and delete-word change nothing, paste is refused with its toast, copy is hidden, there is no `TimeUp`, and the text is sent at time-up.

## 13. Distribution and install

v1 ships as an installable PWA. At M2 the reminder was solved with a calendar event (section 10), so no Capacitor shell for now.

**PWA requirements (M1)**

- Web app manifest: `display: standalone`, `start_url: /` (opens directly on the writing surface), name Undurable Words, short name Words, `theme_color` and `background_color` from the `sheet` token for light and dark, icons 192 and 512 plus a maskable 512.
- Service worker precaches the whole app shell, so the app works offline from the first successful load. Cache is versioned and a new version applies on the next launch, without a prompt.
- Request persistent storage (`navigator.storage.persist()`) after the first completed session.
- Install invitation: shown once, on the `End` screen after the second completed session (the first one offers the reminder, section 10), never at launch (principle P1). If the browser cannot install yet, it is tried again on the next `End`. Copy: ‘Aggiungila alla Home: si apre con un tocco, senza barra del browser.’ with a dismiss button. After a dismissal or an install it never appears again.
- Android and desktop Chromium: trigger the browser install dialog from the invitation button (`beforeinstallprompt`). iOS has no programmatic prompt: show the manual steps (Share, then Add to Home Screen). Hide the invitation when the app already runs standalone (`display-mode: standalone` or `navigator.standalone`).

**Known platform limits**

- iOS web push works only for Home Screen web apps, and permission must be requested from a tap. Installation is manual.
- Behavior of standalone web apps on iPhones in the EU must be tested on a real device before release.
- Browsers cannot schedule a local notification at a chosen time. A PWA reminder needs a push server (VAPID), which breaks the no-backend rule of v1.
- A web app cannot enable Do Not Disturb or block other apps’ notifications. The app does not try to control system focus modes.

**Decision gate at M2** (resolved: calendar event, PWA-only)

- Reminder not central: stay PWA-only.
- Reminder central: add a Capacitor shell around the same web build, one codebase, with local notifications scheduled on the device (no server), distributed through the App Store and Play Store.
- Keep the web build free of platform-specific code: put notifications, storage persistence, wake lock, file saving (the Markdown download) and clipboard copy behind a thin `platform` interface that the shell can implement.
- Android-only fallback if Play Store presence is wanted without a shell: a Trusted Web Activity (Bubblewrap).
- Later and optional: a desktop wrapper (Tauri) with a global hotkey that opens the writing page, and native widgets only if usage justifies a second codebase. Tauri on mobile is considered immature, so desktop only.

## 14. Definition of done (v1)

- Cold open to a steady caret (it never blinks, section 4) in under 1 s on a mid-range phone.
- At most three actions from launch to writing: open the app, tap the page (or ‘Schermo intero’), type.
- Lighthouse PWA and accessibility checks pass.
- No network requests after the first load, unless the user has linked a Telegram bot (M5).
