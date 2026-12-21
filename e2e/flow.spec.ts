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

/** Write, finish, skip the next line, keep nothing: lands on End. */
async function throughToEnd(page: Page, text: string, keep: number | null = null) {
  await write(page, text);
  await page.getByRole('button', { name: 'Ho finito' }).click();
  await page.getByRole('button', { name: 'Non lo so ancora' }).click();
  if (keep === null) await page.getByRole('button', { name: 'Non tenere niente' }).click();
  else {
    await page.locator('.seed').nth(keep).click();
    await page.getByRole('button', { name: 'Tieni questa' }).click();
  }
  await expect(page.getByRole('heading', { name: 'A domani.' })).toBeVisible({ timeout: 10_000 });
}

test('1. first run shows the example line', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.label')).toHaveText('Riga di esempio. Dopo la prima sessione qui comparirà la tua.');
  await expect(page.locator('.scaf')).toHaveText(/^Marta apre il cassetto/);
});

test('2. typing starts the timer and hides the chips', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.bar.on')).toHaveCount(0);
  await write(page, 'C');
  await expect(page.locator('.bar.on')).toHaveCount(1);
  await expect(page.locator('.chips')).toHaveCSS('opacity', '0');
  await expect(page.getByRole('button', { name: 'Ho finito' })).toBeVisible();
});

test('3. backspace and paste are blocked with a toast', async ({ page }) => {
  await page.goto('/');
  await write(page, 'Ciao mondo');
  await page.keyboard.press('Backspace');
  await expect(page.locator('.toast.on')).toHaveText('Qui non si cancella. Vai avanti.');
  await expect(page$(page)).toHaveValue('Ciao mondo');

  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'INCOLLATO');
    document.querySelector('textarea')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.toast.on')).toHaveText('Qui si scrive, non si incolla.');
  await expect(page$(page)).toHaveValue('Ciao mondo');
});

test('4. time-up, then 5 more minutes', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: '2 min · oggi poco' }).click();
  await write(page, 'Una frase.');
  await page.clock.fastForward(121_000);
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
  await expect(page.locator('.mark')).toHaveText('Undurable Words');
  await expect(page$(page)).toBeAttached();
});

test.describe('10. reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('makes the dissolve instant', async ({ page }) => {
    await page.goto('/');
    await write(page, 'Uno. Due. Tre.');
    await page.getByRole('button', { name: 'Ho finito' }).click();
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
  await expect(page.locator('.label')).toHaveText('Ieri ti sei fermato qui');
  await expect(page.locator('.scaf')).toHaveText('Riga da M0.');
  expect(await page.evaluate(() => localStorage.getItem('undurable-words:v1'))).toBeNull();
  await page.reload();
  await expect(page.locator('.scaf')).toHaveText('Riga da M0.');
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
  // A heading in the first line starts on its own line, after the scaffold.
  expect(await view.evaluate((v) => v.textContent)).toMatch(/calligrafia\.\n# Titolo/);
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

test('M3: Seeds opens from Write and End, re-reads, and restarts from a seed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Semi' }).click();
  await expect(page.getByText('Ancora nessun seme.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Torna indietro' }).click();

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
  await expect(page.locator('.scaf')).toHaveText(SEED_TEXT);
  await expect(page.getByRole('button', { name: 'Semi' })).toBeVisible();
  await write(page, 'A');
  await expect(page.getByRole('button', { name: 'Semi' })).toHaveCount(0);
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
