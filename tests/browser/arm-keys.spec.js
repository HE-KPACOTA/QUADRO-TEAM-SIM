import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

test('Свободный полёт · клавиша P при выключенном CH5, взлёт и возврат управления тумблеру', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(() => {
    localStorage.setItem('quadro.intro.enabled.v1', '0');
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({ quality: 'low', audio: false, language: 'en' }));
    window.testPad = {
      id: 'RadioMaster TX16S (simulated)', index: 1, connected: true, mapping: '',
      axes: [0, 0, -1, 0, -1, 1, 0, 0], buttons: [],
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [null, window.testPad] });
  });
  const axis = (i, v) => page.evaluate(([i, v]) => { window.testPad.axes[i] = v; }, [i, v]);
  const clock = () => page.evaluate(() => window.__sim?.quad.time ?? 0);
  const expectArmed = on => expect.poll(() => page.evaluate(value => {
    const q = window.__sim.quad;
    return q.armed === value && q.fc?.motorCmd.length === 4 &&
      q.fc.motorCmd.every(m => value ? m > 0 : m === 0);
  }, on)).toBe(true);
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('[data-drone="void"]').click();
  await page.locator('#qf-drift').click();
  await expect(page.locator('#qf-free')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
  await page.locator('#qf-start').click();
  await waitForFc(page);
  await expect(page.locator('#bf-osd')).toBeVisible();
  await expect(page.locator('#bf-status')).toContainText('SITL');
  await expect.poll(() => page.evaluate(() => window.__sim.input.activeDevice)).toContain('TX16S');
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource').some(
    e => e.name.endsWith('/__quadro_bf/font.png')))).toBe(true);
  expect(await page.evaluate(() => window.__sim.timer)).toBeNull();
  expect(await page.evaluate(() => window.__sim.input.gamepad.armLevel)).toBe(false);
  await expectArmed(false);

  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeVisible();
  await page.waitForTimeout(600); // In-flight FC samples.
  const frozen = await clock();
  await page.keyboard.press('KeyP');
  await page.keyboard.press('Escape');
  await expect.poll(clock).toBeGreaterThan(frozen + 0.1);
  await expectArmed(false);

  // The keyboard must remain in control for more than one poll of a low CH5.
  await page.keyboard.press('KeyP');
  await expectArmed(true);
  await expect.poll(() => page.evaluate(() => window.__sim.quad.flightTime)).toBeGreaterThan(0.1);
  const ground = await page.evaluate(() => window.__sim.quad.pos.y);
  await axis(2, -0.18);
  await expect.poll(() => page.evaluate(() => window.__sim.quad.pos.y)).toBeGreaterThan(ground + 0.2);
  expect(await page.evaluate(() => window.__sim.quad.motor)).toBeGreaterThan(0.1);
  await page.keyboard.press('KeyP');
  await expectArmed(false);

  await axis(2, -1);
  const previous = await page.evaluate(() => window.__sim.quad.osdReset);
  await page.keyboard.press('KeyR');
  await waitForFc(page, previous);
  await expect.poll(() => page.evaluate(() => window.__sim.quad.flightTime)).toBe(0);
  await axis(4, 1);
  await expectArmed(true);
  await axis(4, -1);
  await expectArmed(false);
  expect(errors).toEqual([]);
});
