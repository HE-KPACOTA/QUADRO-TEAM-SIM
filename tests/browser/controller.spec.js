import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

test('TX16S · отмена, назначение оси, инверсия и сохранение управления в полёте', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

  // The fake radio is connected on both visits. Keep the saved radio profile on reload.
  await page.addInitScript(() => {
    const key = 'fpvsim.settings.v1';
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, JSON.stringify({ language: 'ru', quality: 'low', audio: false }));
    }
    window.testPad = {
      id: 'RadioMaster TX16S (simulated)', index: 1, connected: true, mapping: '',
      axes: [0, 0, -1, 0, -1, -1, 0.8, 0], buttons: [],
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [null, window.testPad] });
  });

  const pause = page.locator('#menu');
  const dialog = page.locator('#rc-dialog');
  const axis = page.locator('#rc-axis-roll');
  const invert = page.locator('#rc-inv-roll');
  const deadband = page.locator('#rc-deadband');
  const time = () => page.evaluate(() => window.__sim?.quad.time ?? 0);
  const roll = () => page.evaluate(() => window.__sim.input.sticks.roll);
  const move = value => page.evaluate(v => { window.testPad.axes[6] = v; }, value);

  async function fly() {
    await page.locator('#btn-start').click();
    await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('#qf-start')).toBeEnabled();
    await page.locator('#qf-start').click();
    await waitForFc(page);
    await expect(page.locator('#bf-osd')).toBeVisible();
    await expect(page.locator('#bf-status')).toContainText('SITL');
    await expect.poll(() => page.evaluate(() => window.__sim.input.activeDevice)).toContain('TX16S');
  }
  async function configure() {
    await page.locator('#open-controller').click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('#rc-device')).toContainText('TX16S');
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await fly();
  await expect.poll(roll).toBe(0);
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  // Queued SITL samples can be applied long after the pause request under
  // load; the clock is frozen only once the FC reports running=false.
  await page.waitForFunction(() => {
    const { quad } = window.__sim;
    return quad.fc && quad.fc.running === false;
  }, undefined, { timeout: 30_000 });
  const frozen = await time();
  await configure();
  await expect(axis).toHaveValue('a0');
  await axis.selectOption('a7');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(pause).toBeVisible();
  expect(await time()).toBe(frozen);

  await configure();
  await expect(axis).toHaveValue('a0');
  await axis.selectOption('a6');
  await invert.check();
  await deadband.fill('10');
  await expect(page.locator('#rc-signal-roll')).toHaveText(/^[-−][1-9]\d/);
  const path = info.outputPath('controller-tx16s.png');
  await page.screenshot({ path, animations: 'disabled' });
  info.attachments.push({ name: 'controller-tx16s', path, contentType: 'image/png' });
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.locator('#rc-save').click();
  await expect(dialog).toBeHidden();
  await expect(pause).toBeVisible();
  expect(await time()).toBe(frozen);
  await page.locator('#btn-resume').click();
  await expect.poll(time).toBeGreaterThan(frozen);
  await expect.poll(roll).toBeLessThan(-0.7);
  await move(0.05);
  await expect.poll(roll).toBe(0);
  await move(-0.8);
  await expect.poll(roll).toBeGreaterThan(0.7);

  await page.reload();
  // Wait for the previous page's socket to release the only SITL session.
  await expect.poll(() => page.evaluate(async () =>
    (await (await fetch('/__quadro_bf/status', { cache:'no-store' })).json()).busy)).toBe(false);
  await fly();
  await expect.poll(roll).toBeLessThan(-0.7);
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await configure();
  await expect(axis).toHaveValue('a6');
  await expect(invert).toBeChecked();
  await expect(deadband).toHaveValue('10');
  await page.locator('#rc-back').click();
  await expect(dialog).toBeHidden();
  await expect(pause).toBeVisible();
  expect(errors).toEqual([]);
});
