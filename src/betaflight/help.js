import { hosted } from './endpoint.js';
import './help.css';

const copy = {
  ru: ['Выберите дрон, начните свободный полёт и дождитесь готовности Betaflight. Оставьте моторы выключенными и нажмите B.',
    'В Betaflight Configurator подключитесь по локальному адресу, который показан в игре. Выберите OSD, PID или Rates и сохраните настройки. Формат OSD оставьте PAL для аналога и HD для HDZero.',
    'Отключите Configurator и снова нажмите B для возврата к полёту.', 'Закрыть'],
  be: ['Выберыце дрон, пачніце свабодны палёт і дачакайцеся гатоўнасці Betaflight. Пакіньце маторы выключанымі і націсніце B.',
    'У Betaflight Configurator падключыцеся па лакальным адрасе, які паказаны ў гульні. Выберыце OSD, PID або Rates і захавайце налады. Пакіньце фармат OSD PAL для аналага і HD для HDZero.',
    'Адключыце Configurator і зноў націсніце B, каб вярнуцца да палёту.', 'Закрыць'],
  en: ['Select your drone, start free flight and wait for Betaflight to be ready. Keep the motors disarmed and press B.',
    'Connect Betaflight Configurator to the local address displayed in the game. Choose OSD, PID or Rates and save the settings. Keep the OSD format on PAL for analog and HD for HDZero.',
    'Disconnect Configurator and press B again to return to flight.', 'Close'],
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
  launch.onclick = () => { paint(); help.showModal(); };
  document.addEventListener('quadro:language', paint);
}
