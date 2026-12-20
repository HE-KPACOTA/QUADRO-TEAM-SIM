'use strict';
const { app, Menu, shell } = require('electron');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const { createClient } = require('./window.cjs');
const { configPath } = require('./config.cjs');

const name = 'QUADRO.TEAM SIM';
app.setName(name);
const folder = join(app.getPath('appData'), name);
mkdirSync(folder, { recursive:true, mode:0o700 });
app.setPath('userData', folder);
app.setPath('sessionData', folder);
app.enableSandbox();
let client;
const local=require('./local-server.cjs').launcher();
let quitting=false;
app.on('before-quit',event=>{
  if(!local.active())return;
  event.preventDefault();
  if(quitting)return;
  quitting=true;
  local.stop().then(()=>app.quit()).catch(()=>app.exit(1));
});

function foreground() {
  if (!client || client.win.isDestroyed()) return;
  if (client.win.isMinimized()) client.win.restore();
  client.win.show();
  client.win.focus();
}

if (process.platform === 'darwin' && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', foreground);
  app.on('activate', foreground);
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    const reveal = () => shell.showItemInFolder(configPath(folder));
    client = createClient(folder, { reveal, prepare:local.prepare, quit:() => app.quit() });
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label:name, submenu:[
        { label:'Показать server.json в Finder', accelerator:'Command+,', click:reveal },
        { type:'separator' },
        { label:'Скрыть ' + name, role:'hide' },
        { label:'Выйти из ' + name, role:'quit', accelerator:'Command+Q' },
      ] },
      { label:'Правка', submenu:[
        { role:'cut', label:'Вырезать' }, { role:'copy', label:'Копировать' },
        { role:'paste', label:'Вставить' }, { role:'selectAll', label:'Выбрать всё' },
      ] },
      { label:'Окно', submenu:[
        { label:'Переключить полный экран', accelerator:'Control+Command+F', click:client.toggle },
      ] },
    ]));
    await client.start();
  }).catch(error => {
    console.error(error);
    app.exit(1);
  });
}
