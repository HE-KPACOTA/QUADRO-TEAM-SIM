import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

// Observe actual browser playback, including detached Audio elements.
// The original play method and its result stay unchanged.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.uiPlayed = [];
    const play = HTMLMediaElement.prototype.play;
    const seen = new WeakSet();
    HTMLMediaElement.prototype.play = function() {
      if (!seen.has(this)) {
        seen.add(this);
        this.addEventListener('playing', () => {
          if (this.id || this.muted || !this.volume) return;
          const path = this.currentSrc;
          const key = path.startsWith('data:audio/') ? 'step' :
            path.split('/').pop().split(/[-.]/)[0];
          window.uiPlayed.push({ key, volume:this.volume });
        });
      }
      return play.apply(this, arguments);
    };
  });
});
const played = (page, name) => expect.poll(() =>
  page.evaluate(k => window.uiPlayed.some(x => x.key === k), name)).toBe(true);

test('Звуки · навигация, выбор, уровни, ошибки и отключение отдельно от музыки', async ({ page }) => {
  await page.goto('./');
  await page.locator('#qm-options-btn').click();
  await played(page, 'open');
  await page.locator('#qa-ui-volume').press('ArrowRight');
  await played(page, 'step');
  await expect(page.locator('#qa-ui-volume')).toHaveValue('36');
  await page.locator('#qm-music-enable').uncheck();
  await played(page, 'off');
  await page.locator('#qm-music-enable').check();
  await played(page, 'on');
  await page.locator('#qa-track').selectOption('apex');
  await played(page, 'click');
  await page.locator('#qm-done').click();
  await played(page, 'confirm');
  await expect.poll(() => page.evaluate(() => window.uiPlayed.find(x => x.key === 'confirm')?.volume)).toBeCloseTo(.36);
  await page.locator('#qm-controls-btn').hover();
  await page.locator('#btn-start').hover();
  await played(page, 'hover');
  await page.locator('#btn-start').click();
  await page.locator('#qf-file').setInputFiles({
    name:'broken.json', mimeType:'application/json', buffer:Buffer.from('{}'),
  });
  await played(page, 'error');
  await page.locator('#qf-back').click();
  await played(page, 'back');
  await page.locator('#qm-options-btn').click();
  await page.locator('#qa-ui-enable').uncheck();
  await expect(page.locator('#qm-music-enable')).toBeChecked();
  await expect(page.locator('#qm-music-track')).toHaveJSProperty('paused', false);
  await page.reload();
  await page.locator('#qm-options-btn').click();
  await expect(page.locator('#qa-ui-enable')).not.toBeChecked();
  await expect(page.locator('#qa-ui-volume')).toHaveValue('36');
  await page.locator('#qm-done').click();
  await expect(page.locator('#qm-music-track')).toHaveJSProperty('paused', false);
  expect(await page.evaluate(() => window.uiPlayed)).toEqual([]);
});

test('Звуки · взлёт, пауза, продолжение и возвращение без повторного интро', async ({page}) => {
  test.setTimeout(180000);
  await page.addInitScript(() => {
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({ quality:'low', audio:false }));
  });
  await page.goto('./');
  await page.locator('#qm-options-btn').click();
  await page.locator('#qa-intro-enable').check();
  await page.locator('#qm-done').click();
  await page.locator('#btn-start').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
  await page.locator('#qf-start').click();
  await waitForFc(page);
  await expect(page.locator('#bf-osd')).toBeVisible();
  await expect(page.locator('#bf-status')).toContainText('SITL');
  await played(page, 'launch');
  await expect(page.locator('#qm-music-track')).toHaveJSProperty('paused', true);
  await page.keyboard.press('Escape');
  await played(page, 'pause');
  await page.keyboard.press('Escape');
  await played(page, 'resume');
  await page.keyboard.press('Escape');
  await page.locator('#qf-home').click();
  await expect(page.locator('#btn-start')).toBeVisible();
  await expect(page.locator('#qa-intro')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#qa-intro')).toBeVisible();
  await page.keyboard.press('Escape');
});

test('Звуки · переключение языка и компактное окно', async ({page}) => {
  await page.setViewportSize({width:360,height:640});
  await page.goto('./');
  await page.locator('#qm-options-btn').click();
  for (const [lang, text] of [['be','Гукі інтэрфейсу'], ['en','Interface sounds'], ['ru','Звуки интерфейса']]) {
    await page.locator('#qm-language-' + lang).check();
    await expect(page.locator('#qa-ui-enable')).toHaveAccessibleName(text);
    expect(await page.locator('#qm-dialog').evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
    await page.locator('#qa-replay').click({trial:true});
  }
  // Devices with a hardware-only audio level ignore media volume changes.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', { get:() => 1, set() {} });
  });
  await page.reload();
  await page.locator('#qm-options-btn').click();
  await expect(page.locator('#qa-mix small')).toBeVisible();
  for (const id of ['qm-music', 'qa-ui']) {
    await expect(page.locator('#' + id + '-volume')).toBeHidden();
    await expect(page.locator('#' + id + '-enable')).toBeVisible();
  }
});
