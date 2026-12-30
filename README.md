# Undurable Words

*Scripta volant.*

A writing room for short sessions with no distractions. It opens on a blank sheet, the clock starts with the first letter, and older words fade so that you stay on the next sentence. When you finish, you take the text with you or let it go: the app keeps no copy.

Live at [words.undurable.com](https://words.undurable.com). The interface is in Italian (default) and English.

## How it works

- **Write.** No login, no menu, no setup. A dot at the bottom left opens the few options: session length (5, 10 or 20 minutes, or no limit), opening a `.md` or `.txt` of your own, full screen, and the ‘?’ page with language and theme.
- **Stop when you like**, or when time is up. You can always ask for five more minutes.
- **Keep the text, if you want it.** Copy it, download it as Markdown, or share it with another app where the device has a share sheet. Leaving the last page deletes it.
- **Telegram, optional.** Link a bot of your own from the ‘?’ page to send sessions to a chat. This also unlocks ‘Flusso di coscienza’ (‘Stream of consciousness’), a mode where nothing can be deleted and the text is sent by itself at the end.

It is an installable web app and works offline after the first visit.

## Privacy

There is no server, account, analytics or AI. The session in progress is saved on the device only, so that it survives a crash or a closed tab, and is deleted when the session ends.

After the app has loaded, it contacts no one (its own site for updates aside) but `api.telegram.org`, and only when you link a bot and use it. The bot token stays on the device. A session waiting to be sent is held there until Telegram accepts it. The [Content Security Policy](public/_headers) makes the browser enforce this limit.

## Development

React, TypeScript and Vite. You need Node 26 and, for the end-to-end tests, Google Chrome.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server, with a 30-second session length for trying things out |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright), against the production build |
| `npm run typecheck` | Type check |
| `npm run build` | Type check and production build in `dist/` |

Cloudflare serves `dist/` as static files ([`wrangler.jsonc`](wrangler.jsonc)). The service worker exists only in the production build.

## Documentation

- [Specification](docs/undurable-words-coding-specs.md): principles, screens, data model and the decisions taken so far. Read it before changing anything.
- [Prototype](docs/undurable-words.html): the single-file original.
- [CLAUDE.md](CLAUDE.md): code map and working rules, written for coding agents and useful to people too.

## License

[MIT](LICENSE). The bundled Jost typeface has its own licence, the SIL Open Font License 1.1.
