import { expect, test, type Page } from '@playwright/test';

/** Everything the app keeps in IndexedDB, by key. */
async function readStore(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('undurable-words');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const out: Record<string, unknown> = {};
          const tx = db.transaction('kv');
          const store = tx.objectStore('kv');
          const cursor = store.openCursor();
          cursor.onsuccess = () => {
            const c = cursor.result;
            if (c) {
              out[String(c.key)] = c.value;
              c.continue();
            } else {
              db.close();
              resolve(out);
            }
          };
        };
      }),
  );
}

const page$ = (page: Page) => page.locator('textarea.input');

async function write(page: Page, text: string) {
  await page$(page).focus();
  await page.keyboard.type(text);
}

/** The controls are hidden while writing; the bottom edge brings them back. */
async function toEdge(page: Page) {
  const { height } = page.viewportSize()!;
  await page.mouse.move(100, 200);
  await page.mouse.move(120, height - 90);
}

async function finishWriting(page: Page) {
  await toEdge(page);
  await page.getByRole('button', { name: 'Ho finito' }).click();
}

/** Write, finish, skip the next line, keep nothing: lands on End. */
async function throughToEnd(page: Page, text: string, keep: number | null = null) {
  await write(page, text);
  await finishWriting(page);
  await page.getByRole('button', { name: 'Non lo so ancora' }).click();
  if (keep === null) await page.getByRole('button', { name: 'Non tenere niente' }).click();
  else {
    await page.locator('.seed').nth(keep).click();
    await page.getByRole('button', { name: 'Tieni questa' }).click();
  }
  await expect(page.getByRole('heading', { name: 'A domani.' })).toBeVisible({ timeout: 10_000 });
}

test('1. first run is a blank sheet, focused, with three quiet icons as the only controls', async ({ page }) => {
  await page.goto('/');
  await expect(page$(page)).toBeFocused();
  await expect(page.locator('.sheet.focus .caret')).toHaveCSS('opacity', '1');
  await expect(page.locator('.caret')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.view')).toHaveText('');
  await expect(page.locator('#root button:visible')).toHaveText(['', '', '']);
  await expect(page.getByRole('button', { name: "Che cos'è Undurable Words" })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Durata della sessione: 10 min' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Schermo intero' })).toBeVisible();
  expect((await page.locator('#root').innerText()).trim()).toBe('');
});

test('the "?" opens the about page over the sheet and closes back onto it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: "Che cos'è Undurable Words" }).click();
  const about = page.getByRole('dialog', { name: 'Undurable Words scripta volant' });
  await expect(about).toBeVisible();
  await expect(about).toContainText('Sbiadiscono sullo schermo, non si perdono.');
  await about.getByRole('button', { name: 'English' }).click();
  await expect(about).toContainText('They fade on screen; they are not lost.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect.poll(async () => ((await readStore(page)) as { state?: { settings: { locale: string } } }).state?.settings.locale).toBe('en');
  await about.getByRole('button', { name: 'Italiano' }).click();
  await expect(about).toContainText('Sbiadiscono sullo schermo, non si perdono.');
  await page.getByRole('button', { name: 'Torna al foglio' }).click();
  await expect(about).toBeHidden();
  await expect(page$(page)).toBeFocused();
  await page.getByRole('button', { name: "Che cos'è Undurable Words" }).click();
  await page.keyboard.press('Escape');
  await expect(about).toBeHidden();
  await expect(page$(page)).toBeFocused();
  await write(page, 'Via.');
  await expect(page.getByRole('button', { name: "Che cos'è Undurable Words" })).toHaveCount(0);
});

