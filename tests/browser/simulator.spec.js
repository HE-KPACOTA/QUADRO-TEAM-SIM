import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

const errors = new WeakMap();

test.beforeEach(async ({ page }) => {
  const issues = [];
  errors.set(page, issues);
  page.on('pageerror', err => issues.push(err.message));
  page.on('console', msg => {
    if (msg.type() === 'error') issues.push(msg.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) issues.push(r.status() + ' ' + r.url());
  });
  // Fresh, isolated browser context. Never read or edit the pilot's browser profile.
  await page.addInitScript(() => {
    if (!localStorage.getItem('fpvsim.settings.v1')) {
      localStorage.setItem('fpvsim.settings.v1', JSON.stringify({ quality: 'low', audio: false, language: 'en' }));
    }
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [null, window.testPad ?? null],
    });
  });
  await page.addInitScript(() => {
    window.audioStarts = 0;
    const OriginalAudio = window.AudioContext;
    window.AudioContext = class extends OriginalAudio {
      constructor(...args) { super(...args); window.audioStarts++; }
    };
  });
  await page.goto('/');
  await expect(page.locator('#start-overlay')).toBeVisible();
  await expect(page.locator('#view')).toBeHidden();
  await page.locator('#qm-art').evaluate(img => img.decode());
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
});

test.afterEach(async ({ page }) => {
  expect(errors.get(page), 'Ошибки страницы, консоли или HTTP').toEqual([]);
});

async function snapshot(page, info, name) {
  const path = info.outputPath(name + '.png');
  await page.screenshot({ path, animations: 'disabled' });
  info.attachments.push({ name, path, contentType: 'image/png' });
}

async function start(page, repeat = false) {
  await page.locator('#btn-start').click();
  await expect(page.locator('#qf-dialog')).toBeVisible();
  await expect(page.locator('#qf-fc')).toContainText('Betaflight SITL');
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
  if (repeat) {
    await page.locator('#qf-start').evaluate(button => { button.click(); button.click(); });
  } else {
    await page.locator('#qf-start').click();
  }
  await waitForFc(page);
  await expect(page.locator('#view')).toBeVisible();
  expect(await page.evaluate(() => window.audioStarts)).toBe(1);
  expect(await page.evaluate(() => {
    const { renderer } = window.__sim.rendering;
    return renderer.info.render.frame > 0 && !renderer.getContext().isContextLost();
  })).toBe(true);
  await expect(page.locator('#start-overlay')).toBeHidden();
  await expect(page.locator('#bf-status')).toContainText('SITL');
  await expect(page.locator('#bf-osd')).toBeVisible();
  expect(await page.evaluate(() => !window.__sim.quad.armed &&
    window.__sim.quad.fc.motorCmd.every(m => m === 0))).toBe(true);
}

