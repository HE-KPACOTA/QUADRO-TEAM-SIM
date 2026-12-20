import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

test('OSD · реальный DisplayPort рисует ячейки атласа 12×18 без сглаживания, только в FPV', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width:760, height:480 });
  await page.addInitScript(() => {
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({ language:'ru', quality:'low', audio:false }));
    // Observe the actual glyph draws on the PAL field buffers. No recorded
    // telemetry, synthetic frame, substitute font or simulator mutation.
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    const probe = window.glyphProbe = { count:0, invalid:0, codes:[] };
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      if (image instanceof HTMLImageElement && image.src.endsWith('/__quadro_bf/font.png') && args.length === 8) {
        const [u,v,w,h] = args;
        probe.count++;
        if (this.imageSmoothingEnabled || image.naturalWidth !== 192 || image.naturalHeight !== 576 ||
            w !== 12 || h !== 18 || u % 12 || v % 18 || u < 0 || v < 0 || u + w > 192 || v + h > 576) {
          probe.invalid++;
        }
        const code = ((v / 18) % 16) * 16 + u / 12;
        if (!probe.codes.includes(code)) probe.codes.push(code);
      }
      return draw.call(this, image, ...args);
    };
  });
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('[data-drone="type-r"]').click();
  await page.locator('#qf-sprint').click();
  await expect(page.locator('#qf-sprint')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
  await page.locator('#qf-start').click();
  await waitForFc(page);
  const screen = page.locator('#bf-osd');
  await expect(screen).toBeVisible();
  await expect(screen).toHaveAttribute('data-grid', '30x16');
  await expect(screen).toHaveAttribute('data-video', 'analog');
  await page.waitForFunction(() => window.glyphProbe.codes.length > 1);
  const probe = await page.evaluate(() => window.glyphProbe);
  expect(probe.invalid).toBe(0);
  expect(probe.count).toBeGreaterThan(1);
  for (const mode of ['chase', 'los']) {
    await page.keyboard.press('KeyC');
    await page.waitForFunction(expected => window.__sim.rig.mode === expected, mode);
    await expect(screen).toBeHidden();
  }
  const before = await page.evaluate(() => window.glyphProbe.count);
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => window.__sim.rig.mode === 'fpv');
  await expect(screen).toBeVisible();
  await expect(screen).toHaveAttribute('data-grid', '30x16');
  await expect(screen).toHaveAttribute('data-video', 'analog');
  await expect.poll(() => page.evaluate(() => window.glyphProbe.count)).toBeGreaterThan(before);
  expect(await page.evaluate(() => window.glyphProbe.invalid)).toBe(0);
  await expect(page.locator('#qe-font, #qosd-flight')).toHaveCount(0);
});