test('the stopwatch sets the session length, remembered, and hides once writing starts', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  const watch = page.locator('.duration .icon');
  await watch.click();
  await expect(page.locator('.duration-menu button')).toHaveText(['5 min', '10 min', '20 min', 'Senza limite']);
  await page.getByRole('button', { name: '5 min' }).click();
  await expect(page.locator('.duration-menu')).toHaveCount(0);
  await expect(page$(page)).toBeFocused();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Durata della sessione: 5 min' })).toBeVisible();
  await write(page, 'Breve.');
  await expect(watch).toHaveCount(0);
  await page.clock.fastForward(301_000);
  await expect(page.getByText('Tempo. Puoi fermarti qui.')).toBeVisible();
});

test('with no limit there is no time line and no time-up', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.locator('.duration .icon').click();
  await page.getByRole('button', { name: 'Senza limite' }).click();
  await write(page, 'Senza fretta.');
  await expect(page.locator('.bar.on')).toHaveCount(0);
  await page.clock.fastForward(3 * 3600_000);
  await expect(page.getByText('Tempo. Puoi fermarti qui.')).toHaveCount(0);
  await finishWriting(page);
  await expect(page.getByRole('heading', { name: 'Cosa succede subito dopo?' })).toBeVisible();
});

test('2. typing starts the timer and hides every control until the pointer nears the bottom edge', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.bar.on')).toHaveCount(0);
  await write(page, 'C');
  await expect(page.locator('.bar.on')).toHaveCount(1);
  await expect(page.locator('.controls')).toHaveCSS('opacity', '0');
  await page.mouse.move(100, 200);
  await page.mouse.move(120, 220);
  await expect(page.locator('.controls')).toHaveCSS('opacity', '0');
  await toEdge(page);
  await expect(page.locator('.controls')).toHaveCSS('opacity', '1');
  await expect(page.locator('.controls button')).toHaveText(['', 'Copia', 'Esporta (.md)', 'Ho finito']);
  await expect(page.locator('.controls .icon')).toHaveAccessibleName('Schermo intero');
  await page.mouse.move(120, 220);
  await expect(page.locator('.controls')).toHaveCSS('opacity', '0');
});

test('a tap brings the controls back', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 412, height: 800 } });
  const page = await context.newPage();
  await page.goto('http://localhost:4173/');
  await write(page, 'C');
  await expect(page.locator('.controls')).toHaveCSS('opacity', '0');
  await page.touchscreen.tap(200, 300);
  await expect(page.locator('.controls')).toHaveCSS('opacity', '1');
  await context.close();
});

test('the text can be copied and exported while writing', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await write(page, 'Prima riga.\nSeconda riga.');
  await toEdge(page);
  await page.getByRole('button', { name: 'Copia' }).click();
  await expect(page.getByRole('button', { name: 'Copiato' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Prima riga.\nSeconda riga.');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Esporta (.md)' }).click()]);
  const content = (await import('node:fs')).readFileSync(await download.path(), 'utf8');
  expect(content).toMatch(/^# Undurable Words · \d{4}-\d{2}-\d{2}\n\nPrima riga\.\nSeconda riga\.\n$/);
  await expect(page$(page)).toHaveValue('Prima riga.\nSeconda riga.');
});

test('a page emptied by deleting leaves no draft', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await write(page, 'Ciao');
  await page.clock.fastForward(6_000);
  await expect.poll(async () => Object.keys(await readStore(page))).toContain('draft');
  await page.keyboard.press('Control+Backspace');
  await page.clock.fastForward(6_000);
  await expect.poll(async () => Object.keys(await readStore(page))).not.toContain('draft');
});

test('full screen toggles and leaves the caret on the page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Schermo intero' }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(page$(page)).toBeFocused();
  await page.keyboard.type('Scrivo subito.');
  await expect(page$(page)).toHaveValue('Scrivo subito.');
  await toEdge(page);
  await page.getByRole('button', { name: 'Esci da schermo intero' }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(false);
});

