import { test, expect } from '@playwright/test';

const key = 'fpvsim.settings.v1';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.qmErrors = [];
    window.qmAudioCount = 0;
    window.qmWebGLCount = 0;
    const OriginalAudio = window.AudioContext;
    window.AudioContext = class extends OriginalAudio {
      constructor(...args) {
        super(...args);
        window.qmAudioCount++;
      }
    };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      if (type.startsWith('webgl')) window.qmWebGLCount++;
      return getContext.call(this, type, ...args);
    };
    window.addEventListener('error', event => window.qmErrors.push(event.message));
    window.addEventListener('unhandledrejection', event => window.qmErrors.push(String(event.reason)));
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.fakeRC ?? null] });
  });
  await page.goto('/');
  await page.locator('#qm-art').evaluate(img => img.decode());
});

test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => window.qmErrors)).toEqual([]);
  expect(await page.evaluate(() => [window.qmAudioCount, window.qmWebGLCount])).toEqual([0, 0]);
});

async function shot(page, info, name) {
  const path = info.outputPath(name + '.png');
  const buffer = await page.screenshot({ path, animations: 'disabled' });
  info.attachments.push({ name, path, contentType: 'image/png' });
  return buffer;
}

const homeActions = [
  '#pro-quick', '#btn-start', '#qm-controls-btn', '#qm-options-btn',
  '#qm-board .tiles [data-pro-go=tracks]', '#qm-board .tiles [data-pro-go=garage]',
  '#qm-board .tiles [data-pro-go=lab]', '#qm-map-editor',
];

async function expectHome(page) {
  for (const selector of homeActions) {
    const item = page.locator(selector);
    await expect(item).toBeVisible();
    await expect(item).toBeEnabled();
    await expect(item).toHaveAccessibleName(/\S/);
  }
  await expect(page.locator('#qm-board .pro-tabs [aria-current=page]')).toHaveAttribute('data-pro-go', 'home');
}

test('Главная 1672×941 · карта, модель, навигация, фоновое изображение и ссылка на редактор', async ({ page }, info) => {
  await page.setViewportSize({ width: 1672, height: 941 });
  await expect(page).toHaveTitle('QUADRO.TEAM SIM');
  await expectHome(page);
  for (const id of ['view', 'hud', 'menu', 'qm-dialog', 'qm-status']) {
    await expect(page.locator('#' + id)).toBeHidden();
  }
  for (const code of ['KeyP', 'KeyM', 'Escape', 'KeyR', 'KeyC']) await page.keyboard.press(code);
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
  const art = page.locator('#qm-art');
  await expect(art).toBeVisible();
  expect(await art.evaluate(img => img.naturalWidth > 0 && img.naturalHeight > 0 &&
    new URL(img.currentSrc).origin === location.origin)).toBe(true);
  await expect(page.locator('#qm-board [data-home-text=map]')).toHaveText(/Лужники/);
  await expect(page.locator('#qm-board .heroName strong')).toHaveText(/TYPE-R/);
  await expect(page.locator('#btn-start')).toContainText('Выбрать карту');
  await expect(page.locator('#pro-quick')).toContainText('Быстрый старт');
  const link = page.getByRole('link', { name: /Редактор карт/i });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', './map-editor/index.html');
  await link.click({ trial: true });
  const result = await page.request.get('/map-editor/index.html');
  expect(result.ok()).toBe(true);
  expect(await result.text()).not.toContain('id="qm-board"');
  await page.mouse.move(1, 1);
  const menu = await shot(page, info, 'quadro-home');
  const noEditor = await page.screenshot({
    animations: 'disabled', style: '#qm-map-editor { visibility: hidden !important; }',
  });
  expect(menu.equals(noEditor), 'Ссылка должна быть видна на стартовом экране').toBe(false);
  const noBackdrop = await page.screenshot({
    animations: 'disabled', style: '#qm-art { visibility: hidden !important; }',
  });
  expect(menu.equals(noBackdrop), 'Фоновое изображение должно быть видно').toBe(false);
});

