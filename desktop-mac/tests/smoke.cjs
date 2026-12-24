'use strict';
// A separate Electron process and temporary profile. The shipping client never
// accepts a test switch or an arbitrary URL from command-line arguments.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawnSync } = require('node:child_process');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
if (!process.versions.electron) {
  const profile = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'quadro-check-'));
  try {
    const result = spawnSync(require('electron'), [__filename], {
      env:{ ...process.env, QUADRO_CHECK_HOME:profile, QUADRO_CHECK_GAME:process.argv[2] || '' },
      stdio:'inherit', timeout:150000, killSignal:'SIGKILL',
    });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally { fs.rmSync(profile, { recursive:true, force:true }); }
} else {
  const { app } = require('electron');
  const profile = process.env.QUADRO_CHECK_HOME;
  const real = process.env.QUADRO_CHECK_GAME;
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
  app.enableSandbox();
  app.on('window-all-closed', () => {});
  app.whenReady().then(() => verify(profile, real)).then(() => {
    console.log('QUADRO · проверка Electron пройдена');
    app.exit(0);
  }).catch(err => { console.error(err); app.exit(1); });
}

async function until(check, label, timeout=10000) {
  const end = Date.now()+timeout;
  do {
    if (await check()) return;
    await wait(100);
  } while (Date.now() < end);
  throw new Error('Время ожидания истекло — ' + label);
}
async function verify(profile, real) {
  const { createClient } = require('../app/window.cjs');
  const { configPath, parseURL } = require('../app/config.cjs');
  const configure = url => fs.writeFileSync(configPath(profile), JSON.stringify({url}));
  let opened = 0, quit = 0;
  const prompts = [];
  // Keep the Mac dialog out of automated runs. Cancel once, then confirm.
  const ask = async (_window, options) => {
    prompts.push(options);
    return { response:prompts.length === 2 ? 1 : 0 };
  };
  let mode = 'wrong';
  const server = http.createServer((req, res) => {
    res.setHeader('content-type','text/html');
    if (mode === 'wrong') return res.end('<title>Other project</title>');
    res.end('<title>QUADRO.TEAM SIM</title><main id="start-overlay">test</main>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const local = 'http://127.0.0.1:'+server.address().port+'/';
  configure('file:///tmp/x');
  const c = createClient(profile, {reveal:() => opened++, quit:() => quit++, ask});
  const shell = js => c.win.webContents.executeJavaScript(js);
  const state = name => until(async () => (await shell('document.body.dataset.state')) === name, name);
  const retry = () => shell('document.getElementById("retry").click()');
  const mac = process.platform === 'darwin';
  await c.start();
  await state('config');
  if (mac) assert.equal(c.full(), true);
  await shell('document.getElementById("reveal").click()');
  await until(() => opened === 1,'настройки');
  configure(local);
  await retry();
  await state('wrong');
  mode = 'game';
  configure(real ? parseURL(real) : local);
  await retry();
  await until(() => c.game()?.getURL() && !c.game().isLoadingMainFrame(), 'загрузка игры', 24000);
  const wc = c.game();
  const js = code => wc.executeJavaScript(code);
  assert.equal(await js('typeof require + "/" + typeof window.quadro + "/" + typeof process'), 'undefined/undefined/undefined');
  assert.equal(await js('typeof window.quadroBench'), 'undefined');
  assert.equal(await js('!!document.querySelector("#start-overlay")'), true);
  assert.equal(await js('typeof navigator.getGamepads'), 'function');
  assert.equal(await js('!!document.createElement("canvas").getContext("webgl2")'), true);
  console.log('Проверены подключение, изоляция, WebGL 2 и Gamepad API');
  wc.focus();
  await js("window.quadroTestKeys=[];window.addEventListener('keydown',e=>window.quadroTestKeys.push(e.code),true)");
  function key(keyCode,modifiers=[]) {
    for (const type of ['keyDown','keyUp']) wc.sendInputEvent({type,keyCode,modifiers});
  }
  key('F',['control','meta']);
  await wait(350);
  assert.equal(await js('window.quadroTestKeys.includes("KeyF")'),false);
  if (mac) await until(() => !c.full(), 'оконный режим');
  key('F',['control','meta']);
  await wait(350);
  if (mac) await until(() => c.full(), 'полный экран');
  // The actual intro consumes the skip key in a capture listener registered
  // before ours. Verify the resulting screen when that listener is active.
  const intro = await js('!!document.querySelector("#qa-intro")');
  key('Escape');
  await until(() => js(intro ? '!document.querySelector("#qa-intro")' :
    'window.quadroTestKeys.includes("Escape")'), 'Escape');
  if (mac) assert.equal(c.full(),true);
  key('F');
  key('Space');
  await until(() => js('window.quadroTestKeys.includes("KeyF") && window.quadroTestKeys.includes("Space")'),'F и пробел');
  if (real) {
    await until(() => js('!document.querySelector("#qa-intro") && document.querySelector("#btn-start")?.offsetWidth > 0'), 'главное меню');
    const point = await js(`(() => {
      const b = document.getElementById('qm-exit');
      const r = b.getBoundingClientRect();
      const x = Math.floor(r.left + r.width / 2), y = Math.floor(r.top + r.height / 2);
      if (r.bottom > innerHeight || r.top < document.getElementById('qm-map-editor').getBoundingClientRect().bottom ||
          !b.contains(document.elementFromPoint(x, y)) || b.innerText.trim() !== 'Выйти из игры') return null;
      b.click();
      return { x, y };
    })()`);
    assert.ok(point, 'Кнопка выхода должна быть видна под редактором');
    await wait(120);
    assert.equal(prompts.length, 0, 'Программный клик отклонён');
    for (const type of ['mouseDown','mouseUp']) wc.sendInputEvent({type, ...point, button:'left', clickCount:1});
    await until(() => prompts.length === 1, 'диалог выхода');
    assert.equal(prompts[0].defaultId, prompts[0].cancelId);
    assert.deepEqual(prompts[0].buttons, ['Отмена', 'Выйти']);
    assert.equal(quit, 0, 'Отмена сохраняет игру');
    await js('document.getElementById("qm-exit").focus()');
    key('Space');
    await until(() => quit === 1, 'подтверждение выхода с клавиатуры');
    console.log('Выход из меню, отмена и подтверждение проверены');
    await js('document.getElementById("qm-options-btn").click()');
    await until(() => js('document.getElementById("qm-dialog").open'), 'настройки');
    console.log('Главное меню и настройки игры доступны');
    const click = id => js('document.getElementById(' + JSON.stringify(id) + ').click()');
    await click('qm-done');
    await click('btn-start');
    await until(() => js('!!document.getElementById("qf-drift")'), 'карта Дрифт');
    await click('qf-drift');
    await until(() => js('document.getElementById("qf-start")?.disabled === false'), 'выбор карты', 25000);
    assert.equal(await js('document.getElementById("qf-free").getAttribute("aria-pressed")'), 'true');
    await click('qf-start');
    await until(() => js('window.__sim?.quad?.time > 0'), 'свободный полёт', 45000);
    assert.equal(await js('document.getElementById("qm-exit").getClientRects().length'), 0);
    const flightReady = armed => js(`(() => {
      const q = window.__sim.quad;
      const osd = document.getElementById('bf-osd');
      const status = document.getElementById('bf-status');
      return q.sitl && q.time > 5 && q.fc?.running && q.fc.radio?.linkUp &&
        q.fc.fcTelemetry?.batteryV > 0 && q.armed === ${armed} &&
        q.fc.motorCmd?.length === 4 && q.fc.motorCmd.every(m => ${armed} ? m > 0 : m === 0) &&
        osd?.offsetWidth > 0 && osd.offsetHeight > 0 && osd.width > 1 && osd.height > 1 &&
        status?.textContent.includes('SITL') && (!${armed} || status.textContent.includes('LQ'));
    })()`);
    await until(() => flightReady(false), 'SITL, экран OSD и остановленные моторы', 45000);
    key('F',['control','meta']);
    await wait(350);
    assert.equal(await flightReady(false), true, 'Полноэкранный режим не включает моторы');
    key('F',['control','meta']);
    await wait(350);
    if (mac) assert.equal(c.full(),true);
    assert.equal(await flightReady(false), true, 'Возврат в полный экран не включает моторы');
    key('P');
    await until(() => flightReady(true), 'четыре работающих мотора и LQ на HUD');
    key('Escape');
    await until(() => js('document.getElementById("menu").open'), 'пауза');
    if (mac) assert.equal(c.full(),true);
    key('Escape');
    await until(() => js('!document.getElementById("menu").open'), 'возврат в полёт');
    console.log('Проверены свободный полёт, моторы, пауза и продолжение');
  }
  const old = wc.getURL();
  await js('window.location.href="https://invalid.example/"');
  await wait(200);
  assert.equal(wc.getURL(),old);
  const beforeQuit = quit;
  key('Q',['meta']);
  await until(() => quit === beforeQuit + 1, 'Cmd+Q');
  if (!real) {
    await js('localStorage.quadroTest="saved"');
    const hangar = new URL('quadro-hangar-v8.html',local).href;
    await js('location.href='+JSON.stringify(hangar));
    await until(() => wc.getURL() === hangar && !wc.isLoadingMainFrame(), 'Ангар PRO');
    assert.deepEqual(await js('Object.keys(window.quadroBench).sort()'),['copy','open']);
    // The local fixture has no bench. No request may launch a browser or touch the clipboard.
    assert.equal(await wc.executeJavaScript("quadroBench.open('https://invalid.example/')", true),false);
    assert.equal(await wc.executeJavaScript("quadroBench.copy('ws://127.0.0.1:57801')", true),false);
    const editor = new URL('map-editor/index.html',local).href;
    await js('location.href='+JSON.stringify(editor));
    await until(() => wc.getURL() === editor && !wc.isLoadingMainFrame(), 'редактор');
    assert.equal(await js('document.querySelector("#qm-exit") === null'), true);
    assert.equal(await js('typeof window.quadroBench'), 'undefined');
    assert.equal(await js('localStorage.quadroTest'), 'saved');
    await new Promise(resolve => server.close(resolve));
    wc.reload();
    await state('offline');
    assert.equal(c.game(), undefined);
  } else server.close();
  c.win.destroy();
}
