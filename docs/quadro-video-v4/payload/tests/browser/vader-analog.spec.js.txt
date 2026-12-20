import { writeFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { pads } from '../../src/savok/plan.js';
import { waitForFc } from './waitForFc.js';

test('VADER · аналоговая мастерская, Хуторский мост, PAL и взлёт на Betaflight SITL', async ({page}, info) => {
  test.setTimeout(280_000);
  const title = 'VAIDER · Analog';
  const bridge = pads.find(p => p.id === 'north');
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const click = selector => page.locator(selector).click();
  const stock = '#fleet [data-drone="vader"]';
  const specs = page.locator('#fleet-specs');
  await page.setViewportSize({width:1280, height:800});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(() => {
    localStorage.setItem('quadro.intro.enabled.v1','0');
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({
      quality:'low', audio:false, language:'ru', mode:'angle'
    }));
    // Read the actual PAL font blits on the field buffers, including after reload.
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    const glyphs = window.palGlyphs = new Set();
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (image instanceof HTMLImageElement && image.src.endsWith('/__quadro_bf/font.png') &&
          args.length === 8 && args[2] === 12 && args[3] === 18 && !this.imageSmoothingEnabled) {
        glyphs.add(args[0] + ',' + args[1]);
      }
      return draw.call(this, image, ...args);
    };
  });

  await page.goto('/');
  await click('#btn-start');
  await click(stock);
  await expect(specs).toContainText('HDZero');
  await click('#fleet-workshop');
  await click('#bar [data-act="tools"]');
  for (const part of ['vtx','cam']) {
    const slot = page.locator('#slots [data-k="' + part + '"]');
    await slot.click();
    await click('#right [data-filter="game"]');
    const analog = page.locator('#options [data-option="1"]');
    await expect(analog).toContainText('Analog');
    await analog.click();
    await click('#right [data-act="commit"]');
    await expect(slot).toContainText('Analog');
  }
  // Component swaps open real Workshop joints. Use the same wiring helper as a player.
  await click('#bar [data-act="solder"]');
  await click('[data-job="reference"]');
  await click('[data-job="restore"]');
  await click('#applyRef');
  await expect(page.locator('#tester .safe').first()).toBeVisible();
  await click('#save');
  await page.locator('#naming input').fill(title);
  await click('#naming .primary');
  await click('[data-act="deploy"]');
  await expect(page.locator('#fleet-name')).toHaveText(title);
  await expect(specs).toContainText('PAL');
  const key = await page.locator('#fleet-builds').inputValue();
  expect(key).toBeTruthy();

  // A stale local server can still say ready while ignoring Workshop entirely.
  // Stop before uploading the world and recover on the same saved assembly.
  const status = '**/__quadro_bf/status';
  await page.route(status, route => route.fulfill({json:{ready:true, busy:false}}));
  await page.reload();
  await click('#btn-start');
  // A freshly saved build need not be the last *flown* model yet.
  await expect(page.locator('#fleet-builds')).toBeEnabled();
  await click(stock);
  await expect(page.locator('#fleet-builds')).toHaveValue('');
  await expect(specs).toContainText('HDZero');
  await page.selectOption('#fleet-builds', key);
  await expect(page.locator('#fleet-name')).toHaveText(title);
  await expect(specs).toContainText('PAL');
  await click('#qf-savok');
  await page.selectOption('#qf-point', bridge.id);
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','update');
  await expect(page.locator('#qf-status')).toContainText('Устаревший мост SITL');
  await expect(page.locator('#qf-start')).toBeDisabled();
  await page.unroute(status);
  await click('#qf-retry');
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
  await page.setViewportSize({width:840, height:540});
  // Observe the bridge reply independently. A client-side bypass must not pass.
  let acknowledged;
  page.on('websocket', socket => {
    if (new URL(socket.url()).pathname !== '/__quadro_bf/flight') return;
    socket.on('framereceived', ({payload}) => {
      if (acknowledged || typeof payload !== 'string' || !payload.includes('"ready"')) return;
      const reply = JSON.parse(payload);
      if (reply.type === 'ready') acknowledged = reply.value.profile;
    });
  });
  await click('#qf-start');
  await waitForFc(page);

  const actual = await page.evaluate(() => {
    const {quad, world, timer} = window.__sim;
    return {map:world.doc.name, x:world.spawn.x, z:world.spawn.z, race:!!timer,
      drone:quad.spec.id, hd:quad.spec.hd, key:quad.spec.buildKey,
      pair:quad.spec.workshop?.p.slice(5,7), cells:quad.fc.batteryCellVoltages.length};
  });
  expect(actual).toEqual({map:'Савок', x:bridge.x, z:bridge.z, race:false,
    drone:'vader', hd:false, key, pair:[1,1], cells:6});
  expect(acknowledged).toMatchObject({buildKey:key, hd:false, cols:30, rows:16, cells:6, capacityMah:2300});
  const screen = page.locator('#bf-osd');
  await expect(screen).toBeVisible();
  await expect(screen).toHaveAttribute('data-video','analog');
  await expect(screen).toHaveAttribute('data-grid','30x16');
  await page.waitForFunction(() => window.palGlyphs.size >= 3, null, {timeout:15_000});
  await page.screenshot({path:info.outputPath('vader-analog-bridge.png')});
  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => {
    const q = window.__sim.quad;
    return q.armed && q.fc.motorCmd.every(m => m > 0);
  }, null, {timeout:20_000});
  // The keyboard latches throttle. Capture the PAL field in the same frame
  // as lift-off instead of waiting for a slow host's next page screenshot.
  let takeoff;
  await page.keyboard.down('KeyW');
  try {
    takeoff = await page.waitForFunction(() => {
      const q = window.__sim.quad;
      if (!q.fc?.running || !q.armed || q.crashed || q.altitude <= .45) return false;
      const canvas = document.querySelector('#bf-osd');
      return {signal:canvas.dataset.signal, grid:canvas.dataset.grid,
        altitude:q.altitude, image:canvas.toDataURL('image/png')};
    }, null, {timeout:20_000});
  } finally { await page.keyboard.up('KeyW'); }
  await page.keyboard.press('KeyP');
  const field = await takeoff.jsonValue();
  await takeoff.dispose();
  expect(field.altitude).toBeGreaterThan(.45);
  expect(field.grid).toBe('30x16');
  expect(field.signal).toMatch(/^(clear|degraded)$/);
  await writeFile(info.outputPath('vader-analog-airborne.png'),Buffer.from(field.image.split(',')[1],'base64'));
  await expect(screen).toBeVisible();
  expect(errors).toEqual([]);
});