test('Главная · активные области следуют за кнопками при изменении окна', async ({ page }) => {
  for (const [width, height] of [[2047, 1034], [1440, 900], [1280, 720], [1024, 640], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await expectHome(page);
    for (const selector of homeActions) {
      const button = page.locator(selector);
      await button.click({ trial: true });
      // Test both edges and the centre. Icons and child labels are valid hit targets.
      const hits = await button.evaluate(node => {
        const { left, top, width, height } = node.getBoundingClientRect();
        return [.14, .5, .86].map(x =>
          document.elementFromPoint(left + width * x, top + height / 2)?.closest('button,a') === node);
      });
      expect(hits, selector + ' at ' + width).toEqual([true, true, true]);
    }
    await page.mouse.click(1, 1);
    await expect(page.locator('#qm-dialog')).toBeHidden();
    await expect(page.locator('#qm-status')).toBeHidden();
    await expect(page.locator('#qf-dialog')).toBeHidden();
  }
});

test('Прямая реакция на подключение RC, инверсия и выход по Esc', async ({ page }, info) => {
  // The number and order of actions vary with the installed menu extensions.
  // Allow a full tab cycle including the browser chrome, then retrace if needed.
  const limit = await page.locator('a[href],button,input,select,textarea,[tabindex]').count() + 2;
  const missing = new Set(['btn-start', 'qm-controls-btn']);
  const focused = () => page.evaluate(() => document.activeElement?.id);
  for (let i = 0; i < limit && missing.size; ++i) {
    await page.keyboard.press('Tab');
    missing.delete(await focused());
  }
  expect([...missing], 'Кнопки, недостижимые по Tab').toEqual([]);
  for (let i = 0; i < limit && await focused() !== 'qm-controls-btn'; ++i) {
    await page.keyboard.press('Shift+Tab');
  }
  await expect(page.locator('#qm-controls-btn')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#qm-controls')).toBeVisible();
  await expect(page.locator('#qm-device')).toContainText('не подключён');
  await page.evaluate(() => {
    window.fakeRC = { id: 'TX16S · тест', connected: true, mapping: '',
      axes: [1, 0, -1, 0, 1, 1], buttons: [] };
  });
  await expect(page.locator('#qm-device')).toContainText('TX16S');
  await expect(page.locator('.qm-number').first()).toHaveText('100%');
  await page.locator('#qm-inv-roll').check();
  await expect(page.locator('.qm-number').first()).toHaveText('-100%');
  await shot(page, info, 'quadro-controls');
  await page.evaluate(() => { window.fakeRC = null; });
  await expect(page.locator('#qm-device')).toContainText('не подключён');
  await expect(page.locator('.qm-number').first()).toHaveText('—');
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
  await page.keyboard.press('Escape');
  await expect(page.locator('#qm-dialog')).toBeHidden();
  await expect(page.locator('#qm-controls-btn')).toBeFocused();
  await page.reload();
  await page.locator('#qm-controls-btn').click();
  await expect(page.locator('#qm-inv-roll')).toBeChecked();
  const stored = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  expect(stored.gamepadStandard.rollInvert).toBe(false);
});

test('Настройки игры сохраняются вместе со старым профилем без старта', async ({ page }, info) => {
  await page.evaluate(k => localStorage.setItem(k, JSON.stringify({
    gamepadRC: { pitchInvert: true }, rates: { yaw: { expo: 0.41 } },
  })), key);
  await page.reload();
  await page.getByRole('button', { name: 'Настройки игры' }).click();
  await page.locator('#qm-mode').selectOption('acro');
  await page.locator('#qm-quality').selectOption('low');
  await page.locator('#qm-audio').uncheck();
  await page.locator('#qm-tilt').focus();
  await page.keyboard.press('ArrowRight');
  await shot(page, info, 'quadro-settings');
  await page.locator('#qm-done').click();
  await expect(page.locator('#qm-options-btn')).toBeFocused();
  await page.reload();
  await page.locator('#qm-options-btn').click();
  await expect(page.locator('#qm-mode')).toHaveValue('acro');
  await expect(page.locator('#qm-quality')).toHaveValue('low');
  await expect(page.locator('#qm-tilt')).toHaveValue('26');
  await expect(page.locator('#qm-audio')).not.toBeChecked();
  const stored = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  expect(stored.rates.yaw.expo).toBe(0.41);
  expect(stored.gamepadRC.pitchInvert).toBe(true);
  await page.getByRole('button', { name: 'Закрыть' }).click();
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
});

test('Если файл изображения недоступен, доступны текстовые кнопки', async ({ page }) => {
  const backdrop = await page.locator('#qm-art').evaluate(img => img.currentSrc);
  await page.route(backdrop, route => route.abort());
  await page.reload();
  await expect(page.locator('#qm-board')).toHaveClass(/qm-no-art/);
  await expectHome(page);
  await page.locator('#qm-options-btn').click();
  await expect(page.locator('#qm-options')).toBeVisible();
});
