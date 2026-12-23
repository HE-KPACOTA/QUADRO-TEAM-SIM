import { sprint } from '../../map-editor/src/model.js';
import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

const key = 'quadro.fleet.v1';
const drone = (page, id) => page.locator('#fleet [data-drone="' + id + '"]');

test('Ангар · шесть фотографий, 3D и выход без запуска', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.locator('#btn-start').click();
  await expect(page.locator('span#qf-fc')).toHaveText('Betaflight SITL');
  await expect(page.locator('#qf-controller select, #qt-open')).toHaveCount(0);
  await expect(drone(page, 'type-r')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#fleet [data-drone]')).toHaveCount(6);
  const images = new Set(), names = new Set();
  const photo = page.locator('#fleet-photo');
  for (const id of ['void', 'solovey', 'type-r', 'moth26', 'pyro', 'vader']) {
    await drone(page, id).click();
    await expect(drone(page, id)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#fleet [data-drone][aria-pressed=true]')).toHaveCount(1);
    await expect(page.locator('#fleet-name')).toHaveText(/\S/);
    names.add(await page.locator('#fleet-name').innerText());
    await expect(photo).toBeVisible();
    images.add(await photo.evaluate(async img => {
      await img.decode();
      return img.currentSrc;
    }));
  }
  expect(images.size).toBe(6);
  expect(names.size).toBe(6);
  for (const url of images) expect(new URL(url).origin).toBe(new URL(page.url()).origin);
  await expect(page.locator('#fleet-canvas')).toBeHidden();
  await page.locator('#fleet-3d').click();
  const canvas = page.locator('#fleet-canvas');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('data-model','vader');
  await page.setViewportSize({width:820, height:710});
  await page.locator('#fleet-zoom').click();
  await expect(page.locator('#qf-start')).toBeHidden();
  for (const id of ['void','solovey','moth26','type-r','pyro']) {
    await drone(page,id).click();
    await expect(canvas).toHaveAttribute('data-model', id);
  }
  await canvas.press('ArrowLeft');
  await canvas.press('Home');
  await page.keyboard.press('Escape');
  await expect(page.locator('#qf-start')).toBeVisible();
  await page.locator('#fleet-zoom').click();
  await page.locator('#qf-back').click();
  await expect(drone(page,'pyro')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#qf-start')).toBeVisible();
  await page.locator('#fleet-photo-toggle').click();
  await expect(photo).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#qf-dialog')).toBeHidden();
  expect(await page.evaluate(k => [typeof window.__sim, localStorage.getItem(k)], key)).toEqual(['undefined', null]);
  expect(errors).toEqual([]);
});

test('Узкий экран · неизвестная модель и переключение языка', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 680 });
  await page.addInitScript(k => localStorage.setItem(k, 'unknown-drone'), key);
  await page.goto('/');
  const labels = [];
  for (const lang of ['be', 'en']) {
    await page.locator('#qm-options-btn').click();
    await page.locator('#qm-language-' + lang).check();
    await page.locator('#qm-done').click();
    await page.locator('#btn-start').click();
    await expect(drone(page, 'type-r')).toHaveAttribute('aria-pressed', 'true');
    labels.push(await page.locator('#fleet').innerText());
    expect(await page.locator('#qf-dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
    await page.locator('#qf-start').click({ trial: true });
    await page.locator('#qf-back').click();
  }
  expect(labels[0]).not.toEqual(labels[1]);
});

for (const [id, race] of [['moth26', false], ['pyro', true]]) {
  test('Выбранная модель в полёте · ' + (race ? 'гонка' : 'свободный полёт'), async ({ page }) => {
    await page.setViewportSize({ width: 840, height: 540 });
    await page.addInitScript(() => localStorage.setItem('fpvsim.settings.v1', JSON.stringify({ quality: 'low' })));
    await page.goto('/');
    await page.locator('#btn-start').click();
    if (race) {
      await page.locator('#qf-file').setInputFiles({
    name:'sprint.quadro.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(sprint('Спринт'))),
  });
      await page.locator('#qf-race').click();
    } else await page.locator('#qf-zabroshka').click();
    await drone(page, id).click();
    if (race) await expect(page.locator('#qf-source')).toHaveText('sprint.quadro.json');
    else await expect(page.locator('#qf-zabroshka')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator(race ? '#qf-race' : '#qf-free')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
    await page.locator('#qf-start').click();
    await waitForFc(page);
    expect(await page.evaluate(() => {
      const { spec, battery, fc } = window.__sim.quad;
      return [spec.id, battery.capacityMah, fc.batteryCellVoltages.length, fc.motorCmd.length];
    })).toEqual(id === 'moth26' ? [id, 500, 1, 4] : [id, 550, 3, 4]);
    expect(await page.evaluate(k => {
      const { model, rendering, timer } = window.__sim;
      return [model.id, model.group.parent === rendering.scene, model.blades.length, model.props.length,
        Boolean(timer), localStorage.getItem(k)];
    }, key)).toEqual([id, true, 4, 4, race, id]);
    // The control layer discards camera edges while the start countdown is active.
    if (race) await page.waitForFunction(() => !window.__sim.timer.counting);
    for (const mode of ['fpv', 'chase', 'los']) {
      if (mode !== 'fpv') await page.keyboard.press('c');
      await expect.poll(() => page.evaluate(() => {
        const { rig, model } = window.__sim;
        return [rig.mode, model.group.visible];
      })).toEqual([mode, mode !== 'fpv']);
    }
    await page.reload();
    await page.locator('#btn-start').click();
    await expect(drone(page, id)).toHaveAttribute('aria-pressed', 'true');
  });
}
