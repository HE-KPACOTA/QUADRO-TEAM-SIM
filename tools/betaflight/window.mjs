// Local integration test. Only Gamepad API input is synthetic. Read __sim
// for assertions, never mutate the simulator or the pilot's saved profile.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { WebSocket } from 'ws';
import { assertInstalled } from './paths.mjs';

// npm run bf:window                  — Дрифт
// npm run bf:window -- --luzhniki    — Лужники, центр поля
const stadium = process.argv.includes('--luzhniki');

// Send MSP_FC_VARIANT (2) to the same loopback bridge used by the app.
// This checks the WebSocket → TCP → firmware path, without opening a website.
async function checkMsp(url) {
  assert.match(url, /^ws:\/\/127\.0\.0\.1:\d{1,5}$/);
  const ws = new WebSocket(url, { origin: 'https://app.betaflight.com', maxPayload: 8192 });
  let bytes = Buffer.alloc(0), timeout, retry;
  try {
    await new Promise((ok, fail) => {
      timeout = setTimeout(() => fail(new Error('Нет ответа MSP_FC_VARIANT')), 10000);
      ws.on('error', fail);
      ws.once('close', () => fail(new Error('MSP отключён')));
      // The bridge must first establish its own TCP connection to SITL.
      // Poll the read-only request as the configurator does during discovery.
      retry = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(Buffer.from([36, 77, 60, 0, 2, 2]));
      }, 400);
      ws.on('message', (chunk, binary) => {
        if (!binary) return fail(new Error('Ожидался двоичный MSP'));
        bytes = Buffer.concat([bytes, chunk]);
        if (bytes.length >= 10) ok();
      });
    });
    assert.equal(bytes.toString('ascii', 0, 3), '$M>');
    assert.equal(bytes[3], 4);
    assert.equal(bytes[4], 2);
    assert.equal(bytes.toString('ascii', 5, 9), 'BTFL');
    assert.equal(bytes.subarray(3, 10).reduce((a, b) => a ^ b, 0), 0);
  } finally {
    clearTimeout(timeout);
    clearInterval(retry);
    ws.terminate();
  }
}