test('3. ordinary sessions edit freely: caret, click, selection, paste, undo', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await write(page, 'Ciao mondo');
  await page.keyboard.press('Home');
  await page.keyboard.type('Oh, ');
  await expect(page$(page)).toHaveValue('Oh, Ciao mondo');
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await expect(page$(page)).toHaveValue('Oh, Ciao mond');
  await page.keyboard.press('Control+Backspace');
  await expect(page$(page)).toHaveValue('Oh, Ciao ');
  await page.keyboard.type('mondo');

  // A click in the view puts the caret where the text is drawn.
  const at = await page.evaluate(() => {
    const t = document.querySelector('.view span')!;
    const walker = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
    const node = walker.nextNode()!;
    const r = document.createRange();
    r.setStart(node, 4);
    r.setEnd(node, 5);
    const b = r.getBoundingClientRect();
    return { x: b.left + 1, y: b.top + b.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await page.keyboard.type('bel ');
  await expect(page$(page)).toHaveValue('Oh, bel Ciao mondo');

  // Selection is drawn, and typing replaces it.
  await page.keyboard.press('Shift+Home');
  await expect(page.locator('.view .sel')).toHaveText('Oh, bel ');
  await page.keyboard.type('Sì, ');
  await expect(page$(page)).toHaveValue('Sì, Ciao mondo');

  await page.keyboard.press('Control+End');
  await page.evaluate(() => navigator.clipboard.writeText(' incollato'));
  await page.keyboard.press('Control+V');
  await expect(page$(page)).toHaveValue('Sì, Ciao mondo incollato');
  await page.keyboard.press('Control+Z');
  await expect(page$(page)).toHaveValue('Sì, Ciao mondo');
});

test('4. time-up, then 5 more minutes', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await write(page, 'Una frase.');
  await page.clock.fastForward(601_000);
  await expect(page.getByText('Tempo. Puoi fermarti qui.')).toBeVisible();
  await page.getByRole('button', { name: 'Ancora 5 minuti' }).click();
  await expect(page.getByText('Tempo. Puoi fermarti qui.')).toHaveCount(0);
  await page.clock.fastForward(301_000);
  await expect(page.getByText('Tempo. Puoi fermarti qui.')).toBeVisible();
});

test('5. NextLine falls back to the last sentence', async ({ page }) => {
  await page.goto('/');
  await throughToEnd(page, 'La cucina è fredda. Il caffè non è pronto.');
  await expect(page.locator('.card.next q')).toHaveText('Il caffè non è pronto.');
});

test('6. after Seed and End, storage holds only nextLine and the kept seed', async ({ page }) => {
  await page.goto('/');
  await throughToEnd(page, 'Prima frase. Seconda frase. Terza frase.', 1);
  await expect.poll(async () => Object.keys(await readStore(page))).toEqual(['state']);
  const { state } = (await readStore(page)) as { state: { nextLine: string; seeds: { text: string }[] } };
  expect(state.nextLine).toBe('Terza frase.');
  expect(state.seeds.map((s) => s.text)).toEqual(['Seconda frase.']);
  expect(JSON.stringify(state)).not.toContain('Prima frase.');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('7. End downloads the .md and copies the text, without network', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await throughToEnd(page, 'Prima frase.\nSeconda frase.');

  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Scarica il testo/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^undurable-words-\d{4}-\d{2}-\d{2}-\d{4}\.md$/);
  const path = await download.path();
  const content = (await import('node:fs')).readFileSync(path, 'utf8');
  expect(content).toContain('Prima frase.\nSeconda frase.');
  expect(content).toContain('**Domani riparti da qui:** Seconda frase.');

  await page.getByRole('button', { name: 'Copia il testo' }).click();
  await expect(page.getByRole('button', { name: 'Copiato' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Prima frase.\nSeconda frase.');
  expect(requests.filter((u) => !u.startsWith('blob:'))).toEqual([]);
});

test('"Invia" hands the .md to the system share sheet, without network', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { shared: { name: string; text: string }[] };
    w.shared = [];
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        for (const f of data.files ?? []) w.shared.push({ name: f.name, text: await f.text() });
      },
    });
  });
  await page.goto('/');
  await throughToEnd(page, 'Prima frase.\nSeconda frase.');
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.getByRole('button', { name: 'Invia il testo' }).click();
  await expect(page.getByRole('button', { name: 'Inviato' })).toBeVisible();
  const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; text: string }[] }).shared);
  expect(shared).toHaveLength(1);
  expect(shared[0].name).toMatch(/^undurable-words-.*\.md$/);
  expect(shared[0].text).toContain('Prima frase.\nSeconda frase.');
  expect(requests).toEqual([]);
});

