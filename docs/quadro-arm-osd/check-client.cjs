'use strict';
// A separate Vite port and Electron profile. No changes to the installed app,
// the user's server.json, their origin storage or their transmitter profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const root = resolve(__dirname, '../..');
const { setTimeout: delay } = require('node:timers/promises');

async function launch() {
  const { createServer } = await import('vite');
  const runtime = require(join(root, 'desktop-mac/node_modules/electron'));
  const temp = fs.mkdtempSync(join(tmpdir(), 'quadro-arm-'));
  const profile = join(temp, 'profile');
  let server;
  try {
    server = await createServer({ root, cacheDir:join(temp, 'cache'), clearScreen:false,
      server:{ host:'127.0.0.1', port:5198, strictPort:false, open:false } });
    await server.listen();
    const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/';
    fs.mkdirSync(profile);
    fs.writeFileSync(join(profile,'server.json'), JSON.stringify({url}));
    const child = spawn(runtime, [__filename], {
      env:{ ...process.env, QUADRO_ARM_QA:profile }, stdio:'inherit',
      timeout:180000, killSignal:'SIGKILL',
    });
    const [code] = await once(child, 'exit');
    process.exitCode = code ?? 1;
  } finally {
    await server?.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
}

async function verify(profile) {
  const { createClient } = require('../../desktop-mac/app/window.cjs');
  const client = createClient(profile, { quit:() => {}, reveal:() => {} });
  async function wait(fn, label, timeout=22000) {
    const end = Date.now()+timeout;
    do {
      if (await fn()) return;
      await delay(80);
    } while (Date.now() < end);
    throw new Error('Время ожидания истекло — ' + label);
  }
  await client.start();
  await wait(() => client.game()?.getURL() && !client.game().isLoadingMainFrame(), 'игра');
  const wc = client.game();
  const js = code => wc.executeJavaScript(code,true);
  const poll = (code,label,ms) => wait(() => js(code),label,ms);
  const click = id => js('document.getElementById(' + JSON.stringify(id) + ').click()');
  wc.focus();
  function press(keyCode,modifiers=[]) {
    for (const type of ['keyDown','keyUp']) wc.sendInputEvent({type,keyCode,modifiers});
  }
  if (await js('!!document.querySelector("#qa-intro")')) press('Escape');
  await poll('!document.querySelector("#qa-intro") && document.querySelector("#btn-start")?.offsetWidth > 0','главное меню');
  // Replace only the browser device boundary in this temporary renderer.
  // Read __sim for observations, never to set flight state.
  await js(`window.testPad = { id:"TX16S QA", connected:true, mapping:"", index:1,
    axes:[0,0,-1,0,-1,1,0,0],buttons:[] };
    Object.defineProperty(navigator,'getGamepads',{value:()=>[null,window.testPad]}); true`);
  await click('btn-start');
  await click('qf-sprint');
  await poll('document.querySelector("#qf-start")?.disabled===false', 'Спринт');
  await click('qf-free');
  await click('qf-start');
  await poll('window.__sim?.quad.time>0 && window.__sim.input.gamepad.armLevel===false', 'полёт, CH5 OFF',60000);
  assert.equal(await js('window.__sim.timer===null && !window.__sim.quad.armed'),true);
  assert.equal(await js(`document.fonts.ready.then(() => getComputedStyle(document.getElementById("osd-arm")).fontFamily.includes("QUADRO OSD") &&
    [...document.fonts].some(f=>f.family.includes("QUADRO OSD") && f.status==="loaded"))`),true);
  press('P',['meta']);
  await delay(350);
  assert.equal(await js('window.__sim.quad.armed'),false);
  await js('window.testPad.axes[2]=0');
  await poll('window.__sim.input.sticks.throttle>.4','высокий газ');
  press('P');
  await poll('window.__sim.input.warn==="THROTTLE HIGH" && !window.__sim.quad.armed','блокировка по газу');
  await js('window.testPad.axes[2]=-1');
  await poll('window.__sim.input.sticks.throttle===0 && !window.__sim.quad.armed','газ сброшен');
  press('P');
  await poll('window.__sim.quad.armed && window.__sim.quad.flightTime>.12','P, CH5 OFF');
  const ground = await js('window.__sim.quad.pos.y');
  await js('window.testPad.axes[2]=.04');
  await poll('window.__sim.quad.pos.y > '+(ground+.3),'отрыв от площадки');
  press('P');
  await poll('!window.__sim.quad.armed','P выключает моторы');
  await js('window.testPad.axes[2]=-1');
  press('R');
  await poll('window.__sim.quad.flightTime===0 && window.__sim.input.sticks.throttle===0','сброс');
  await js('window.testPad.axes[4]=1');
  await poll('window.__sim.quad.armed','CH5 ON');
  await js('window.testPad.axes[4]=-1');
  await poll('!window.__sim.quad.armed','CH5 OFF');
  console.log('Electron · проверены шрифт, блокировка по газу, P, взлёт и тумблер виртуального TX16S');
  client.win.destroy();
}

if (!process.versions.electron) {
  launch().catch(error => { console.error(error); process.exitCode=1; });
} else {
  const { app } = require('electron');
  const profile = process.env.QUADRO_ARM_QA;
  assert.ok(profile && fs.existsSync(join(profile,'server.json')));
  app.setPath('userData',profile);
  app.setPath('sessionData',profile);
  app.enableSandbox();
  app.on('window-all-closed',()=>{});
  app.whenReady().then(()=>verify(profile)).then(()=>app.exit(0)).catch(e=>{
    console.error(e);
    app.exit(1);
  });
}
