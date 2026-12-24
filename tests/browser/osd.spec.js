import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

const saved = page => page.evaluate(() => localStorage.getItem('quadro.osd.v1'));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('fpvsim.settings.v1')) {
      localStorage.setItem('fpvsim.settings.v1', JSON.stringify({
        quality:'low', audio:false, language:'ru', gamepadRC:{pitchInvert:true},
      }));
    }
    Object.defineProperty(navigator, 'getGamepads', { value:() => [] });
  });
  await page.goto('/');
});

async function help(page) {
  await page.locator('#qe-open').click();
  const dialog = page.locator('#bf-osd-help');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Betaflight SITL');
  await expect(dialog).toContainText(/PRO»? → Betaflight/);
  await expect(dialog).not.toContainText(/\bB\b|127\.0\.0\.1/);
  await expect(page.locator('#qe-dialog, #qe-overlay, #qosd-flight')).toHaveCount(0);
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
  return dialog;
}

test('OSD · подсказка о настройке в прошивке не перезаписывает старые профили', async ({ page }) => {
  const prior = JSON.stringify({ active:1, profiles:[{}, {pilot:'PILOT-42', enabled:false}, {}] });
  await page.evaluate(value => localStorage.setItem('quadro.osd.v1', value), prior);
  await page.reload();
  await page.locator('#qm-options-btn').click();
  const dialog = await help(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('#qm-dialog')).toBeVisible();
  await expect(page.locator('#qe-open')).toBeFocused();
  await help(page);
  await dialog.getByRole('button').first().click();
  await expect(dialog).toBeHidden();
  await page.locator('#qm-done').click();
  expect(await saved(page)).toBe(prior);
});

test('OSD · языки и вертикальный экран, подсказку можно закрыть без старта', async ({ page }) => {
  await page.setViewportSize({ width:390, height:844 });
  await page.locator('#qm-options-btn').click();
  const texts = new Set();
  for (const lang of ['ru','be','en']) {
    await page.locator('#qm-language-' + lang).check();
    const dialog = await help(page);
    texts.add(await dialog.innerText());
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await dialog.getByRole('button').first().click();
    await expect(dialog).toBeHidden();
  }
  expect(texts.size).toBe(3);
  expect(await saved(page)).toBeNull();
});

test('OSD · доступ к инструкции не зависит от разрешения на запись в хранилище', async ({ page }) => {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Denied', 'SecurityError'); };
  });
  await page.locator('#qm-options-btn').click();
  const dialog = await help(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await saved(page)).toBeNull();
});

test('OSD · живой экран прошивки, телеметрия, взлёт и новый FC после R', async ({ page }) => {
  test.setTimeout(270_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width:760, height:480 });
  await page.evaluate(() => localStorage.setItem('quadro.osd.v1',
    JSON.stringify({ active:0, profiles:[{ enabled:false, pilot:'OLD' }] })));
  await page.reload();
  await page.locator('#btn-start').click();
  await page.locator('[data-drone="void"]').click();
  await page.locator('#qf-drift').click();
  await expect(page.locator('#qf-drift')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
  await page.locator('#qf-start').click();
  await waitForFc(page);
  const screen = page.locator('#bf-osd'), status = page.locator('#bf-status');
  await expect(screen).toBeVisible();
  await expect(status).toContainText('SITL');
  await expect(page.locator('#hud')).toBeHidden();
  await expect(page.locator('#qosd-flight')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__sim.quad.fc.fcTelemetry?.batteryV ?? 0)).toBeGreaterThan(20);
  const start = await page.evaluate(() => {
    const { quad:q } = window.__sim;
    return { y:q.pos.y, reset:q.osdReset, motors:q.fc.motorCmd.length };
  });
  expect(start.motors).toBe(4);
  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => window.__sim.quad.armed && window.__sim.quad.fc.motorCmd.every(m => m > 0));
  await expect(status).toContainText(/LQ \d+%/);
  await page.keyboard.down('KeyW');
  try {
    await page.waitForFunction(y => {
      const q = window.__sim.quad;
      return q.pos.y > y + .25 && q.speed > 0 && q.flightTime > 0;
    }, start.y, { timeout:60_000 });
  } finally { await page.keyboard.up('KeyW'); }
  await page.keyboard.press('KeyR');
  await waitForFc(page, start.reset);
  await expect(screen).toBeVisible();
  await expect(status).toContainText(/CH5/);
  await expect(status).not.toContainText(/Configurator|\bB\b/);
  expect(await page.evaluate(() => {
    const q = window.__sim.quad;
    return [q.armed, q.flightTime, q.fc.motorCmd.every(m => m === 0)];
  })).toEqual([false, 0, true]);
  expect(Math.abs(await page.evaluate(() => window.__sim.quad.pos.y) - start.y)).toBeLessThan(.02);
  expect(errors).toEqual([]);
});