test('8. reload mid-session recovers the draft', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await write(page, 'Non voglio perdere questa frase.');
  await page.clock.fastForward(6_000); // one autosave
  await expect.poll(async () => Object.keys(await readStore(page))).toContain('draft');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hai una sessione interrotta' })).toBeVisible();
  await page.getByRole('button', { name: 'Chiudi la sessione' }).click();
  await expect(page.getByRole('heading', { name: 'Cosa succede subito dopo?' })).toBeVisible();
  await page.getByRole('button', { name: 'Non lo so ancora' }).click();
  await expect(page.locator('.seed')).toHaveText(['Non voglio perdere questa frase.']);
});

test('9. offline load works', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page$(page)).toBeFocused();
});

test.describe('10. reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('makes the dissolve instant', async ({ page }) => {
    await page.goto('/');
    await write(page, 'Uno. Due. Tre.');
    await finishWriting(page);
    await page.getByRole('button', { name: 'Non lo so ancora' }).click();
    await page.locator('.seed').first().click();
    await page.getByRole('button', { name: 'Tieni questa' }).click();
    await expect(page.getByRole('heading', { name: 'A domani.' })).toBeVisible({ timeout: 300 });
  });
});

test.describe('install invitation (iOS)', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });

  test('shows once, after the second completed session, with manual steps', async ({ page }) => {
    await page.goto('/');
    await throughToEnd(page, 'Prima sessione.');
    const invite = page.getByRole('complementary', { name: 'Installa l’app' });
    await expect(page.getByRole('complementary', { name: 'Promemoria' })).toBeVisible();
    await expect(invite).toHaveCount(0);
    await page.getByRole('button', { name: /Fatto|Simula domani/ }).click();

    await throughToEnd(page, 'Seconda sessione.');
    await expect(invite).toBeVisible();
    await invite.getByRole('button', { name: 'Aggiungi alla Home' }).click();
    await expect(invite.getByText('Tocca Condividi, poi «Aggiungi alla schermata Home».')).toBeVisible();

    await page.getByRole('button', { name: /Fatto|Simula domani/ }).click();
    await throughToEnd(page, 'Terza sessione.');
    await expect(invite).toHaveCount(0);
  });
});

test('M0 data in localStorage moves to IndexedDB', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('undurable-words:v1', JSON.stringify({ nextLine: 'Riga da M0.', seeds: [] }));
  });
  await page.goto('/');
  await expect(page$(page)).toHaveValue('Riga da M0. ');
  expect(await page.evaluate(() => localStorage.getItem('undurable-words:v1'))).toBeNull();
  await page.reload();
  await expect(page$(page)).toHaveValue('Riga da M0. ');
});

test('live Markdown styles headings, emphasis, lists and quotes without changing the text', async ({ page }) => {
  await page.goto('/');
  const text = '# Titolo\nUn **caffè** *caldo*.\n- voce\n> detto';
  await write(page, text);
  await expect(page$(page)).toHaveValue(text);
  const view = page.locator('.view');
  await expect(view.locator('.ln-h1')).toHaveText('# Titolo');
  await expect(view.locator('.md-b:not(.md-mark)')).toHaveText('caffè');
  await expect(view.locator('.md-i:not(.md-mark)')).toHaveText('caldo');
  await expect(view.locator('.ln-ul')).toHaveText('- voce');
  await expect(view.locator('.ln-quote')).toHaveText('> detto');
  await page.screenshot({ path: test.info().outputPath('markdown.png') });
});

