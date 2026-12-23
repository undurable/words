# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

Roadmap M0–M5 done: React + TypeScript port, IndexedDB, draft recovery, wake lock, installable offline PWA, daily reminder as a calendar event, the Semi page with opt-in seed decay, JSON export and import of seeds, sending through the share sheet, an opt-in Telegram archive with an outbox, and ‘Di getto’ sessions. Requirements live in [docs/undurable-words-coding-specs.md](docs/undurable-words-coding-specs.md). Read it before making any change. The single-file prototype [docs/undurable-words.html](docs/undurable-words.html) is the behavioral source of truth. If the spec and the prototype disagree, ask the user before deciding. Known exceptions, defined by the spec and missing from the prototype: live Markdown while writing, the per-session `.md` download, the copy link, the blank-sheet writing screen with full screen (§4), and free editing in ordinary sessions (§5).

## Commands

Node comes from nvm (`nvm use 26`; it is not on the default PATH).

- `npm run dev`: Vite dev server. Dev builds show "Simula domani", a 30 s session length and, outside `Write`, a reset footer.
- `npm test`: Vitest unit tests (`src/**/*.test.ts`, node environment). One file: `npx vitest run src/lib/timer.test.ts`. One test: add `-t "name"`.
- `npm run typecheck`, `npm run build` (typecheck + production build to `dist/`).

- `npm run test:e2e`: Playwright suite in `e2e/` (spec §12 plus install and migration). It builds and serves the production bundle on port 4173, so the service worker is real, and uses the system Chrome (`channel: 'chrome'`). One test: `npx playwright test -g "offline"`.
- `node scripts/icons.mjs`: re-renders the PNG icons from `public/icons/icon.svg`.

There is no linter yet. The service worker exists only in production builds (`vite-plugin-pwa`, no skipWaiting: a new version applies on the next launch).

## Code map

- `src/lib/`: pure logic with unit tests: `fade`, `sentences` (`Intl.Segmenter` plus repairs for abbreviations, `…` and dialogue), `timer`, `markdown` (line-based parser for live styling, plus the per-word fade over it), `sessionFile` (the `.md`), `reminder` (the daily `.ics`), `decay` (seed stages, never deletes text), `seedsFile` (JSON export, import, merge by id), `telegram` (Bot API requests, validation, error classes), `outbox` (flush, never drops an item), `guard` (append-only reducer, ‘Di getto’ only).
- `src/archive.ts`: sends sessions to the linked Telegram bot through the outbox, one flush at a time.
- `src/screens/`: one component per screen. `Write.tsx` binds an invisible textarea with native listeners and draws the text, faded and with live Markdown styling (`components/Markdown.tsx`), in a separate `aria-hidden` view with a fake caret and drawn selection, as the prototype does. The sheet fills the window with no header; controls hide after the first keystroke (`quiet`) until the mouse nears the bottom edge or the page is tapped. TimeUp is a state inside `Write`.
- `src/App.tsx`: loads storage, then runs the state machine (`Recover` at launch when a draft exists; `Seeds` from `End`, returning to `End` with the session intact). The session text lives only in React state and the draft record.
- `src/storage/`: IndexedDB via `idb`, one `kv` store with three keys: `state` (next line, seeds, settings, flags), `draft` (the session in progress) and `outbox` (M5: sessions waiting for Telegram, deleted once sent). Migrates M0's localStorage on first load. The draft is deleted when the session reaches `End`.
- `src/platform/`: the `platform` seam: file saving, clipboard, share sheet, Telegram channel, wake lock, persistent storage, full screen.
- `src/pwa/install.ts`: install invitation logic (web only); `captureInstallPrompt()` runs at startup in `main.tsx`.
- Invitations on `End` (`components/`): at most one per screen, chosen in `App.tsx` from storage flags. The reminder after the first completed session, the install invitation after the next. Each is offered once.
- `src/i18n/strings.ts`: every UI string, `it` and `en`.
- `src/styles.css`: one stylesheet ported from the prototype, with the spec §8 tokens as CSS variables.

## What the app is

Undurable Words (subtitle *scripta volant*) is a local-first, offline PWA for writing. Its only job is to get the user from opening the app to typing in seconds. It has no backend, no accounts, no telemetry, no AI, and makes no network requests after the first load, except to `api.telegram.org` once the user has linked a bot (M5, opt-in).

## Invariants that shape the architecture

These come from the product principles (P1 to P7 in the spec). Each one is meant to be testable, so don't weaken any of them for convenience:

- **Opens straight onto the writing surface**, a blank sheet or the user's own next line: never example text, hints or options. No login, menu or onboarding before the first keystroke. The install invitation appears only on `End`, after the first completed session.
- **The timer starts on the first `input` event**, not on a button press. Remaining time is always computed from the stored `startedAt` and `durationSec` against the clock, never by counting ticks. Recompute on `visibilitychange` and on resume.
- **Editing** (spec §5). Ordinary sessions edit freely: paste, selection, caret movement, deleting anywhere, undo. The view draws the caret and selection and maps clicks and Up/Down/Home/End through its own layout. ‘Di getto’ sessions (M5) go forward only: caret at the end, no paste, nothing deleted. No spelling helper: tried and removed as too heavy (spec §11).
- **Session text is ephemeral.** Autosave as `draft` every 5 s and on `visibilitychange` and `pagehide`. Never discard a draft silently. When the user leaves `End`, delete the full text: only `nextLine` and at most one `Seed` persist. The one exception is the M5 outbox, which holds a sent session only until Telegram accepts it. The data model is in spec §7.
- **The only ways to keep the full text are copy, `.md` export, the system share sheet** (‘Invia’, shown only where Web Share exists) **and the linked Telegram bot** (M5), at any time in `Write` and on `End`. All are optional and never prompted. The copy puts the session text alone on the clipboard. It is built on the device from the in-memory session (file name and content layout in spec §4), with no network request and nothing added to storage.
- **No guilt mechanics.** No streaks, word targets or stored stats in v1.

## Structure to expect

- Linear screen state machine: `Write` → (`TimeUp`) → `NextLine` → `Seed` → `End` → `Write`, plus a draft-recovery entry that leads to `NextLine`.
- Pure, unit-testable functions: word fade opacity (`d < 30` gives 1, otherwise `max(0.14, 1 - (d-30)/70)`), sentence splitting with `Intl.Segmenter` (granularity `sentence`, locale from settings), timer remaining-time, the Markdown parser, and the `.md` builder (file name and content).
- Put platform features (notifications, storage persistence, wake lock, file saving for the `.md` download, clipboard copy) behind a thin `platform` interface, so a future Capacitor shell can implement them without platform code in the web build.
- All UI strings go in an i18n table: `it` is the default, `en` second. The canonical Italian copy is in spec §9. Use those exact strings.
- Visual tokens (light/dark), typography (self-hosted Jost) and the motion rules are in spec §8. Theme follows `prefers-color-scheme`, with a `data-theme` override. `prefers-reduced-motion` makes the dissolve instant.
- The 30 s length and "Simula domani" exist in dev builds only.

## Conventions

- Code, comments and docs are in English. User-facing copy is in the i18n table only.
- Roadmap milestones (M0 to M5) are in spec §10. Don't build features from later milestones (reminders, seed decay, seed export) unless asked.
