'use strict';
const { BrowserWindow, WebContentsView, ipcMain, session, dialog, clipboard, shell:systemShell } = require('electron');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { readServer, allowed, allowExport, shortcut } = require('./config.cjs');

const { benchAction } = require('./bench.cjs');

const statusFile = join(__dirname, 'status.html');
const mac = process.platform === 'darwin';
const isolated = {
  nodeIntegration:false, contextIsolation:true, sandbox:true, webSecurity:true,
  webviewTag:false, navigateOnDragDrop:false, allowRunningInsecureContent:false,
};
function exitPrompt(language) {
  const [message, cancel, confirm] = language === 'en'
    ? ['Quit QUADRO.TEAM SIM?', 'Cancel', 'Quit']
    : language === 'be' ? ['Выйсці з гульні?', 'Скасаваць', 'Выйсці']
      : ['Выйти из игры?', 'Отмена', 'Выйти'];
  return { type:'question', title:'QUADRO.TEAM SIM', message,
    buttons:[cancel, confirm], defaultId:0, cancelId:0 };
}
function createClient(folder, { reveal, quit, prepare, embedded=false, checking=false, getAddress=readServer, onReady, ask = dialog.showMessageBox }) {
  const win = new BrowserWindow({
    ...(embedded && process.platform==='win32' ? {icon:join(process.resourcesPath,'QUADRO.ico')} : {}),
    show:false, width:1280, height:800, minWidth:680, minHeight:480,
    title:'QUADRO.TEAM SIM', backgroundColor:'#f6f7fa',
    autoHideMenuBar:true, fullscreenable:!mac,
    webPreferences:{ ...isolated, preload:join(__dirname, 'bridge.cjs') },
  });
  const shell = win.webContents;
  if (embedded) shell.setUserAgent(shell.getUserAgent()+' QuadroDesktop/1');
  const store = session.fromPartition('persist:quadro');
  let view, target = '', origin = '', pending, busy = false, closed = false;
  const full = () => mac ? win.isSimpleFullScreen() : win.isFullScreen();
  function setFull(value) {
    // Simple fullscreen keeps Escape available for the intro and pause.
    if (mac) win.setSimpleFullScreen(value);
    else win.setFullScreen(value);
    resize();
  }
  function toggle() { if (!closed) setFull(!full()); }
  let closing=false,confirming=false;
  async function requestQuit(language='ru') {
    if (confirming || closing || closed) return;
    if (!view?.getVisible()) {closing=true;quit();return;}
    confirming=true;
    try {
      const answer=await ask(win,exitPrompt(language));
      if (!closed && answer.response===1) {closing=true;quit();}
    } finally {confirming=false;}
  }
  if(embedded)win.on('close',e=>{
    if(!closing && !closed) { e.preventDefault(); void requestQuit(); }
  });
  function protectKeys(contents) {
    contents.on('before-input-event', (event, input) => {
      const action = shortcut(input);
      if (!action) return;
      event.preventDefault();
      if (input.isAutoRepeat) return;
      if (action === 'fullscreen') toggle();
      if (action === 'quit') embedded?void requestQuit():quit();
      if (action === 'reveal') reveal();
    });
  }
  protectKeys(shell);
  shell.on('will-frame-navigate', event => event.preventDefault());
  shell.setWindowOpenHandler(() => ({ action:'deny' }));
  shell.on('will-attach-webview', event => event.preventDefault());
  function resize() {
    if (!view || closed || win.isDestroyed()) return;
    const [width, height] = win.getContentSize();
    view.setBounds({ x:0, y:0, width, height });
  }
  win.on('resize', resize);
  win.on('enter-full-screen', resize);
  win.on('leave-full-screen', resize);
  win.on('focus', () => { if (view?.getVisible()) view.webContents.focus(); });

  function update(type) {
    if (!closed) shell.send('quadro:state', { type, url:target });
  }
  function removeGame() {
    const old = view;
    view = null;
    if (!old) return;
    if (!win.isDestroyed()) win.contentView.removeChildView(old);
    if (!old.webContents.isDestroyed()) old.webContents.close({ waitForBeforeUnload:false });
  }
  function cancel() {
    if (pending) {
      clearTimeout(pending.timer);
      pending.abort.abort();
      pending = null;
    }
  }
  function fail(type) {
    if (closed || closing) return;
    cancel();
    removeGame();
    busy = false;
    shell.focus();
    update(type);
  }

  // Permission prompts and requests for other origins are not needed by this simulator.
  store.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  store.setPermissionCheckHandler(() => false);
  store.webRequest.onBeforeRequest((request, done) => {
    const { url, resourceType } = request;
    const localData = /^(data:|blob:)/.test(url) && resourceType !== 'mainFrame';
    if(checking && (url.startsWith(origin+'/api/social/') || url===origin+'/__quadro_pilot/bridge'))return done({cancel:true});
    done({ cancel:resourceType === 'subFrame' || !(localData || allowed(url, origin, true)) });
  });
  const download = (event, item, source) => {
    if (!source || source !== view?.webContents ||
        !allowExport(origin, source.getURL(), item.getURL(), item.getFilename(), item.getMimeType())) {
      event.preventDefault();
      return;
    }
    const csv = item.getFilename().endsWith('.csv');
    const label=csv?'Таблица QUADRO':item.getFilename().endsWith('.workshop.quadro.json')?'Сборка QUADRO':'Карта QUADRO';
    item.setSaveDialogOptions({ title:'Сохранить файл QUADRO', filters:[{ name:label, extensions:[csv?'csv':'json'] }] });
  };
  store.on('will-download', download);

  async function connect() {
    if (closed || busy || view) return;
    busy = true;
    target = '';
    try {
      target = getAddress(folder);
      origin = new URL(target).origin;
    } catch { fail('config'); return; }
    update('connecting');
    if(prepare) {
      try { await prepare(target); }
      catch(e) {
        const known=['config','localBusy','localFailed','localConfig','localDb','localTimeout','localOrigin'];
        return fail(known.includes(e.message)?e.message:'localFailed');
      }
      if(closed)return;
    }
    const task = { abort:new AbortController(), timer:setTimeout(() => fail('timeout'), 18000) };
    pending = task;
    // A different Vite project may be listening on the same local port.
    try {
      const response = await store.fetch(target, {
        signal:task.abort.signal, redirect:'error', cache:'no-store',
        headers:{ Accept:'text/html' },
      });
      if (pending !== task) return;
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
        fail('wrong'); return;
      }
      const text = await response.text();
      if (pending !== task) return;
      if (!/<title>\s*QUADRO\.TEAM SIM\s*<\/title>/i.test(text) || !/id=["']start-overlay["']/.test(text)) {
        fail('wrong'); return;
      }
    } catch {
      if (pending === task) fail('offline');
      return;
    }
    const current = new WebContentsView({
      webPreferences:{
        ...isolated, session:store, autoplayPolicy:'no-user-gesture-required',
        preload:join(__dirname, 'exit-button.cjs'),
      },
    });
    view = current;
    const game = current.webContents;
    if (embedded) game.setUserAgent(game.getUserAgent()+' QuadroDesktop/1');
    const active = () => !closed && current === view;
    protectKeys(game);
    game.ipc.handle('quadro:bench', (event, action, address) => {
      const frame = event.senderFrame;
      const source = () => !closing && active() && current.getVisible() && !game.isDestroyed() &&
        event.sender === game && frame && frame === game.mainFrame ? frame.url : null;
      return benchAction({
        action, address, origin, source,
        open:url => systemShell.openExternal(url),
        copy:value => clipboard.writeText(value),
      });
    });
    let asking = false;
    // Scoped to this game view. No renderer can quit without native confirmation.
    game.ipc.on('quadro:confirm-quit', async (event, language) => {
      const frame = event.senderFrame;
      const valid = () => active() && current.getVisible() && !game.isDestroyed() &&
        frame && frame === game.mainFrame && allowed(frame.url, origin);
      if (asking || !valid()) return;
      if (embedded) { await requestQuit(language); return; }
      asking = true;
      try {
        const answer = await ask(win, exitPrompt(language));
        if (answer.response === 1 && valid()) quit();
      } catch (error) {
        if (active()) console.error('Exit dialog failed', error);
      } finally { asking = false; }
    });
    current.setVisible(false);
    win.contentView.addChildView(current);
    resize();
    game.setWindowOpenHandler(() => ({ action:'deny' }));
    game.on('will-attach-webview', event => event.preventDefault());
    for (const eventName of ['will-frame-navigate', 'will-redirect']) {
      game.on(eventName, event => {
        if (!event.isMainFrame || !allowed(event.url, origin)) event.preventDefault();
      });
    }
    game.on('did-fail-load', (_event, code, _desc, _url, main) => {
      if (main && code !== -3 && active()) fail('offline');
    });
    game.on('did-navigate', (_event, _url, status) => {
      if (status >= 400 && active()) fail('wrong');
    });
    game.on('render-process-gone', () => { if (active()) fail('crash'); });
    game.once('dom-ready', () => {
      if (!active()) return;
      cancel();
      busy = false;
      resize();
      current.setVisible(true);
      game.focus();
      if(onReady)onReady(game,target);
    });
    try { await game.loadURL(target); }
    catch { if (active() && pending === task) fail('offline'); }
  }

  const handlers = { 'quadro:retry':connect, 'quadro:reveal':reveal };
  const dispose = [];
  for (const [channel, fn] of Object.entries(handlers)) {
    const receive = event => {
      if (!closed && event.sender === shell && event.senderFrame === shell.mainFrame &&
          event.senderFrame.url === pathToFileURL(statusFile).href) void fn();
    };
    ipcMain.on(channel, receive);
    dispose.push(() => ipcMain.off(channel, receive));
  }
  win.on('closed', () => {
    closed = true;
    cancel();
    removeGame();
    store.off('will-download', download);
    for (const off of dispose) off();
  });
  async function start() {
    await win.loadFile(statusFile);
    if (closed) return;
    win.show();
    setFull(true);
    await connect();
  }
  return { win, start, toggle, full, requestQuit, permitClose:()=>{closing=true}, failed:()=>fail('localFailed'), game:() => view?.webContents };
}
module.exports = { createClient };
