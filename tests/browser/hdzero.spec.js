import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

test('Видеосистема в ангаре привязана к модели, включая два разных дрона класса 200 мм', async ({page}) => {
  await page.goto('/');
  await page.locator('#btn-start').click();
  for (const id of ['void','type-r','vader','solovey','moth26','pyro']) {
    await page.locator('#fleet [data-drone="' + id + '"]').click();
    await expect(page.locator('#fleet-specs')).toContainText(
      ['type-r','solovey'].includes(id) ? /PAL/ : /HDZero · 720p60/);
  }
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
});

test('VOID · реальный MSP DisplayPort 53×20, HD-глифы, выход из FPV и возврат', async ({page}, info) => {
  await page.setViewportSize({width:960,height:540});
  await page.addInitScript(() => {
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({language:'ru',quality:'low',audio:false}));
    const original = CanvasRenderingContext2D.prototype.drawImage;
    const glyphs = window.hdProbe = {count:0, invalid:0, right:false};
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...p) {
      if (this.canvas.id === 'bf-osd' && source.width === 384 && source.height === 1152 && p.length === 8) {
        const [u,v,w,h,x] = p;
        glyphs.count++;
        if (w !== 24 || h !== 36 || u % 24 || v % 36 || u < 0 || v < 0 ||
            u + w > 384 || v + h > 1152 || this.imageSmoothingEnabled) glyphs.invalid++;
        if (x > 960) glyphs.right = true;
      }
      return original.call(this, source, ...p);
    };
  });
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('[data-drone="void"]').click();
  await page.locator('#qf-sprint').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','ready');
  await page.locator('#qf-start').click();
  await waitForFc(page);
  const screen = page.locator('#bf-osd');
  await expect(screen).toBeVisible();
  for (const [k,v] of Object.entries({'data-video':'hdzero','data-grid':'53x20',width:'1280',height:'720'})) {
    await expect(screen).toHaveAttribute(k,v);
  }
  await expect(screen).toHaveAttribute('data-font', /^(BTFL_000|QUADRO HD)$/);
  await expect.poll(() => page.evaluate(() => window.hdProbe.right)).toBe(true);
  await expect(screen).toHaveAttribute('data-signal', /^(clear|degraded)$/);
  await page.screenshot({path:info.outputPath('hdzero-void.png')});
  expect(await page.evaluate(() => window.__sim.rendering.fpvPass.uniforms.uNoise.value)).toBe(0);
  for (const mode of ['chase', 'los', 'fpv']) {
    await page.keyboard.press('KeyC');
    await expect.poll(() => page.evaluate(() => window.__sim.rig.mode)).toBe(mode);
    if (mode === 'fpv') await expect(screen).toBeVisible();
    else await expect(screen).toBeHidden();
  }
  await expect(screen).toHaveAttribute('data-signal', /^(clear|degraded)$/);
  const probe = await page.evaluate(() => window.hdProbe);
  expect(probe.count).toBeGreaterThan(1);
  expect(probe.invalid).toBe(0);
});
