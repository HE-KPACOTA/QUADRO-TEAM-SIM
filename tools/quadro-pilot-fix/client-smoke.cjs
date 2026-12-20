'use strict';
// Developer-only Electron check. Uses a new browser session and never registers a pilot.
const {app}=require('electron');
const {mkdtempSync,writeFileSync,mkdirSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const {launcher}=require('../../desktop-mac/app/local-server.cjs');
const {createClient}=require('../../desktop-mac/app/window.cjs');
const folder=mkdtempSync(join(tmpdir(),'quadro-connect-'));
app.setPath('userData',folder);
app.setPath('sessionData',folder);
app.enableSandbox();
app.on('window-all-closed',()=>{});
const local=launcher();
let client;
async function until(test,stage){
  for(let i=0;i<220;i++){
    if(await test())return;
    await wait(100);
  }
  throw Error('Не пройдена проверка · '+stage);
}
app.whenReady().then(async()=>{
  const {desktop,probe}=await import('./profile-probe.mjs');
  const front=desktop();
  writeFileSync(join(folder,'server.json'),JSON.stringify({url:front.origin+'/'}));
  client=createClient(folder,{prepare:local.prepare,quit:()=>{},reveal:()=>{}});
  await client.start();
  if(!client.game())throw Error('Игра не запущена. Проверьте npm run profile:verify.');
  await probe(front.origin);
  const js=code=>client.game().executeJavaScript(code);
  const root="document.querySelector('#quadro-pilot-dialog>div')?.shadowRoot";
  await until(()=>js("document.querySelectorAll('#quadro-pilot-button').length===1"),'единственная кнопка');
  await js("document.querySelector('#quadro-pilot-button').click()");
  await until(()=>js("!!"+root+"?.querySelector('.qAuth [data-go=login][data-id=register]') || !!"+root+"?.querySelector('.qAuth')"),'вход');
  await js(root+".querySelector('[data-id=register][data-go=login]').click()");
  await until(()=>js("!!"+root+".querySelector('[name=handle]')"),'регистрация');
  await js(root+".querySelector('[data-act=\"shell.exit\"]').click()");
  await until(()=>js("!document.querySelector('#quadro-pilot-dialog').open"),'возврат в игру');
  console.log('OK · Electron · окно игры → гостевой профиль → форма регистрации → возврат в игру');
}).catch(e=>{console.error(e.message);process.exitCode=1;}).finally(async()=>{
  if(client&&!client.win.isDestroyed())client.win.destroy();
  await local.stop();
  app.exit(process.exitCode||0);
});