test('M2: the first End offers a daily reminder as a calendar event, once', async ({ page }) => {
  await page.goto('/');
  await throughToEnd(page, 'Una frase.');
  const reminder = page.getByRole('complementary', { name: 'Promemoria' });
  await expect(reminder).toBeVisible();
  await reminder.getByLabel('Ora').fill('07:45');
  const [download] = await Promise.all([page.waitForEvent('download'), reminder.getByRole('button', { name: 'Aggiungi al calendario' }).click()]);
  expect(download.suggestedFilename()).toBe('undurable-words-promemoria.ics');
  const ics = (await import('node:fs')).readFileSync(await download.path(), 'utf8');
  expect(ics).toMatch(/DTSTART:\d{8}T074500\r\n/);
  expect(ics).toContain('RRULE:FREQ=DAILY\r\n');
  expect(ics).toContain('URL:http://localhost:4173/\r\n');
  await expect(reminder).toContainText('alle 07:45');

  await expect
    .poll(async () => ((await readStore(page)) as { state?: { settings: { reminderTime?: string } } }).state?.settings.reminderTime)
    .toBe('07:45');

  await page.getByRole('button', { name: /Fatto|Simula domani/ }).click();
  await throughToEnd(page, 'Un’altra frase.');
  await expect(reminder).toHaveCount(0);
});

const DAY = 86_400_000;
const SEED_TEXT = 'Marta apre il cassetto, e trova un biglietto scritto a mano.';

test('M3: Seeds opens from End, re-reads, and restarts from a seed', async ({ page }) => {
  await page.goto('/');
  await throughToEnd(page, `${SEED_TEXT} Poi esce.`, 0);
  await page.getByRole('button', { name: 'Semi' }).click();
  const item = page.locator('.seed-item');
  await expect(item).toHaveCount(1);
  await expect(item.locator('.seed-text')).toHaveText(SEED_TEXT);

  // Back from Seeds returns to End with the session still there.
  await page.getByRole('button', { name: 'Torna indietro' }).click();
  await expect(page.getByRole('heading', { name: 'A domani.' })).toBeVisible();

  await page.getByRole('button', { name: 'Semi' }).click();
  await item.click();
  await page.getByRole('button', { name: 'Riparti da qui' }).click();
  // The seed opens the next session's text, as ordinary words.
  await expect(page$(page)).toHaveValue(`${SEED_TEXT} `);
  await expect(page.locator('.scaf')).toHaveCount(0);
});

test('the next line opens the text, and can be deleted', async ({ page }) => {
  await page.goto('/');
  await throughToEnd(page, 'Prima sessione.');
  await page.getByRole('button', { name: /Fatto|Simula domani/ }).click();
  const ta = page$(page);
  await expect(ta).toHaveValue('Prima sessione. ');
  await expect(ta).toBeFocused();
  // Left as it was opened, the page holds nothing to keep.
  await page.waitForTimeout(5_500);
  expect(Object.keys(await readStore(page))).not.toContain('draft');
  // Deleting the line works like deleting any other words.
  for (let i = 0; i < 'Prima sessione. '.length; i++) await page.keyboard.press('Backspace');
  await expect(ta).toHaveValue('');
  await write(page, 'Tutto nuovo.');
  await expect(ta).toHaveValue('Tutto nuovo.');
  await expect(page.locator('.view')).toHaveText('Tutto nuovo.');
});