async function fly(page, url) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(30000);
  // Observe the real socket. A slow compositor can skip the short fc === null
  // interval on reset, but it cannot skip the new load and ready generation.
  let load = 0, boot = 0, losses = 0, configSent = false;
  page.on('websocket', socket => {
    if (!socket.url().endsWith('/__quadro_bf/flight')) return;
    socket.on('framesent', ({ payload }) => {
      const packet = JSON.parse(payload);
      if (packet.type === 'load') load = packet.gen;
      if (packet.type === 'config') configSent = true;
    });
    socket.on('framereceived', ({ payload }) => {
      const packet = JSON.parse(payload);
      if (packet.type === 'ready') boot = packet.gen;
      if (packet.type === 'lost') {
        losses++;
        console.warn('SITL · RX LOSS · watchdog, сеанс ' + packet.gen);
      }
    });
  });
  await page.addInitScript(() => {
    localStorage.setItem('quadro.intro.enabled.v1', '0');
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({ quality:'low', audio:false, language:'ru' }));
    const pad = { id:'TX16S', index:0, connected:true, mapping:'', axes:[0,0,-1,0,-1,1,0,0], buttons:[] };
    Object.defineProperty(navigator, 'getGamepads', { value:() => [pad] });
  });
  const key = code => page.keyboard.press(code);
  const time = () => page.evaluate(() => window.__sim.quad.time);
  const height = () => page.evaluate(() => window.__sim.quad.pos.y);
  const ready = () => page.waitForFunction(() => {
    const q = window.__sim?.quad;
    if (document.querySelector('#bf-status')?.textContent.includes('прерван')) {
      throw new Error(document.querySelector('#bf-status').textContent);
    }
    return q?.sitl && q.time > 5 && q.fc?.running && q.fc.radio?.linkUp && !q.crashed &&
      q.fc.fcTelemetry?.batteryV > 20 && q.fc.motorCmd?.length === 4 && !q.armed;
  }, null, { timeout: 95000, polling:100 });
  await page.goto(url);
  await page.click('#btn-start');
  await page.click('[data-drone="void"]');
  await page.click('#fleet-hangar-pro');
  const hangar = page.frameLocator('#quadro-h8 iframe');
  await hangar.locator('[data-gr="dest:betaflight"]:visible').first().click();
  await hangar.locator('#bf-stand[data-state=bench] [data-bf=start]').click();
  const link = hangar.locator('#bf-stand[data-state=link] input[readonly]');
  await checkMsp(await link.inputValue({timeout:75000}));
  await hangar.locator('#bf-stand[data-state=review] [data-bf=verify]').click();
  await hangar.locator('#bf-stand[data-state=verified]').waitFor({timeout:75000});
  assert.equal(load,0,'Настройка платы запустила полёт');
  await page.click('#quadro-h8 .h-apply');
  await page.locator('#quadro-h8').waitFor({state:'detached'});
  await page.waitForFunction(() => document.querySelector('#fleet-builds').value === 'h8-void');
  console.log('✓ Ангар PRO · MSP_FC_VARIANT = BTFL через WebSocket · проверка EEPROM');

  if (stadium && !(await page.locator('#qf-luzhniki').count())) {
    throw new Error('В этой версии нет карты «Лужники». Для «Дрифта» запустите npm run bf:window.');
  }
  const map = stadium ? '#qf-luzhniki' : '#qf-drift';
  await page.click(map);
  await page.locator('#qf-free[aria-pressed=true]').waitFor({state:'attached'});
  assert.equal(await page.getAttribute(map,'aria-pressed'), 'true');
  const controller = page.locator('#qf-fc');
  await controller.waitFor({state:'visible'});
  assert.match(await controller.innerText(), /Betaflight\s+SITL/i);
  assert.equal(await page.locator('select#qf-fc, #qf-controller select').count(), 0,
    'В этом режиме полётный контроллер должен быть фиксированным');
  await page.click('#qf-start');
  await ready();
  await page.locator('#bf-osd').waitFor();
  if (stadium) assert.equal(await page.evaluate(() => window.__sim.world.doc.name), 'Лужники');
  assert.ok(load > 0 && boot === load, 'Нет подтверждения старта SITL');
  console.log('✓ VOID · ' + (stadium ? 'Лужники' : 'Дрифт') + ' · активны SITL, телеметрия и экран OSD');
  const start = await height();
  const beforeArm = losses;
  await key('KeyP');
  // Set the synthetic stick at the instant we observe the firmware confirm ARM.
  // An extra CDP round trip on a software renderer can outlast the FC idle timeout.
  await page.waitForFunction(() => {
    const {quad} = window.__sim;
    if (!quad.armed || !quad.fc.motorCmd.every(m => m > 0)) return false;
    navigator.getGamepads()[0].axes[2] = -.18;
    return true;
  }, null, { polling:50 });
  const lift = await page.waitForFunction(y => {
    const {quad,input} = window.__sim;
    if (!input.gamepad.connected || !(input.sticks.throttle > .3 && quad.armed && quad.pos.y > y + .25)) return false;
    navigator.getGamepads()[0].axes[2] = -1;
    return { height:quad.pos.y };
  }, start, { polling:50 });
  const up = (await lift.jsonValue()).height;
  console.log('✓ ARM по P · синтетический TX16S · подъём ' + (up - start).toFixed(2) + ' м');
  await key('Escape');
  await page.locator('#menu[open]').waitFor();
  // A slow renderer may still be consuming data sent before the pause request.
  await page.waitForFunction(() => window.__sim.quad.fc?.running === false, null, {polling:50,timeout:10000});
  const pause = await time();
  await sleep(500);
  assert.equal(await time(), pause, 'На паузе идут часы SITL');
  await key('Escape');
  await page.waitForFunction(t => window.__sim.quad.time > t + .1 && window.__sim.quad.armed,
    pause, { polling:50 });
  await key('KeyP');
  await page.waitForFunction(() => !window.__sim.quad.armed &&
    window.__sim.quad.fc?.motorCmd.every(m => m === 0), null, { polling:50 });
  assert.equal(losses,beforeArm,'Потеря RX во время полёта. DISARM по P не подтверждён');
  console.log('✓ Esc · пауза и продолжение · DISARM');
  const previous = boot;
  await key('KeyR');
  const deadline = Date.now()+95000;
  while (boot === previous && Date.now()<deadline) await sleep(100);
  assert.ok(load === previous+1 && boot === load, 'R не запустил новый сеанс SITL');
  await ready();
  assert.ok(Math.abs(await height() - start) < .02, 'R не вернул дрон на старт');
  console.log('✓ R · повторный запуск с площадки');
  await key('KeyB');
  await page.waitForFunction(() => !document.querySelector('#bf-status').textContent.includes('ws://'));
  await ready();
  const resumed = await time();
  await page.waitForFunction(t => window.__sim.quad.time > t+.1 && window.__sim.quad.fc.radio.linkUp,
    resumed, { polling:100 });
  assert.deepEqual(errors, [], 'Ошибки страницы: ' + errors.join(', '));
  assert.equal(configSent,false,'Отправлен устаревший запрос настройки во время полёта');
  assert.equal((await (await fetch(url+'__quadro_bf/status')).json()).benchUrl,null);
  console.log('✓ B · стенд недоступен в полёте, связь и время сохранены');
}

