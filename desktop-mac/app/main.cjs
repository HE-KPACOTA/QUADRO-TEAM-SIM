'use strict';
const { app, Menu, shell, dialog } = require('electron');
const { join } = require('node:path');
const fs = require('node:fs');
const { createClient } = require('./window.cjs');
const { configPath,readServer } = require('./config.cjs');
const { backup,endpoint,bundled } = require('./packaged.cjs');
const { manager } = require('./update.cjs');
const { version,quadroABI:abi } = require('./package.json');
const name='QUADRO.TEAM SIM', embedded=app.isPackaged;
app.setName(name);
if(process.platform==='win32' && embedded)app.setAppUserModelId('team.quadro.sim.desktop');
const checking=embedded&&process.argv.includes('--quadro-self-test');
const folder=checking?fs.mkdtempSync(join(app.getPath('temp'),'QUADRO-qa-')):join(app.getPath('appData'),name);
if(checking){
  setTimeout(()=>app.exit(71),90000).unref();
  app.on('quit',()=>{try{fs.rmSync(folder,{recursive:true,force:true})}catch{}});
}
fs.mkdirSync(folder,{recursive:true,mode:0o700});
app.setPath('userData',folder);
app.setPath('sessionData',folder);
app.enableSandbox();
let client,local,updates,closing=false;

function quit(){
  if(closing)return;
  closing=true;
  updates?.stop();
  client?.permitClose();
  // Stop the owned worker before closing the session. A second quit is harmless.
  Promise.resolve(local?.stop()).then(()=>app.quit(),()=>app.exit(1));
}
function requestQuit(){
  if(closing)return;
  if(embedded && client && !client.win.isDestroyed())void client.requestQuit();
  else quit();
}
function foreground(){
  if(!client || client.win.isDestroyed())return;
  if(client.win.isMinimized())client.win.restore();
  client.win.show(); client.win.focus();
}
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',foreground);
  app.on('activate',foreground);
  app.on('window-all-closed',quit);
  app.on('before-quit',e=>{if(!closing){e.preventDefault();requestQuit();}});
  app.whenReady().then(async()=>{
    const root=join(process.resourcesPath,'quadro-runtime');
    if(embedded) {
      // Snapshot before opening Electron's persistent storage for the first time.
      backup(folder);
      const pem=join(process.resourcesPath,'quadro-updates.pub');
      if(!checking && fs.existsSync(pem)){
        try {
          updates=manager(join(folder,'updates','abi-'+abi),{
            publicKey:fs.readFileSync(pem,'utf8'),version,abi,
          });
        } catch {console.warn('QUADRO · используется встроенная версия');}
      }
    }
    local=embedded?bundled(root,updates,()=>{if(!closing)client?.failed()},checking?folder:undefined):require('./local-server.cjs').launcher();
    const reveal=()=>shell.showItemInFolder(configPath(folder));
    async function onReady(game,url){
      if(checking) {
        try {
          const ok=await game.executeJavaScript(`(async()=>{
            const response=await fetch('/__quadro_bf/status',{cache:'no-store'});
            const state=await response.json();
            for(let i=0;i<60;i++){
              if(state.ready && document.querySelector('#qm-board .pro-top') &&
                 document.querySelectorAll('#qm-exit').length===1 &&
                 document.querySelector('#pro-quick') && document.querySelector('#quadro-pilot-button') &&
                 document.querySelector('#qm-map-editor') && !window.require) return true;
              await new Promise(r=>setTimeout(r,200));
            }
            return false;
          })()`);
          if(!ok)throw Error('desktop smoke');
          await local.stop();
          app.exit(0);
        } catch {await local.stop();app.exit(72);}
        return;
      }
      if(!updates||!url.startsWith('http:'))return;
      // Do not acknowledge a broken update on the DOM-ready event alone.
      for(let n=0;n<40&&!closing&&!game.isDestroyed();n++){
        await new Promise(resolve=>setTimeout(resolve,300));
        try {
          if(await game.executeJavaScript("!!document.querySelector('#qm-board .pro-top') && !!document.querySelector('#pro-quick') && !!document.querySelector('#qm-exit')")){
            await updates.ready();return;
          }
        } catch {return;}
      }
    }
    client=createClient(folder,{reveal,prepare:local.prepare,quit,embedded,onReady,
      checking,getAddress:embedded?endpoint:readServer});
    const mac=process.platform==='darwin';
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {label:name,submenu:[
        {label:mac?'Показать server.json в Finder':'Показать server.json в Проводнике',accelerator:'CmdOrCtrl+,',click:reveal},
        {type:'separator'},
        ...(mac?[{label:'Скрыть '+name,role:'hide'}]:[]),
        {label:'Выйти из '+name,...(mac?{accelerator:'Command+Q'}:{}),click:requestQuit},
      ]},
      {label:'Правка',submenu:[
        {role:'cut',label:'Вырезать'},{role:'copy',label:'Копировать'},
        {role:'paste',label:'Вставить'},{role:'selectAll',label:'Выбрать всё'},
      ]},
      {label:'Окно',submenu:[
        {label:'Переключить полный экран',accelerator:mac?'Control+Command+F':'F11',click:client.toggle},
      ]},
    ]));
    await client.start();
  }).catch(err=>{
    console.error(err);
    if(checking)return app.exit(73);
    dialog.showErrorBox(name,'Не удалось подготовить клиент. Проверьте доступ к папке данных и свободное место. Ваш профиль не удалён.');
    quit();
    process.exitCode=1;
  });
}
