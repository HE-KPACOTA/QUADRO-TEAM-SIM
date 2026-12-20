import { test, expect } from '@playwright/test';

// Exercise the real first visit, independent of the menu-only test profile.
test.use({ storageState: { cookies: [], origins: [] } });

const intro = page => page.locator('#qa-intro');
const movie = page => page.locator('#qa-film');
const music = page => page.locator('#qm-music-track');
const playing = element => element.evaluate(m => !m.paused && m.currentTime > 0 && m.readyState >= 2);

async function shot(page, info, name) {
  const path = info.outputPath(name + '.png');
  await page.screenshot({ path });
  await info.attach(name, { path, contentType: 'image/png' });
}

async function home(page) {
  await expect(intro(page)).toHaveCount(0);
  await expect(movie(page)).toHaveCount(0);
  await expect(page.locator('#start-overlay')).toBeVisible();
  await expect(page.locator('#start-overlay')).toHaveJSProperty('inert', false);
  await expect(page.locator('#qf-dialog')).toBeHidden();
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#qm-dialog')).toBeHidden();
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
}

async function audible(page, file) {
  const player = music(page);
  await expect(player).toHaveCount(1);
  await expect(player).toHaveAttribute('src', file);
  await expect.poll(() => player.evaluate(a =>
    a.currentSrc === a.src && !a.muted && a.volume > 0 && !a.paused && a.currentTime > 0,
  )).toBe(true);
}

for (const key of ['Space', 'Escape']) {
  test('Интро · ' + key + ' пропускает ролик и не нажимает кнопку в меню', async ({ page }) => {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect(intro(page)).toBeVisible();
    await expect(page.locator('#start-overlay')).toHaveJSProperty('inert', true);
    await expect(music(page)).toHaveJSProperty('paused', true);
    await page.evaluate(() => {
      window.menuKeys = [];
      const observed = event => window.menuKeys.push([event.type, event.code]);
      document.addEventListener('keydown', observed, true);
      document.addEventListener('keyup', observed, true);
    });
    await page.keyboard.down(key);
    await page.keyboard.down(key);
    await page.keyboard.up(key);
    expect(await page.evaluate(() => window.menuKeys)).toEqual([]);
    await home(page);
    await page.locator('#qm-options-btn').click();
    await audible(page, /Contour-Lines.*\.mp3/i);
    await expect(music(page)).toHaveJSProperty('loop', true);
    // Escape resumes its normal role after dismissal.
    await page.keyboard.press('Escape');
    await home(page);
  });
}

test('Интро · исходное видео, звук и окончание без пропуска', async ({ page }, info) => {
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await expect(intro(page)).toBeVisible();
  await expect.poll(() => playing(movie(page))).toBe(true);
  const film = movie(page);
  expect(await film.evaluate(v => [v.videoWidth, v.videoHeight, Math.round(v.duration)]))
    .toEqual([1920, 1080, 30]);
  await expect(music(page)).toHaveJSProperty('paused', true);
  await shot(page, info, 'quadro-intro');
  const muted = await film.evaluate(v => v.muted);
  await page.locator('#qa-sound').click();
  await expect(film).toHaveJSProperty('muted', !muted);
  await expect(music(page)).toHaveJSProperty('paused', true);
  // Let the browser generate a real ended event after the final second.
  await film.evaluate(v => { v.currentTime = v.duration - 1; });
  await home(page);
  await page.locator('#qm-options-btn').click();
  await audible(page, /Contour-Lines.*\.mp3/i);
});

test('Меню · три трека, смена в конце песни, повтор интро и сохранение', async ({ page }, info) => {
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.locator('#qa-skip').click();
  await home(page);
  const settings = page.locator('#qm-options-btn');
  await settings.click();
  const track = page.locator('#qa-track');
  const player = music(page);
  await audible(page, /Contour-Lines.*\.mp3/i);
  await shot(page, info, 'quadro-audio-settings');
  await track.selectOption('parallax');
  await audible(page, /Parallax-Bloom.*\.mp3/i);
  await track.selectOption('apex');
  await audible(page, /Apex-Run.*\.mp3/i);
  await track.selectOption('contour');
  await audible(page, /Contour-Lines.*\.mp3/i);
  await page.locator('#qa-cycle').check();
  await expect(player).toHaveJSProperty('loop', false);
  await player.evaluate(a => { a.currentTime = a.duration - 0.6; });
  await expect(track).not.toHaveValue('contour');
  await audible(page, /(?:Apex-Run|Parallax-Bloom|Slipstream).*\.(?:mp3|wav)/i);
  await track.selectOption('apex');
  await audible(page, /Apex-Run.*\.mp3/i);
  const volume = page.locator('#qm-music-volume');
  await volume.press('ArrowRight');
  const level = await volume.inputValue();
  await expect(page.locator('#qa-intro-enable')).toBeChecked();
  await page.locator('#qa-intro-enable').uncheck();
  await page.locator('#qa-replay').click();
  await expect(intro(page)).toBeVisible();
  await expect(player).toHaveJSProperty('paused', true);
  await expect.poll(() => playing(movie(page))).toBe(true);
  await page.locator('#qa-skip').click();
  await expect(intro(page)).toHaveCount(0);
  await audible(page, /Apex-Run.*\.mp3/i);
  await page.reload();
  await home(page);
  await settings.click();
  await expect(page.locator('#qa-intro-enable')).not.toBeChecked();
  await expect(page.locator('#qa-cycle')).toBeChecked();
  await expect(track).toHaveValue('apex');
  await expect(volume).toHaveValue(level);
  await audible(page, /Apex-Run.*\.mp3/i);
  await page.locator('#qm-music-enable').uncheck();
  await expect(player).toHaveJSProperty('paused', true);
  await page.reload();
  await settings.click();
  await expect(page.locator('#qm-music-enable')).not.toBeChecked();
  await expect(player).toHaveJSProperty('paused', true);
});

test('Интро · запрет автозапуска со звуком, включение касанием', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.addInitScript(() => {
    const play = HTMLVideoElement.prototype.play;
    HTMLVideoElement.prototype.play = function() {
      if (!this.muted && !navigator.userActivation.hasBeenActive) {
        return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'));
      }
      return play.call(this);
    };
  });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => playing(movie(page))).toBe(true);
  await expect(movie(page)).toHaveJSProperty('muted', true);
  await expect(page.locator('#qa-skip')).toBeInViewport();
  await expect(page.locator('#qa-sound')).toBeInViewport();
  await page.locator('#qa-sound').click();
  await expect(movie(page)).toHaveJSProperty('muted', false);
  await expect.poll(() => playing(movie(page))).toBe(true);
  await page.locator('#qa-skip').click();
  await home(page);
});

test('Интро · даже при полном запрете видеоплеера меню доступно', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLVideoElement.prototype.play = () => Promise.reject(new DOMException('Blocked', 'NotAllowedError'));
  });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await expect(intro(page)).toBeVisible();
  await expect(page.locator('#qa-sound')).toHaveAccessibleName('Воспроизвести');
  await page.keyboard.press('Escape');
  await home(page);
  await page.locator('#qm-options-btn').click();
  await audible(page, /Contour-Lines.*\.mp3/i);
});

test('Интро · недоступный MP4 не блокирует игру', async ({ page }) => {
  let failed = false;
  await page.route(/\.mp4(?:\?.*)?$/i, route => {
    failed = true;
    return route.abort();
  });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => failed).toBe(true);
  await home(page);
  await page.locator('#qm-options-btn').click();
  await audible(page, /Contour-Lines.*\.mp3/i);
});