async function main() {
  const source = assertInstalled();
  await mkdir(source.root, { recursive:true, mode:0o700 });
  const temp = await mkdtemp(join(source.root, '.window-'));
  const root = fileURLToPath(new URL('../../', import.meta.url));
  let vite, browser, page, url;
  try {
    // Reuse only the verified build. EEPROM, logs and browser storage are new.
    process.env.QUADRO_BF_HOME = temp;
    process.env.QUADRO_BF_RUNTIME = source.runtime;
    assertInstalled();
    vite = await createServer({
      root, cacheDir: join(temp, 'cache'), clearScreen:false,
      server: { host:'127.0.0.1', port:0, strictPort:false, open:false, hmr:false, watch:null },
    });
    await vite.listen();
    url = 'http://127.0.0.1:' + vite.httpServer.address().port + '/';
    browser = await chromium.launch({
      executablePath: process.env.FPV_CHROMIUM_PATH || undefined,
      args: ['--enable-unsafe-swiftshader'],
    });
    // Keep the normal CSS layout. Reduce only the drawing buffer on software
    // WebGL so stick updates stay within the real bridge's watchdog budget.
    page = await browser.newPage({ viewport:{ width:760, height:480 }, deviceScaleFactor:stadium ? .375 : .5 });
    await fly(page, url);
  } catch (e) {
    if (page) {
      const status = await page.evaluate(() =>
        document.querySelector('#bf-status')?.textContent || document.querySelector('#qf-controller')?.innerText
      ).catch(() => '');
      if (status) console.error(status);
    }
    throw e;
  } finally {
    await browser?.close();
    try {
      // The WebSocket closes before Unload has released the firmware files.
      if (url) for (let i = 0; i < 150; i++) {
        const response = await fetch(url + '__quadro_bf/status', { signal: AbortSignal.timeout(3000) });
        if (!response.ok || !(await response.json()).busy) break;
        if (i === 149) throw new Error('SITL всё ещё работает. Временный профиль сохранён в ' + temp);
        await sleep(100);
      }
    } finally {
      await vite?.close();
    }
    await rm(temp, { recursive:true, force:true });
  }
}

main().catch(e => {
  console.error('Проверка окна QUADRO не пройдена. ' + (e.stack || e.message));
  if (/executable|playwright install/i.test(e.message)) console.error('Установите Chromium командой npm run qa:install');
  process.exitCode = 1;
});
