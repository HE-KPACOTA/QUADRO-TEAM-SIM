import { test, expect } from '@playwright/test';

const key = 'fpvsim.settings.v1';

async function shot(page, info, name) {
  const path = info.outputPath(name + '.png');
  await page.screenshot({ path, animations: 'disabled' });
  info.attachments.push({ name, path, contentType: 'image/png' });
}

test('Смена языка без перезагрузки и без перезаписи прежнего профиля', async ({ page }, info) => {
  const profile = {
    gamepadRC: { pitchInvert: true, extra: 7 }, gamepadStandard: { yawInvert: true },
    camera: { fpvFov: 115 }, mode: 'acro', quality: 'medium', custom: 'test',
  };
  await page.addInitScript(({ key, profile }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(profile));
    window.loads = Number(sessionStorage.loads || 0) + 1;
    sessionStorage.loads = String(window.loads);
  }, { key, profile });
  await page.goto('/');
  const lang = code => page.locator('#qm-language-' + code);
  const stored = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  await page.getByRole('button', { name: 'Настройки игры' }).click();
  await expect(lang('ru')).toBeChecked();
  await page.getByRole('radio', { name: 'Беларуская' }).check();
  await expect(page.locator('html')).toHaveAttribute('lang', 'be');
  await expect(page.locator('#qm-heading')).toHaveText('Налады гульні');
  await expect(page.locator('#qm-mode option:checked')).toHaveText('Акрабатыка');
  await expect(page.locator('#qm-quality option:checked')).toHaveText('Сярэдняя');
  await expect(page.locator('#qm-fov')).toHaveValue('115');
  await expect(page.locator('.qm-close')).toHaveAccessibleName('Закрыць');
  await expect(page.locator('#qm-save')).toHaveText('Налады захаваны');
  expect(await stored()).toEqual({ ...profile, language: 'be' });
  await shot(page, info, 'settings-be');
  await expect(page.locator('#qm-done')).toHaveAccessibleName('Гатова');
  await page.locator('#qm-done').click();
  await expect(page.locator('#btn-start')).toHaveAccessibleName('Палёт');
  await expect(page.locator('#qm-controls-btn')).toHaveAccessibleName('Налады кіравання');
  await expect(page.locator('#qm-options-btn')).toHaveAccessibleName('Налады гульні');
  await expect(page.locator('#btn-start')).toHaveText('Выбраць карту');
  await expect(page.locator('#pro-quick')).toContainText('Хуткі старт');
  await shot(page, info, 'menu-be');
  await page.locator('#qm-controls-btn').click();
  await expect(page.locator('#qm-inv-pitch')).toHaveAccessibleName('Інверсія тангажу');
  await expect(page.locator('#qm-inv-pitch')).toBeChecked();
  await page.locator('#qm-controls summary').click();
  await expect(page.locator('#qm-controls details')).toContainText('стрэлкі');
  await page.keyboard.press('Escape');
  await page.locator('#qm-options-btn').click();
  await lang('en').check();
  await expect(page.locator('#qm-heading')).toHaveText('Game settings');
  await expect(page.locator('#qm-mode')).toHaveValue('acro');
  expect(await stored()).toEqual({ ...profile, language: 'en' });
  expect(await page.evaluate(() => [window.loads, !!window.__sim])).toEqual([1, false]);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#btn-start')).toHaveAccessibleName('Fly');
  await expect(page.locator('#btn-start')).toHaveText('Choose map');
  await expect(page.locator('#pro-quick')).toContainText('Quick start');
  await shot(page, info, 'menu-en');
  await page.getByRole('button', { name: 'Game settings' }).click();
  await expect(lang('en')).toBeChecked();
  await lang('ru').check();
  await expect(page.locator('#qm-heading')).toHaveText('Настройки игры');
  await expect(page.locator('#qm-done')).toHaveAccessibleName('Готово');
  await page.locator('#qm-done').click();
  await expect(page.locator('#btn-start')).toHaveText('Выбрать карту');
  await expect(page.locator('#pro-quick')).toContainText('Быстрый старт');
});

test('Неверный код, запрет записи и узкий экран', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 680 });
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ language: 'xx' }));
    Storage.prototype.setItem = () => { throw new DOMException('Denied', 'SecurityError'); };
  }, key);
  await page.goto('/');
  await page.locator('#qm-options-btn').click();
  await expect(page.locator('#qm-language-ru')).toBeChecked();
  await page.locator('#qm-language-en').check();
  await expect(page.locator('#qm-save')).toContainText('Storage is unavailable');
  await expect(page.locator('#qm-done')).toHaveText('Done');
  expect(await page.locator('#qm-dialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.locator('#qm-done').click();
  await page.getByRole('button', { name: 'Controls' }).click();
  await expect(page.locator('#qm-device')).toContainText('No controller connected');
  await expect(page.locator('#qm-inv-roll')).toHaveAccessibleName('Invert roll');
});

test('Текстовые кнопки и обработка ошибки загрузки используют выбранный язык', async ({ page }) => {
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ language: 'be' }));
  }, key);
  await page.route(/\/dusk(?:-[^/?]+)?\.jpg(?:\?.*)?$/, route => route.abort());
  await page.goto('/');
  await expect(page.locator('#qm-board')).toHaveClass(/qm-no-art/);
  await expect(page.locator('#btn-start')).toHaveAccessibleName('Палёт');
  await page.locator('#btn-start').click();
  // Only the flight entry should fail. A venue import is recoverable in the picker.
  await page.locator('#qf-drift').click();
  await expect(page.locator('#qf-drift')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#qf-name')).toHaveText('Дрыфт');
  await expect(page.locator('#qf-spot')).toHaveText('Піт-лэйн · Боксы');
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
  let stop;
  const waiting = new Promise(resolve => { stop = resolve; });
  await page.route(/\/main(?:-[^/?]+)?\.js(?:\?.*)?$/, async route => { await waiting; await route.abort(); });
  try {
    await page.locator('#qf-start').click();
    await expect(page.locator('#qm-status')).toHaveText('Загрузка трасы…');
  } finally { stop(); }
  await expect(page.locator('#qm-status')).toContainText('Не ўдалося пачаць палёт');
  await expect(page.getByRole('button', { name: 'Абнавіць' })).toBeVisible();
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
});