test('Старт, HUD, режимы, камеры, пауза и сброс с клавиатуры', async ({ page }, info) => {
  test.setTimeout(240_000);
  await snapshot(page, info, '01-start');
  await start(page);
  const osd = page.locator('#bf-osd');
  const mode = () => page.evaluate(() => window.__sim.quad.mode);
  const camera = () => page.evaluate(() => window.__sim.rig.mode);
  await expect.poll(mode).toBe('angle');
  await expect.poll(camera).toBe('fpv');
  await expect(osd).toBeInViewport({ ratio: 1 });
  const screen = page.viewportSize();
  expect(await osd.boundingBox()).toEqual({ x:0, y:0, ...screen });
  await expect.poll(() => osd.evaluate(c => c.width > 1 && c.height > 1)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__sim.quad.fc.fcTelemetry?.batteryV)).toBeGreaterThan(0);
  await snapshot(page, info, '02-fpv');
  for (const next of ['acro', 'angle']) {
    await page.keyboard.press('KeyM');
    await expect.poll(mode).toBe(next);
  }
  for (const cam of ['chase', 'los', 'fpv']) {
    await page.keyboard.press('KeyC');
    await expect.poll(camera).toBe(cam);
    if (cam === 'fpv') await expect(osd).toBeVisible();
    else await expect(osd).toBeHidden();
    expect(await page.evaluate(() => window.__sim.rig.active === window.__sim.rendering.camera)).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('#set-quality')).toHaveValue('low');
  const simTime = () => page.evaluate(() => window.__sim.quad.time);
  // A slow software GPU can drain in-flight frames after the dialog opens.
  // Read the confirmed stopped FC clock, then require exact equality below.
  await page.waitForFunction(() => window.__sim.quad.fc?.running === false, null, {timeout:10000});
  const paused = await simTime();
  await snapshot(page, info, '03-menu');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await simTime()).toBe(paused);
  await expect(page.locator('#set-language-en')).toBeChecked();
  await page.locator('#set-language-be').check();
  await expect(page.locator('#pause-heading')).toHaveText('Паўза');
  await expect(page.locator('#set-device')).toContainText('Геймпад не знойдзены');
  await expect(page.locator('#bf-status')).toContainText('Газ уніз');
  await expect(osd).toBeVisible();
  await expect(page.locator('#set-mode')).toHaveValue('angle');
  await expect(page.locator('#pause-save')).toHaveText('Налады захаваны');
  await expect(page.locator('#btn-resume')).toHaveText('Працягнуць Esc');
  await snapshot(page, info, '03-pause-be');
  await page.locator('#set-language-be').press('ArrowLeft');
  await expect(page.locator('#set-language-ru')).toBeChecked();
  await expect(page.locator('#bf-status')).toContainText('Газ вниз');
  await expect(page.locator('#set-device')).toContainText('Геймпад не обнаружен');
  await expect(page.locator('#set-mode')).toHaveValue('angle');
  expect(await page.evaluate(() => JSON.parse(localStorage['fpvsim.settings.v1']).language)).toBe('ru');
  await page.locator('#set-language-en').check();
  await expect(page.locator('#bf-status')).toContainText('Throttle down');
  await expect(page.locator('#set-device')).toContainText('No controller detected');
  await expect(page.locator('#set-mode')).toHaveValue('angle');
  expect(await simTime()).toBe(paused);
  await page.locator('#btn-resume').click();
  await expect(page.locator('#menu')).toBeHidden();
  await expect.poll(simTime).toBeGreaterThan(paused);
  await page.keyboard.press('KeyF');
  await expect.poll(() => page.evaluate(() => window.__sim.quad.armed &&
    window.__sim.quad.fc.motorCmd.every(m => m > 0))).toBe(true);
  await expect(page.locator('#bf-status')).toContainText('LQ');
  const previous = await page.evaluate(() => window.__sim.quad.osdReset);
  await page.keyboard.press('KeyR');
  await waitForFc(page, previous);
  expect(await page.evaluate(() => window.__sim.quad.armed)).toBe(false);
  expect(await page.evaluate(() => window.__sim.quad.flightTime)).toBe(0);
});

test('Имитация RC, инверсия, сохранение и возвращение к клавиатуре', async ({ page }, info) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1024, height: 640 });
  await start(page);
  await page.evaluate(() => {
    window.testPad = { id: 'QA simulated RC', connected: true, mapping: '',
      axes: [0.8, 0, -1, 0, -1, -1, 0, 0], buttons: [] };
  });
  await expect.poll(() => page.evaluate(() => window.__sim.input.activeDevice)).toBe('QA simulated RC');
  await expect.poll(() => page.evaluate(() => window.__sim.quad.mode)).toBe('acro');
  const roll = () => page.evaluate(() => window.__sim.input.sticks.roll);
  await expect.poll(roll).toBeGreaterThan(0.7);
  await page.keyboard.press('Escape');
  await expect(page.locator('#set-device')).toContainText('RC transmitter');
  expect(await page.evaluate(() => window.__sim.input.activePresetName)).toBe('gamepadRC');
  await expect(page.locator('#btn-resume')).toBeInViewport({ ratio: 1 });
  await page.locator('#inv-roll').check();
  await expect.poll(roll).toBeLessThan(-0.7);
  await snapshot(page, info, '04-rc-menu');
  await page.locator('#btn-resume').click();
  await page.evaluate(() => { window.testPad = null; });
  await expect.poll(() => page.evaluate(() => window.__sim.input.activePresetName)).toBe('keyboard');
  await expect(page.locator('#bf-status')).toContainText('Controller unplugged');
  await expect.poll(roll).toBe(0);
  await page.reload();
  // Wait for the previous page's socket to release the only SITL session.
  await expect.poll(() => page.evaluate(async () =>
    (await (await fetch('/__quadro_bf/status', { cache:'no-store' })).json()).busy)).toBe(false);
  await start(page, true);
  await expect.poll(() => page.evaluate(() => window.__sim?.config.input.gamepadRC.rollInvert),
    { timeout: 60_000 }).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#inv-roll')).toBeChecked();
});