test('M3: opt-in decay shortens unvisited seeds, and reading renews them', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await throughToEnd(page, `${SEED_TEXT} Poi esce.`, 0);
  await page.getByRole('button', { name: 'Semi' }).click();
  const text = page.locator('.seed-item .seed-text');

  // Off by default: no decay even much later.
  await page.clock.setSystemTime(Date.now() + 30 * DAY);
  await page.getByRole('button', { name: 'Torna indietro' }).click();
  await page.getByRole('button', { name: 'Semi' }).click();
  await expect(text).toHaveText(SEED_TEXT);

  await page.getByLabel('Lascia sfumare i semi che non rileggi').check();
  await expect(text).toHaveText('cassetto · biglietto · scritto'); // 30 days unvisited

  await page.locator('.seed-item').click(); // reading renews
  await expect(text).toHaveText(SEED_TEXT);
  await page.locator('.seed-item').click();
  await expect(text).toHaveText(SEED_TEXT);

  const later = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(later + 8 * DAY);
  await page.getByRole('button', { name: 'Torna indietro' }).click();
  await page.getByRole('button', { name: 'Semi' }).click();
  await expect(text).toHaveText('Marta apre il cassetto…');
});

test('M4: seeds export to JSON and import on another device, merging by id', async ({ page, browser }) => {
  await page.goto('/');
  await throughToEnd(page, `${SEED_TEXT} Poi esce.`, 0);
  await page.getByRole('button', { name: 'Semi' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Esporta i semi (.json)' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^undurable-words-semi-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await download.path();
  const data = JSON.parse((await import('node:fs')).readFileSync(file, 'utf8'));
  expect(data.format).toBe('undurable-words/seeds');
  expect(data.seeds.map((s: { text: string }) => s.text)).toEqual([SEED_TEXT]);
  expect(JSON.stringify(data)).not.toContain('Poi esce');

  const other = await (await browser.newContext()).newPage();
  await other.goto('/');
  await throughToEnd(other, 'Un altro telefono.');
  await other.getByRole('button', { name: 'Semi' }).click();
  const input = other.locator('input[type=file]');
  await input.setInputFiles(file);
  await expect(other.getByRole('status').filter({ hasText: 'importato' })).toHaveText('1 seme importato.');
  await expect(other.locator('.seed-item .seed-text')).toHaveText(SEED_TEXT);
  await input.setInputFiles(file);
  await expect(other.getByText('Nessun seme nuovo nel file.')).toBeVisible();
  await expect(other.locator('.seed-item')).toHaveCount(1);
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
  await expect(other.getByText('Questo file non contiene semi di Undurable Words.')).toBeVisible();
});

const TOKEN = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';

/** Links a (mocked) Telegram bot from the Semi page, then goes back to End. */
async function linkTelegram(page: Page) {
  await page.getByRole('button', { name: 'Semi' }).click();
  await page.getByLabel('Token del bot').fill(TOKEN);
  await page.getByLabel(/Chat o canale/).fill('-1001234567890');
  await page.getByRole('button', { name: 'Collega' }).click();
  await expect(page.getByText('Collegato a -1001234567890.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Torna indietro' }).click();
}

test('M5: a linked Telegram bot receives the session as a .md document', async ({ page }) => {
  const calls: { url: string; body: string }[] = [];
  await page.route('https://api.telegram.org/**', async (route) => {
    calls.push({ url: route.request().url(), body: route.request().postDataBuffer()?.toString('utf8') ?? '' });
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"result":{}}', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/');
  await throughToEnd(page, 'Prima frase.\nSeconda frase.');
  await linkTelegram(page);
  expect(calls.map((c) => c.url)).toEqual([`https://api.telegram.org/bot${TOKEN}/sendMessage`]);

  await page.getByRole('button', { name: 'Invia a Telegram' }).click();
  await expect(page.getByRole('button', { name: 'Inviato a Telegram' })).toBeVisible();
  const doc = calls[1];
  expect(doc.url).toBe(`https://api.telegram.org/bot${TOKEN}/sendDocument`);
  expect(doc.body).toContain('-1001234567890');
  expect(doc.body).toMatch(/filename="undurable-words-.*\.md"/);
  expect(doc.body).toContain('Prima frase.\nSeconda frase.');
  expect(Object.keys(await readStore(page))).not.toContain('outbox');
});

test('M5: offline, the session waits in the outbox and goes when back online', async ({ page }) => {
  let online = true;
  const docs: string[] = [];
  await page.route('https://api.telegram.org/**', async (route) => {
    if (!online) return route.abort('internetdisconnected');
    if (route.request().url().endsWith('/sendDocument')) docs.push(route.request().postDataBuffer()?.toString('utf8') ?? '');
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/');
  await throughToEnd(page, 'Una frase da non perdere.');
  await linkTelegram(page);

  online = false;
  await page.getByRole('button', { name: 'Invia a Telegram' }).click();
  await expect(page.getByRole('button', { name: 'Partirà appena torni online' })).toBeVisible();
  const store = (await readStore(page)) as { outbox: { file: { content: string } }[] };
  expect(store.outbox).toHaveLength(1);
  expect(store.outbox[0].file.content).toContain('Una frase da non perdere.');

  online = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(async () => Object.keys(await readStore(page))).not.toContain('outbox');
  expect(docs).toHaveLength(1);
  expect(docs[0]).toContain('Una frase da non perdere.');
});

test('M5: a refused token is not linked', async ({ page }) => {
  await page.route('https://api.telegram.org/**', (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{"ok":false}', headers: { 'access-control-allow-origin': '*' } }),
  );
  await page.goto('/');
  await throughToEnd(page, 'Prima frase.');
  await page.getByRole('button', { name: 'Semi' }).click();
  await page.getByLabel('Token del bot').fill(TOKEN);
  await page.getByLabel(/Chat o canale/).fill('@mio_archivio');
  await page.getByRole('button', { name: 'Collega' }).click();
  await expect(page.getByText(/Telegram non ha accettato/)).toBeVisible();
  const { state } = (await readStore(page)) as { state: { settings: { telegram?: unknown } } };
  expect(state.settings.telegram).toBeUndefined();
});

test('M5: "Di getto" refuses deleting, has no TimeUp and sends the text at time-up', async ({ page }) => {
  const docs: string[] = [];
  await page.route('https://api.telegram.org/**', async (route) => {
    if (route.request().url().endsWith('/sendDocument')) docs.push(route.request().postDataBuffer()?.toString('utf8') ?? '');
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}', headers: { 'access-control-allow-origin': '*' } });
  });
  await page.clock.install();
  await page.goto('/');
  // Without a linked bot there is no "Di getto".
  await expect(page.getByRole('button', { name: /^Di getto/ })).toHaveCount(0);
  await throughToEnd(page, 'Prima frase.');
  await linkTelegram(page);
  await page.getByRole('button', { name: 'Fatto' }).click();

  const toggle = page.getByRole('button', { name: /^Di getto/ });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await write(page, 'Avanti');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Control+Backspace');
  await expect(page$(page)).toHaveValue('Avanti');
  await expect(page.getByText('Di getto: si va solo avanti.')).toBeVisible();
  await page.keyboard.press('Home');
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'INCOLLATO');
    document.querySelector('textarea')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.toast.on')).toHaveText('Qui si scrive, non si incolla.');
  await page.keyboard.type(' sempre.');
  await toEdge(page);
  await expect(page.getByRole('button', { name: 'Copia' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ho finito' })).toBeVisible();

  await page.clock.fastForward(601_000);
  await expect(page.getByText('Tempo. Puoi fermarti qui.')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Cosa succede subito dopo?' })).toBeVisible();
  await expect.poll(() => docs.length).toBe(1);
  expect(docs[0]).toContain('Avanti sempre.');
  await page.getByRole('button', { name: 'Non lo so ancora' }).click();
  await page.getByRole('button', { name: 'Non tenere niente' }).click();
  await expect(page.getByText('Il testo è partito per Telegram.')).toBeVisible({ timeout: 10_000 });
  const { state } = (await readStore(page)) as { state: { settings: { getto?: boolean } } };
  expect(state.settings.getto).toBe(true);
});
