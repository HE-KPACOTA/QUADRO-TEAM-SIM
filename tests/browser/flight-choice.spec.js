import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';
import { generate, sprint } from '../../map-editor/src/model.js';

const load = (page, map) => page.locator('#qf-file').setInputFiles({
  name: 'local.quadro.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(map)),
});

test('Карта с компьютера · смена трассы, повреждённый файл и выход по Esc', async ({ page }) => {
  await page.goto('/');
  await page.locator('#btn-start').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('span#qf-fc')).toHaveText('Betaflight SITL');
  await load(page,sprint('Учебный спринт'));
  await expect(page.locator('#qf-msg')).toHaveText('Чекпоинтов на трассе · 2');
  await expect(page.locator('#qf-preview')).toBeVisible();
  await page.locator('#qf-race').click();
  await expect(page.locator('#qf-start')).toHaveText('Начать гонку');
  await load(page, { format: 'quadro.map', version: 1 });
  await expect(page.locator('#qf-msg')).toContainText('Не удалось прочитать карту');
  await expect(page.locator('#qf-start')).toBeDisabled();
  await expect(page.locator('#qf-preview')).toBeHidden();
  await load(page, generate('flat', 'Поляна'));
  await expect(page.locator('#qf-name')).toHaveText('Поляна');
  await expect(page.locator('#qf-source')).toHaveText('local.quadro.json');
  await expect(page.locator('#qf-msg')).toHaveText('Эта карта только для свободного полёта.');
  await expect(page.locator('#qf-race')).toBeDisabled();
  await expect(page.locator('#qf-free')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#qf-start')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#qf-dialog')).toBeHidden();
  await expect(page.locator('#btn-start')).toBeFocused();
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
});

test('Неполная трасса на узком экране · смена языка без перезагрузки', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 680 });
  await page.goto('/');
  const map = sprint('Без чекпоинтов');
  map.race.points = [];
  for (const [lang, text] of [['be', 'Гэта карта толькі для свабоднага палёту.'], ['en', 'This map is for free flight only.']]) {
    await page.locator('#qm-options-btn').click();
    await page.locator('#qm-language-' + lang).check();
    await page.locator('#qm-done').click();
    await page.locator('#btn-start').click();
    await load(page, map);
    await expect(page.locator('#qf-name')).toHaveText(map.name);
    await expect(page.locator('#qf-msg')).toHaveText(text);
    await expect(page.locator('#qf-race')).toBeDisabled();
    expect(await page.locator('#qf-dialog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
    await page.locator('#qf-start').click({ trial: true });
    await page.locator('#qf-back').click();
  }
});

test('Свободный полёт на своей трассе · музыка меню и паузы, громкость после перезагрузки', async ({ page }) => {
  await page.goto('/');
  const player = page.locator('#qm-music-track');
  const playing = () => player.evaluate(a => !a.paused && a.loop && a.volume > 0 && a.currentTime > 0);
  const quiet = () => player.evaluate(a => a.paused && a.volume === 0);
  await expect(player).toHaveJSProperty('paused', true);
  await page.locator('#qm-options-btn').click();
  await expect.poll(playing).toBe(true);
  await expect(player).toHaveAttribute('src', /Contour-Lines.*\.mp3/i);
  await page.locator('#qa-track').selectOption('slipstream');
  await expect(player).toHaveAttribute('src', /Slipstream.*\.wav/i);
  await expect.poll(playing).toBe(true);
  await page.locator('#qm-audio').uncheck();
  await page.locator('#qm-quality').selectOption('low');
  await page.locator('#qm-music-volume').press('ArrowRight');
  await page.locator('#qm-done').click();
  await page.locator('#btn-start').click();
  const map = sprint('Моя трасса');
  await load(page, map);
  await expect(page.locator('#qf-name')).toHaveText(map.name);
  await page.locator('#qf-race').click();
  await page.locator('#qf-free').click();
  await expect.poll(playing).toBe(true);
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await page.locator('#qf-start').click();
  await waitForFc(page);
  expect(await page.evaluate(() => window.__sim.world.doc.name)).toBe(map.name);
  expect(await page.evaluate(() => window.__sim.quad.pos.z)).toBeCloseTo(map.list[0].z, 2);
  expect(await page.evaluate(() => window.__sim.timer)).toBeNull();
  await expect(page.locator('#raceHud')).toBeHidden();
  await expect.poll(quiet).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(playing).toBe(true);
  await expect(page.locator('#pause-music-volume')).toHaveValue('19');
  await page.locator('#pause-music-enable').uncheck();
  await expect.poll(quiet).toBe(true);
  await page.locator('#pause-music-enable').check();
  await expect.poll(playing).toBe(true);
  await page.locator('#btn-resume').click();
  await expect.poll(quiet).toBe(true);
  await page.reload();
  await page.locator('#qm-options-btn').click();
  await expect(page.locator('#qm-music-enable')).toBeChecked();
  await expect(page.locator('#qm-music-volume')).toHaveValue('19');
  await expect(page.locator('#qm-audio')).not.toBeChecked();
});
