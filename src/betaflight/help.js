import { hosted } from './endpoint.js';
import './help.css';

const copy = {
  ru: [
    'До полёта откройте «Ангар», выберите дрон и перейдите в «Ангар PRO» → Betaflight.',
    'В приложении QUADRO запустите стенд выбранного дрона. Откройте Betaflight App на этом компьютере кнопкой на стенде.',
    'Сохраните изменения в Betaflight App и отключитесь. Для аналогового видео оставьте OSD в формате PAL, для HDZero выберите HD.',
    'Закрыть'],
  be: [
    'Перад палётам адкрыйце «Ангар», выберыце дрон і перайдзіце ў «Ангар PRO» → Betaflight.',
    'У праграме QUADRO запусціце стэнд абранага дрона. Адкрыйце Betaflight App на гэтым камп’ютары кнопкай на стэндзе.',
    'Захавайце змены ў Betaflight App і адключыцеся. Для аналагавага відэа пакіньце OSD у фармаце PAL, для HDZero выберыце HD.',
    'Закрыць'],
  en: [
    'Before flying, open Hangar, select a drone and go to Hangar PRO → Betaflight.',
    'In QUADRO, start the bench for the selected drone. Use its button to open Betaflight App on the same computer.',
    'Save your changes in Betaflight App and disconnect. Use PAL OSD for analog and HD for HDZero.',
    'Close'],
};

export function installHelp() {
  const section = document.getElementById('qm-options');
  const launch = document.createElement('button');
  launch.type = 'button';
  if (hosted) launch.hidden = true;
  launch.id = 'qe-open';
  launch.setAttribute('aria-controls', 'bf-osd-help');
  launch.setAttribute('aria-haspopup', 'dialog');
  launch.textContent = 'OSD · PID · Rates';
  const link = section.querySelector('[data-controller]');
  const group = document.createElement('div');
  group.className = 'qe-shortcuts';
  link.before(group);
  group.append(link, launch);
  const help = document.createElement('dialog');
  help.id = 'bf-osd-help';
  help.setAttribute('aria-labelledby', 'bf-osd-title');
  help.innerHTML = '<h2 id="bf-osd-title">Betaflight SITL</h2><ol><li></li><li></li><li></li></ol>' +
    '<form method="dialog"><button autofocus></button></form>';
  document.body.append(help);
  function paint() {
    const words = copy[document.documentElement.lang] || copy.en;
    help.querySelectorAll('li,button').forEach((el, i) => { el.textContent = words[i]; });
  }
  launch.onclick = () => {
    if (document.getElementById('menu')?.open) return;
    paint(); help.showModal();
  };
  document.addEventListener('quadro:language', paint);
}
