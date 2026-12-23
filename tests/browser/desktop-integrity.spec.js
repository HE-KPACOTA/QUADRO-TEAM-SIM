import { test, expect } from '@playwright/test';

// Exercise the existing DOM with the desktop UA. Native download policy,
// accelerators and signed packages require their own Electron tests.
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Electron/45.8.1 QuadroDesktop/1';
const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Electron/45.8.1 QuadroDesktop/1';

test.describe('Desktop · macOS', () => {
  test.use({ userAgent:mac });
  test('Заброшка → Ангар PRO → та же точка без повторного интро', async ({page}) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('quadro.intro.enabled.v1','1'));
    await page.reload();
    await expect(page.locator('#qa-skip')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('#btn-start').click();
    await page.locator('#qf-zabroshka').click();
    await page.locator('#qf-point').selectOption('basement');
    const card = page.locator('#qf-card');
    await expect(card).toContainText(/Подвал · Насосная/i);
    const site = await page.locator('#qf-point').inputValue();
    await page.locator('#fleet-hangar-pro').click();
    await expect(page).toHaveURL(/quadro-hangar-v8\.html$/);
    await page.locator('#quadro-h8 .h-back').click();
    await expect(page.locator('#qf-dialog[open]')).toBeVisible();
    await expect(card).toContainText(/Подвал · Насосная/i);
    await expect(page.locator('#qf-point')).toHaveValue(site);
    await expect(page.locator('#qa-intro')).toHaveCount(0);
    await page.locator('#qf-back').click();
    await expect(page.locator('#pro-quick')).toBeVisible();
    await page.reload();
    await expect(page.locator('#qa-skip')).toBeVisible();
  });
  test('Поиск сохраняет команды Finder без инструкций для разработчика', async ({page}) => {
    await page.goto('/');
    await page.keyboard.press('Meta+k');
    const search = page.locator('#pro-search section');
    await expect(search).toContainText('Finder');
    await expect(search).not.toContainText('npm run');
  });
});

test.describe('Desktop · Windows', () => {
  test.use({ userAgent:windows });
  test('Поиск и штатная ошибка при недоступном модуле', async ({page}) => {
    await page.route('**/__quadro_bf/status', route => route.fulfill({status:503,json:{ready:false}}));
    await page.goto('/');
    await page.keyboard.press('Control+k');
    const search = page.locator('#pro-search');
    await expect(search.locator('section > button')).toHaveCount(113);
    await expect(search.locator('section')).not.toContainText(/Finder|macOS|npm run|⌘/);
    await search.locator('input').fill('Windows F11');
    await expect(search.locator('section')).toContainText('Ctrl+,');
    await expect(search.locator('section')).toContainText('Проводнике');
    await expect(search.locator('section')).toContainText('Alt+F4');
    await page.keyboard.press('Escape');
    await page.locator('#btn-start').click();
    await expect(page.locator('#qf-status')).toContainText('перезапустите приложение');
    await expect(page.locator('#qf-start')).toBeDisabled();
  });
  test('Ошибка профиля понятна без инструментов разработки', async ({page}) => {
    await page.route('**/api/social/pilot', route => route.fulfill({ status:503,
      json:{ error:'Сбой. Запустите npm run dev.' } }));
    await page.goto('/');
    await page.locator('#quadro-pilot-button').click();
    const message = page.locator('#quadro-pilot-dialog .qOffline');
    await expect(message).toContainText('UNAVAILABLE · HTTP 503');
    await expect(message).not.toContainText(/npm|Node.js|Vite/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#quadro-pilot-dialog')).toBeHidden();
    await expect(page.locator('#pro-quick')).toBeVisible();
  });
  test('CSV комплектации и пайки используют экспорт', async ({page}) => {
    await page.goto('/');
    await page.locator('#btn-start').click();
    await page.locator('#fleet-workshop').click();
    await page.locator('#bar [data-act="bill"]').click();
    for (const [id, suffix] of [['#qb-csv','-BOM.csv'],['#qb-wire-csv','-wires.csv']]) {
      if (id==='#qb-wire-csv') await page.locator('#qb-wires summary').click();
      const pending = page.waitForEvent('download');
      await page.locator(id).click();
      const file = await pending;
      expect(file.suggestedFilename().endsWith(suffix)).toBe(true);
      expect(await file.failure()).toBeNull();
    }
  });
});
