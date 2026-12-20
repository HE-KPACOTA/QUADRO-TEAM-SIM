import { bindDesk } from './dom.js';
import markup from './main.html?raw';
import base from './lab.css?inline';
import pro from './pro.css?inline';
import cards from './cards.css?inline';
import studio from './studio.css?inline';
import solder from './solder.css?inline';
import theme from './theme.css?inline';
import mark from '../pro/media/mark.svg?url';

let shell, editor;
export async function openWorkshop(preset, key, section) {
  if (!shell) {
    shell = document.createElement('dialog');
    shell.id = 'ws-shell';
    shell.setAttribute('aria-label','Мастерская Pro');
    shell.lang = 'ru';
    const host = document.createElement('div');
    shell.append(host);
    const root = host.attachShadow({mode:'open'});
    root.innerHTML = '<style>:host{all:initial;display:block}' +
      [base,pro,cards,studio,solder,theme].join('\n') + '</style>' + markup;
    root.querySelector('.qmark img').src = mark;
    bindDesk(root);
    document.body.append(shell);
    shell.addEventListener('cancel', event => { event.preventDefault(); editor?.exitWorkshop(); });
    root.addEventListener('keydown', e => e.stopPropagation());
  }
  if (shell.open) throw Error('Мастерская уже открыта');
  shell.showModal();
  shell.scrollTop = 0;
  try {
    editor ??= await import('./lab.js');
    return await new Promise((resolve,reject) => {
      editor.showWorkshop(preset, key, result => {
        shell.close();
        resolve(result);
      }, section).catch(reject);
    });
  } catch (error) {
    shell.close();
    throw error;
  }
}
