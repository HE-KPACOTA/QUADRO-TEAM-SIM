'use strict';
// The client alone adds the fifth action. Do not expose Electron APIs to the
// server page. A normal button emits trusted clicks for mouse, Enter and Space.
const { contextBridge, ipcRenderer } = require('electron');

// The Hangar is a separate top-level page in Electron. Offer only two
// gesture-bound operations there, never raw clipboard, IPC or shell access.
if (process.isMainFrame && location.protocol === 'http:' &&
    ['localhost','127.0.0.1','[::1]'].includes(location.hostname) &&
    location.href === location.origin + '/quadro-hangar-v8.html') {
  const invoke = async (action, address) => {
    if (!navigator.userActivation?.isActive || typeof address !== 'string' || address.length > 32) return false;
    try { return await ipcRenderer.invoke('quadro:bench', action, address) === true; }
    catch { return false; }
  };
  contextBridge.exposeInMainWorld('quadroBench', {
    copy:address => invoke('copy', address),
    open:address => invoke('open', address),
  });
}

window.addEventListener('DOMContentLoaded', () => {
  const board = document.querySelector('#start-overlay > #qm-board');
  if (!board || !board.querySelector('#btn-start') || board.querySelector('#qm-exit')) return;
  const style = document.createElement('style');
  style.textContent = `
    #qm-exit {
      position:absolute; top:calc(829 * 100% / 941); left:calc(50 * 100% / 1672);
      width:calc(592 * 100% / 1672); height:calc(100 * 100% / 941);
      background:transparent; color:#08090a; padding:0; border:0;
      filter:drop-shadow(0 .3cqw .38cqw #141f302e) drop-shadow(0 .05cqw .07cqw #10121a30);
    }
    #qm-exit:hover .qm-editor-face { background:#fff3f4 }
    #qm-exit:active .qm-editor-face { background:#eee }
    #qm-exit:focus-visible { outline:3px solid #162334; outline-offset:3px }
    #qm-board.qm-no-art #qm-exit { position:static; width:auto; height:auto }
  `;
  document.head.append(style);
  const button = document.createElement('button');
  button.id = 'qm-exit';
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'dialog');
  // The existing menu supplies the face, hover geometry and live lang rules.
  button.innerHTML = `<span class="qm-editor-face">
    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor"
         stroke-width="4.3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M32 6V31M19 14a23 23 0 1 0 26 0"/>
    </svg>
    <span lang="ru">Выйти из игры</span>
    <span lang="be">Выйсці з гульні</span>
    <span lang="en">Quit game</span>
  </span>`;
  button.addEventListener('click', event => {
    if (!event.isTrusted || !button.isConnected || board.inert || !button.getClientRects().length) return;
    ipcRenderer.send('quadro:confirm-quit', document.documentElement.lang);
  });
  board.append(button);
}, { once:true });
