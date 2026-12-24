import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

test('Пауза QUADRO.TEAM SIM, настройки, подключение RC и возврат в полёт', async ({ page }, info) => {
  test.setTimeout(440_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  // Only modify storage and Gamepad API in this isolated Playwright context.
  await page.addInitScript(() => {
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({
      quality: 'low', audio: false, mode: 'acro', camera: { fpvTilt: 31 },
    }));
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [null, window.testPad ?? null],
    });
  });
  const menu = page.locator('#menu');
  const resume = page.locator('#btn-resume');
  const reset = page.locator('#btn-reset');
  const device = page.locator('#set-device');
  const offline = /Пульт не подключён|Геймпад не обнаружен/i;
  const tilt = page.locator('#set-tilt');
  const simTime = () => page.evaluate(() => window.__sim?.quad.time ?? 0);
  const flightTime = () => page.evaluate(() => window.__sim.quad.flightTime);
  async function shot(name) {
    const path = info.outputPath(name + '.png');
    await page.screenshot({ path, animations: 'disabled' });
    info.attachments.push({ name, path, contentType: 'image/png' });
  }
  async function pause() {
    await page.keyboard.press('Escape');
    await expect(menu).toBeVisible();
    // Queued SITL samples can be applied long after the pause request under
    // load; the clock is frozen only once the FC reports running=false.
    await page.waitForFunction(() => {
      const { quad } = window.__sim;
      return quad.fc && quad.fc.running === false;
    }, undefined, { timeout: 30_000 });
  }

  await page.setViewportSize({ width: 1440, height: 720 });
  await page.goto('/');
  await page.locator('#btn-start').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
  // Keep the expensive world setup off the full desktop buffer on software GPUs.
  // Pause layout and every controller assertion still run at the original widths.
  if (process.env.QUADRO_QA_SOFTWARE === '1') {
    await page.locator('#qf-drift').click();
    await page.setViewportSize({ width: 760, height: 480 });
  }
  await page.locator('#qf-start').click();
  await waitForFc(page);
  await expect(page.locator('#bf-osd')).toBeVisible();
  await expect(page.locator('#bf-status')).toContainText('SITL');
  await pause();
  if (process.env.QUADRO_QA_SOFTWARE === '1') await page.setViewportSize({ width: 1440, height: 720 });
  const frozen = await simTime();
  await expect(menu.locator('.pause-board')).toBeVisible();
  await expect(menu.locator('.panel')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#pause-heading')).toHaveText(/пауза/i);
  await expect(device).toContainText(offline);
  await expect(resume).toBeInViewport({ ratio: 1 });
  await expect(reset).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#set-mode')).toHaveValue('acro');
  await expect(page.locator('#set-quality')).toHaveValue('low');
  await expect(page.locator('#set-audio')).not.toBeChecked();
  expect(await page.locator('#set-mode option').evaluateAll(options => options.map(o => o.value).sort()))
    .toEqual(['acro','angle']);
  for (const id of ['set-super', 'set-rcrate', 'set-expo']) await expect(page.locator('#' + id)).toBeHidden();
  await expect(menu).not.toContainText('Configurator');
  await expect(menu.locator('#pause-bf')).toHaveCount(0);
  await expect(tilt).toHaveValue('31');
  await shot('pause-desktop');

  await tilt.press('ArrowRight');
  await expect(tilt).toHaveValue('32');
  await expect(page.locator('#set-tilt + output')).toHaveText(/32\s*°/);
  expect(await page.evaluate(() => [
    window.__sim.config.camera.fpvTilt,
    JSON.parse(localStorage['fpvsim.settings.v1']).camera.fpvTilt,
  ])).toEqual([32, 32]);
  await page.evaluate(() => {
    window.testPad = { id: 'RadioMaster TX16S (simulated)', connected: true,
      mapping: '', axes: [0, 0, -1, 0, -1, -1, 0, 0], buttons: [] };
  });
  await expect(device).toContainText('TX16S');
  await expect(device).not.toContainText(offline);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const element of [menu, menu.locator('.pause-board'), menu.locator('.panel')]) {
    expect(await element.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await shot('pause-narrow-rc');
  await page.evaluate(() => { window.testPad = null; });
  await expect(device).toContainText(offline);
  await expect(device).not.toContainText('TX16S');
  expect(await simTime()).toBe(frozen);

  // A focused slider must not swallow Escape or R.
  await tilt.press('Escape');
  await expect(menu).toBeHidden();
  await expect.poll(simTime).toBeGreaterThan(frozen);
  // Disconnection latches an RX loss. Returning to keyboard input
  // requires a deliberate reset even when the radio disappeared on pause.
  await expect(page.locator('#bf-status')).toContainText('Пульт отключён');
  const beforeKeyboard = await page.evaluate(() => window.__sim.quad.osdReset);
  await page.keyboard.press('KeyR');
  await waitForFc(page, beforeKeyboard);
  await pause();
  await resume.click();
  await expect(menu).toBeHidden();
  for (const action of ['key', 'button']) {
    await page.keyboard.press('KeyF');
    await expect.poll(flightTime).toBeGreaterThan(0);
    await pause();
    const previous = await page.evaluate(() => window.__sim.quad.osdReset);
    if (action === 'key') await tilt.press('KeyR');
    else await reset.click();
    await expect(menu).toBeHidden();
    await waitForFc(page, previous);
    await expect.poll(flightTime).toBe(0);
    expect(await page.evaluate(() => window.__sim.quad.armed)).toBe(false);
  }
  expect(errors).toEqual([]);
});
