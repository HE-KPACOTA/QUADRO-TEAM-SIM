import { readFileSync } from 'node:fs';
import { patchExit } from './exit.mjs';
import { patchDrag } from './drag.mjs';

export function compose(html,host) {
  const marker='/* QUADRO_FIT_81 */';
  if(html.includes(marker)||host.includes(marker))throw Error('Повторная вставка v8.1 запрещена');
  ({html,host}=patchExit(html,host));
  html=patchDrag(html);
  function once(a,b){
    const i=html.indexOf(a);
    if(i<0||i!==html.lastIndexOf(a))throw Error('Не найден однозначный фрагмент v8: '+a.slice(0,55));
    html=html.slice(0,i)+b+html.slice(i+a.length);
  }
  once('hA=structuredClone(B.frame?B:{...B,...i3(B,w)})}}function Os()', 'hA=structuredClone(B.frame?B:{...B,...i3(B,w)})}fitApp.choose()}function Os()');
  once('Fu(),AE()}function c3()', 'Fu(),AE(),fitApp.after()}function c3()');
  once('iQ=ps(Q,e,t,{selected:oQ', 'iQ=ps(Q,fitApp.frame(e),t,{selected:oQ');
  once('A||(B?oQ=E:D8(E),LQ(!0))','A||(B?oQ=E:fitApp.select(E),LQ(!0))');
  once('function Pu(Q){let[B,A]=Q.split(":")','function Pu(Q){if(fitApp.before(Q))return;let[B,A]=Q.split(":")');
  once('E||(zt=w.id),g1(),LQ(!0)','fitApp.mounted(),E||(zt=w.id),g1(),LQ(!0)');
  once('w===L1().role?i3(L1(),hA.slot).accessory:', 'w===L1().role?fitApp.baseAccessory():');
  once('Поворот мышью, масштаб колесом, сдвиг правой кнопкой.', 'Тяните за деталь для перемещения, за фон для обзора. Shift задаёт высоту. Вращайте кольцо вокруг X, Y или Z. Уточнить размеры можно в «Точки STL».</p><p>Для VADER напечатайте «Держатель на стойки». Выберите S4 и S3, совместите оси, снимите верхнюю пластину, опустите деталь и верните пластину. Проверьте зазоры и подтвердите установку. Для FcamMOD50 используйте палубу №7.');
  once('Закрытие окна ставит заказы на паузу.', 'Закрыть лабораторию можно кнопкой в шапке или Esc. При возврате в ангар печать продолжается. После перезапуска игры проверьте очередь и возобновите приостановленные заказы.');
  const payload=['geo','clearance','sample','drag','ui','exit'].map(name=>readFileSync(new URL('./'+name+'.js', import.meta.url),'utf8')).join('\n;\n');
  if(/<\/script\b/i.test(payload))throw Error('Встроенный модуль содержит конец script');
  once('window.printSummary=_t;', '\n'+marker+'\n'+payload+'\n;window.printSummary=_t;');
  return {html,host:host+'\n'+marker+'\n'};
}
