# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

Roadmap M0–M5 done: React + TypeScript port, IndexedDB, draft recovery, wake lock, installable offline PWA, sending through the share sheet, an opt-in Telegram archive with an outbox, and ‘Flusso di coscienza’ sessions. On 2026-12-24 the close ritual was removed at the user's request (spec §11): no next line, no seeds, no Semi page, no reminder or install invitation (M2–M4 are gone). `End` offers only copy, download, share, the Telegram send with a linked bot and ‘Fatto’; every session opens blank. Requirements live in [docs/undurable-words-coding-specs.md](docs/undurable-words-coding-specs.md). Read it before making any change. The single-file prototype [docs/undurable-words.html](docs/undurable-words.html) is the behavioral source of truth. If the spec and the prototype disagree, ask the user before deciding. Known exceptions, defined by the spec and differing from the prototype: live Markdown while writing, the per-session `.md` download, the copy link, the blank-sheet writing screen with full screen (§4), free editing in ordinary sessions (§5), and a bare `End` with no next line or seed (§4).

## Commands

Node comes from nvm (`nvm use 26`; it is not on the default PATH).

- `npm run dev`: Vite dev server. Dev builds show "Simula domani", a 30 s session length and, outside `Write`, a reset footer.
- `npm test`: Vitest unit tests (`src/**/*.test.ts`, node environment). One file: `npx vitest run src/lib/timer.test.ts`. One test: add `-t "name"`.
- `npm run typecheck`, `npm run build` (typecheck + production build to `dist/`).

- `npm run test:e2e`: Playwright suite in `e2e/` (spec §12 plus install and migration). It builds and serves the production bundle on port 4173, so the service worker is real, and uses the system Chrome (`channel: 'chrome'`). One test: `npx playwright test -g "offline"`.
- GitHub Actions (`.github/workflows/test.yml`) runs typecheck, unit tests and the Playwright suite on every push. Cloudflare deploys separately and does not wait for it.
- `node scripts/icons.mjs`: re-renders the PNG icons from `public/icons/icon.svg`.

There is no linter yet. The service worker exists only in production builds (`vite-plugin-pwa`, no skipWaiting: a new version applies on the next launch).

## Code map

- `src/lib/`: pure logic with unit tests: `fade`, `importText` (cleans an opened `.md`/`.txt`), `sentences` (`Intl.Segmenter` plus repairs for abbreviations, `…` and dialogue; only `countWords` is used by the app now), `timer`, `markdown` (line-based parser for live styling, plus the per-word fade over it), `sessionFile` (the `.md`), `telegram` (Bot API requests, validation, error classes), `outbox` (flush, never drops an item), `guard` (append-only reducer, ‘Flusso di coscienza’ only).
- `src/archive.ts`: sends sessions to the linked Telegram bot through the outbox, one flush at a time.
- `src/screens/`: one component per screen. `Write.tsx` binds an invisible textarea with native listeners and draws the text, faded and with live Markdown styling (`components/Markdown.tsx`), in a separate `aria-hidden` view with a fake caret and drawn selection, as the prototype does. The sheet fills the window with no header; controls hide after the first keystroke (`quiet`) until the mouse nears the bottom edge or the page is tapped. TimeUp is a state inside `Write`.
- `src/App.tsx`: loads storage, then runs the state machine (`Recover` at launch when a draft exists, leading to `End`). The session text lives only in React state and the draft record.
- `src/storage/`: IndexedDB via `idb`, one `kv` store with three keys: `state` (settings, flags; fields from older versions such as `seeds` are carried along unread, `nextLine` is dropped), `draft` (the session in progress) and `outbox` (M5: sessions waiting for Telegram, deleted once sent). Migrates M0's localStorage on first load. The draft is deleted when the session reaches `End`; for ‘Flusso di coscienza’, in the same transaction that queues the text in the outbox.
- `src/platform/`: the `platform` seam: file saving and opening, clipboard, share sheet, Telegram channel, wake lock, persistent storage, full screen.
- `components/About.tsx`: the ‘?’ dialog on the sheet; it also holds the Telegram link (`ArchiveSettings`).
- `components/Icon.tsx`: the shared icon set (one grid, one stroke).
- `src/i18n/strings.ts`: every UI string, `it` and `en`.
- `src/styles.css`: one stylesheet ported from the prototype, with the spec §8 tokens as CSS variables.

## What the app is

Undurable Words (subtitle *scripta volant*) is a local-first, offline PWA for writing. Its only job is to get the user from opening the app to typing in seconds. It has no backend, no accounts, no telemetry, no AI, and makes no network requests after the first load, except to `api.telegram.org` once the user has linked a bot (M5, opt-in), and the read-only calls (`getMe`, `getUpdates`) the user's own presses make while linking one.

## Invariants that shape the architecture

These come from the product principles (P1 to P7 in the spec). Each one is meant to be testable, so don't weaken any of them for convenience:

- **Opens straight onto the writing surface**, always a blank sheet: never example text, hints, options or a line from last time. No login, menu or onboarding before the first keystroke. The only visible control is a dot bottom left that opens the icons. The user may open a `.md` or `.txt` of their own before typing (`lib/importText`); the clock still starts on the first typed character.
- **The timer starts on the first `input` event**, not on a button press. Remaining time is always computed from the stored `startedAt` and `durationSec` against the clock, never by counting ticks. Recompute on `visibilitychange` and on resume.
- **Editing** (spec §5). Ordinary sessions edit freely: paste, selection, caret movement, deleting anywhere, undo. The view draws the caret and selection and maps clicks and Up/Down/Home/End through its own layout. ‘Flusso di coscienza’ sessions (M5) go forward only: caret at the end, no paste, nothing deleted. No spelling helper: tried and removed as too heavy (spec §11).
- **Session text is ephemeral.** Autosave as `draft` every 5 s and on `visibilitychange` and `pagehide`. Never discard a draft silently. When the user leaves `End`, delete the full text: nothing of it persists. The one exception is the M5 outbox, which holds a sent session only until Telegram accepts it. The data model is in spec §7.
- **The only ways to keep the full text are copy, `.md` export, the system share sheet** (‘Condividi’, shown only where Web Share exists) **and the linked Telegram bot** (M5), at any time in `Write` and on `End`. All are optional and never prompted. The copy puts the session text alone on the clipboard. It is built on the device from the in-memory session (file name and content layout in spec §4), with no network request and nothing added to storage.
- **No guilt mechanics.** No streaks, word targets or stored stats in v1.

## Structure to expect

- Linear screen state machine: `Write` → (`TimeUp`) → `End` → `Write`, plus a draft-recovery entry that leads to `End`.
- Pure, unit-testable functions: word fade opacity (`d < 30` gives 1, otherwise `max(0.14, 1 - (d-30)/70)`), timer remaining-time, the Markdown parser, and the `.md` builder (file name and content).
- Put platform features (notifications, storage persistence, wake lock, file saving for the `.md` download, clipboard copy) behind a thin `platform` interface, so a future Capacitor shell can implement them without platform code in the web build.
- All UI strings go in an i18n table: `it` is the default, `en` second. The canonical Italian copy is in spec §9. Use those exact strings.
- Visual tokens (light/dark), typography (self-hosted Jost) and the motion rules are in spec §8. Theme follows `prefers-color-scheme`, with a `data-theme` override. 
- The 30 s length and "Simula domani" exist in dev builds only.

## Conventions

- Code, comments and docs are in English. User-facing copy is in the i18n table only.
- Roadmap milestones (M0 to M5) are in spec §10. Don't bring back removed features (next line, seeds, reminders, install invitation) unless asked.
