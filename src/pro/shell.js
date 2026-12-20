import { art } from './assets.js';
import { ic } from './icons.js';
import './fonts.css';
import './shell.css';

export const say = (ru, be, en) => ({ ru, be, en })[document.documentElement.lang] || ru;
const words = {
  home:['Главная','Галоўная','Home'], prep:['Полёт','Палёт','Flight'],
  tracks:['Трассы','Трасы','Courses'], garage:['Ангар','Ангар','Hangar'],
  lab:['Мастерская','Майстэрня','Workshop'], editor:['Редактор карт','Рэдактар карт','Map editor'],
  radio:['Пульт','Пульт','Radio'], settings:['Настройки','Налады','Settings'],
  search:['Все функции','Усе функцыі','All features'], back:['Назад','Назад','Back'],
  keys:['Управление','Кіраванне','Keyboard'], sound:['Звук','Гук','Audio'],
  muted:['Музыка выкл.','Музыка выкл.','Music off'], music:['Переключить музыку','Пераключыць музыку','Toggle music'],
  full:['На весь экран','На ўвесь экран','Full screen'], window:['В окне','У акне','Windowed'],
  ready:['Готов','Гатовы','Ready'], busy:['Занят','Заняты','Busy'], offline:['Недоступен','Недаступны','Offline'],
  pending:['Проверка','Праверка','Checking'],
};
const word = key => say(...words[key]);
export const navigate = (tab, extra={}) => document.dispatchEvent(
  new CustomEvent('quadro:pro-nav', { detail: {tab, extra} }));
const label = key => '<span data-pro-word="' + key + '"></span>';
const button = (key, inner, attrs='') => '<button type="button" data-pro-go="' + key + '" '+attrs+'>'+inner+'</button>';

// The shell displays readiness. Only the flight picker can authorise a launch.
let health = 'pending', checking = false;
async function checkBridge() {
  if (checking || document.hidden || document.querySelector('#start-overlay.hidden')) return;
  checking = true;
  try {
    if (!['localhost','127.0.0.1','[::1]'].includes(location.hostname)) throw new Error();
    const res = await fetch('/__quadro_bf/status',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(2500)});
    const data = res.ok && await res.json();
    health = data?.ready === true && typeof data.busy === 'boolean' ? data.busy ? 'busy' : 'ready' : 'offline';
  } catch { health = 'offline'; }
  finally { checking = false; document.dispatchEvent(new Event('quadro:bridge-indicator')); }
}

export function mountBars(host, active = 'prep') {
  const home = host.id === 'qm-board';
  const top = document.createElement('header');
  const foot = document.createElement('footer');
  top.className = 'pro-top';
  foot.className = 'pro-foot';
  const mark = '<img alt="" src="'+art.logo+'"><span>QUADRO.TEAM <em>SIM</em></span>';
  top.innerHTML = button('home',mark,'class="pro-logo"') + '<div class="pro-tabs">' +
    ['home','prep','tracks','garage','lab','editor'].map(k => button(k,label(k),
      !home && k==='home' ? 'id="qf-back"' : '')).join('') + '</div>' +
    '<div class="pro-tools">' + button('radio',ic('radio')+label('radio'),'data-pro-title="radio"') +
    button('settings',ic('gear'),'data-pro-title="settings"') +
    button('search',ic('search'),'data-pro-title="search"') + '</div>';
  if (home) {
    // Keep references held by the input handler, localisation and Electron preload.
    for (const [k,id] of [['radio','qm-controls-btn'],['settings','qm-options-btn']]) {
      const holder = top.querySelector('[data-pro-go='+k+']');
      const original = host.querySelector('#'+id);
      original.replaceChildren(...holder.childNodes);
      original.dataset.proTitle = k;
      holder.replaceWith(original);
    }
    function placeQuit() {
      const original = host.querySelector('#qm-exit');
      if (!original) return;
      observer.disconnect();
      foot.prepend(original);
      original.insertAdjacentElement('afterend',document.createElement('i'));
    }
    const observer = new MutationObserver(placeQuit);
    observer.observe(host,{childList:true});
    placeQuit();
  }
  foot.insertAdjacentHTML('beforeend', (home ? '' : button('back','<kbd>Esc</kbd>'+label('back'),'data-pro-title="back"')+'<i></i>')+
    button('search',ic('list')+label('search')+'<kbd>' + (/Mac/.test(navigator.platform)?'⌘ K':'Ctrl K') + '</kbd>','data-pro-title="search"')+
    button('keys',ic('keys')+label('keys'),'data-pro-title="keys"')+'<div class="pro-fill"></div>'+
    button('prefs-bf','<b class="pro-dot"></b>Betaflight SITL <small></small>')+'<i></i>'+
    button('music',ic('music')+'<span class="pro-song"></span>','data-pro-title="music"')+
    button('prefs-sound',ic('sliders'),'data-pro-title="sound"')+
    button('fullscreen',ic('expand'),'data-pro-title="full"'));
  host.prepend(top);
  host.append(foot);

  function mix() {
    const name = document.querySelector('#qa-track')?.selectedOptions?.[0]?.textContent;
    const enabled = document.querySelector('#qm-music-enable')?.checked;
    foot.querySelector('.pro-song').textContent = enabled ? name || word('sound') : word('muted');
    foot.querySelector('[data-pro-go=music]').setAttribute('aria-pressed',String(!!enabled));
  }
  function status() {
    foot.querySelector('.pro-dot').dataset.state = health;
    foot.querySelector('small').textContent = word(health);
  }
  function translate() {
    const screen = foot.querySelector('[data-pro-go=fullscreen]');
    screen.hidden = !document.fullscreenEnabled;
    screen.dataset.proTitle = document.fullscreenElement ? 'window':'full';
    for (const bar of [top,foot]) {
      for (const el of bar.querySelectorAll('[data-pro-word]')) el.textContent = word(el.dataset.proWord);
      for (const el of bar.querySelectorAll('[data-pro-title]')) {
        el.title = word(el.dataset.proTitle);
        if (!el.dataset.i18nAria) el.setAttribute('aria-label', el.title);
      }
    }
    status(); mix();
  }
  document.addEventListener('quadro:language',translate);
  document.addEventListener('fullscreenchange',translate);
  document.addEventListener('quadro:mix',mix);
  document.addEventListener('quadro:bridge-indicator',status);
  if (home) {
    document.addEventListener('quadro:picker-health',e=>{
      health = ['ready','busy'].includes(e.detail) ? e.detail : 'offline';
      document.dispatchEvent(new Event('quadro:bridge-indicator'));
    });
    window.addEventListener('focus',checkBridge);
    document.addEventListener('visibilitychange',checkBridge);
    checkBridge();
  }
  translate();
  function setActive(key) {
    for (const el of top.querySelectorAll('.pro-tabs button')) {
      if (el.dataset.proGo === key) el.setAttribute('aria-current','page');
      else el.removeAttribute('aria-current');
    }
  }
  setActive(active);
  return setActive;
}
