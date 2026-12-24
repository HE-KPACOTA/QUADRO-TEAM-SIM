import { hosted } from '../betaflight/endpoint.js';
import { navigate } from './shell.js';
import './settings.css';
import { art } from './assets.js';
import { t } from '../i18n/index.js';

const $ = id => document.getElementById(id);
const words = {
  flight: ['Полёт и камера','Палёт і камера','Flight & camera'],
  graphics: ['Графика','Графіка','Graphics'],
  sound: ['Звук и музыка','Гук і музыка','Sound & music'],
  system: ['Язык и интро','Мова і інтра','Language & intro'],
  bf: ['Betaflight','Betaflight','Betaflight'],
  fpv: ['Вид от первого лица','Выгляд ад першай асобы','First-person view'],
  camera: ['FPV-камера','FPV-камера','FPV camera'],
  angle: ['Дрон выравнивается, когда вы отпускаете стик крена и тангажа.','Дрон выраўноўваецца, калі адпускаеце стык крэну і тангажу.','Release the roll and pitch stick to level the drone.'],
  acro: ['Стик задаёт скорость вращения. В центре дрон сохраняет наклон.','Стык задае хуткасць кручэння. У цэнтры дрон захоўвае нахіл.','The stick sets the rotation rate. Center it to maintain the current tilt.'],
  defaults: ['Вернуть 105° и 25°','Вярнуць 105° і 25°','Restore 105° and 25°'],
  profile: ['Параметры профиля','Параметры профілю','Preset details'],
  shadow: ['Карта теней','Карта ценяў','Shadow map'],
  foliage: ['Деревья','Дрэвы','Trees'],
  water: ['Отражения на воде','Адлюстраванні на вадзе','Water reflections'],
  render: ['Масштаб рендера','Маштаб рэндэру','Render scale'],
  hint: ['Если частота кадров падает, выберите более низкое качество.','Калі частата кадраў падае, выберыце ніжэйшую якасць.','If the frame rate drops, choose a lower quality preset.'],
  playlist: ['Плейлист','Плэйліст','Playlist'],
  test: ['Проверка звуков','Праверка гукаў','Sound check'],
  enable: ['Включите сигналы меню и прибавьте громкость.','Уключыце сігналы меню і дадайце гучнасць.','Enable menu sounds and turn up their volume.'],
  intro: ['Заставка','Застаўка','Intro'],
  skip: ['Пропуск заставки','Прапусціць застаўку','Skip intro'],
  help: ['Открыть Ангар PRO','Адкрыць Ангар PRO','Open Hangar PRO'],
  bfPath: ['Ангар PRO → Betaflight','Ангар PRO → Betaflight','Hangar PRO → Betaflight'],
  bfInfo: hosted ? [
    'Стенд Betaflight доступен в приложении QUADRO для macOS и Windows. В Ангаре PRO есть ссылки для скачивания.',
    'Стэнд Betaflight даступны ў праграме QUADRO для macOS і Windows. Спасылкі на спампоўку ёсць у Ангары PRO.',
    'The Betaflight bench runs in QUADRO for macOS and Windows. Find the downloads in Hangar PRO.',
  ] : [
    'Настраивайте контроллер выбранного дрона в Ангаре PRO до начала полёта.',
    'Наладжвайце кантролер абранага дрона ў Ангары PRO перад палётам.',
    'Configure the selected drone in Hangar PRO before starting a flight.',
  ],
  restart: ['Рестарт полёта','Пачаць палёт нанова','Restart flight'],
  all: ['Все настройки','Усе налады','All settings'],
  fullscreen: ['На весь экран','На ўвесь экран','Full screen'],
  exitFullscreen: ['Выйти из полноэкранного режима','Выйсці з поўнага экрана','Exit full screen'],
  unavailable: ['Режим недоступен','Рэжым недаступны','Unavailable'],
};
const samples = ['hover','click','confirm','error','on','off','open','back','step','launch','pause','resume'];
const labels = [
  'Наведение|Нажатие|Успех|Ошибка|Вкл.|Выкл.|Открыть|Назад|Шаг|Запуск|Пауза|Далее',
  'Навядзенне|Націск|Поспех|Памылка|Укл.|Выкл.|Адкрыць|Назад|Крок|Запуск|Паўза|Далей',
  'Hover|Click|Confirm|Error|On|Off|Open|Back|Step|Launch|Pause|Resume'
].map(s => s.split('|'));
const icons = {
  flight:'M2 9l20-7-7 20-4-10L2 9zm9 3L22 2',
  graphics:'M2 3h20v14H2zM12 17v4M8 21h8',
  sound:'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 010 8M19 5a10 10 0 010 14',
  system:'M9 3h6l1 3 3 1 2 4-2 2 1 3-4 4-3-1-3 2-5-4v-3l-2-3 2-4 3-1zM15 12a3 3 0 11-6 0 3 3 0 016 0',
  bf:'M21 5l-4 4-2-2 4-4a6 6 0 00-8 7L3 18a2 2 0 003 3l8-8a6 6 0 007-8'
};
const keys = Object.keys(icons);
const lang = () => ({ru:0,be:1,en:2})[document.documentElement.lang] ?? 0;
export const settingsText = key => words[key][lang()];
const label = key => '<span data-pref-copy="' + key + '"></span>';
const button = (key,id) => '<button type="button" id="pref-' + id + '">' + label(key) + '</button>';
const card = (name, image, extra='') =>
  '<aside class="pref-card"><h4>' + name + '</h4>' +
  (image ? '<div class="pref-picture"><img alt="" src="' + image + '"></div>' : '') + extra + '</aside>';
const update = (node, event='change') => node.dispatchEvent(new Event(event, { bubbles:true }));
const drawRange = el => el.style.setProperty('--fill', (el.value-el.min)/(el.max-el.min)*100 + '%');

function indicate(active) {
  for (const key of keys) {
    const link = $('pref-link-' + key);
    if (key === active) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
export function activateTab(tab = 'flight') {
  if (!keys.includes(tab)) tab = 'flight';
  const scroller = $('pref-pages');
  if (!scroller || $('qm-options').hidden) return;
  scroller.scrollTop = $('pref-page-' + tab).offsetTop;
  indicate(tab);
  const link = $('pref-link-' + tab);
  const bar = link.parentElement;
  bar.scrollLeft = link.offsetLeft - (bar.clientWidth - link.clientWidth)/2;
}

// These are views onto the simulator's existing selects. Keep their options,
// change handlers, keyboard fallback and persisted values intact.
function choices(select, names) {
  const box = document.createElement('div');
  box.className = 'pref-choices';
  select.after(box);
  const buttons = Array.from(select.options, (option,index) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = names?.[index] || option.text;
    b.addEventListener('click', () => {
      if (select.selectedIndex === index) return;
      select.selectedIndex = index;
      update(select);
    });
    box.append(b);
    return b;
  });
  const sync = () => buttons.forEach((b,i) => b.setAttribute('aria-pressed',String(i===select.selectedIndex)));
  select.addEventListener('change',sync);
  sync();
  return sync;
}

function installPlaylist() {
  const track = $('qa-track');
  if (!track || $('pref-list').contains(track)) return;
  $('pref-startup').append($('qa-intro-enable').closest('.qa-show'));
  $('pref-list').append(track.closest('.qa-row'));
  const sync = choices(track);
  const audio = $('qm-music-track');
  const toggle = $('pref-play');
  const elapsed = $('pref-elapsed');
  const clock = n => Math.floor(n/60) + ':' + String(Math.floor(n%60)).padStart(2,'0');
  function progress() {
    const valid = Number.isFinite(audio.duration) && audio.duration > 0;
    elapsed.textContent = clock(audio.currentTime) + ' / ' + (valid ? clock(audio.duration) : '−:−−');
    $('pref-progress').style.width = (valid ? 100*audio.currentTime/audio.duration : 0) + '%';
  }
  for (const event of ['timeupdate','durationchange','emptied']) audio.addEventListener(event, progress);
  toggle.addEventListener('click', () => {
    const level = $('qm-music-volume');
    if ($('qm-music-enable').checked && +level.value === 0) {
      level.value = 18;
      update(level,'input');
    } else $('qm-music-enable').click();
  });
  function mix() {
    sync();
    $('pref-track').textContent = track.selectedOptions[0]?.text || '';
    toggle.textContent = $('qm-music-enable').checked && +$('qm-music-volume').value > 0 ? 'Ⅱ' : '▶';
    toggle.setAttribute('aria-label', $('qm-music-enable').nextElementSibling.textContent);
    toggle.setAttribute('aria-pressed', String($('qm-music-enable').checked));
    const muted = !$('qa-ui-enable').checked || +$('qa-ui-volume').value === 0;
    $('pref-muted').hidden = !muted;
    for (const el of document.querySelectorAll('[data-preview-cue]')) el.disabled = muted;
    for (const id of ['qm-music-volume','qa-ui-volume','pause-music-volume']) if ($(id)) drawRange($(id));
  }
  document.addEventListener('quadro:mix',mix);
  mix();
  progress();
}

export function installSettings(cfg) {
  const section = $('qm-options');
  if (!section || $('pref-pages')) return;
  const nav = document.createElement('nav');
  nav.id = 'pref-nav';
  const pages = document.createElement('div');
  pages.id = 'pref-pages';
  const left = {};
  const content = {};
  for (const [i,key] of keys.entries()) {
    nav.insertAdjacentHTML('beforeend','<button type="button" id="pref-link-' + key +
      '" aria-controls="pref-page-' + key + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      icons[key] + '"/></svg>' + label(key) + '</button>');
    const page = document.createElement('section');
    page.id = 'pref-page-' + key;
    page.setAttribute('aria-labelledby','pref-link-' + key);
    page.innerHTML = '<header><h3>' + label(key) + '</h3><small>0' + (i+1) +
      ' / 05</small></header><div class="pref-grid"><div class="pref-fields"></div></div>';
    pages.append(page);
    content[key] = page.querySelector('.pref-grid');
    left[key] = page.querySelector('.pref-fields');
  }
  section.append(nav, pages);
  nav.append($('qm-options-controller'));
  for (const key of keys) $('pref-link-' + key).addEventListener('click',() => activateTab(key));
  nav.addEventListener('keydown', e => {
    const current = keys.findIndex(k => $('pref-link-' + k) === e.target);
    if (current < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    const target = { Home:0, End:keys.length-1, ArrowLeft:current-1, ArrowUp:current-1,
      ArrowRight:current+1, ArrowDown:current+1 }[e.key];
    if (target === undefined) return;
    e.preventDefault();
    const next = keys[(target + keys.length) % keys.length];
    $('pref-link-' + next).focus({preventScroll:true});
    activateTab(next);
  });
  pages.addEventListener('scroll', () => {
    const offset = pages.scrollTop + pages.clientHeight * .42;
    const active = keys.filter(k => $('pref-page-' + k).offsetTop <= offset).pop();
    indicate(active || keys[0]);
  }, {passive:true});

  const mode = $('qm-mode'), quality = $('qm-quality');
  const moveSelect = (field, where) => {
    const row = field.closest('label');
    row.className = 'pref-select';
    where.append(row);
  };
  moveSelect(mode, left.flight);
  // Keep the segmented buttons outside the native label.
  const syncMode = choices(mode,['Angle','Acro']);
  left.flight.append(mode.nextElementSibling);
  left.flight.insertAdjacentHTML('beforeend','<p id="pref-mode"></p><h4>' + label('camera') + '</h4>');
  for (const field of [$('qm-fov'),$('qm-tilt')]) left.flight.append(field.previousElementSibling,field);
  left.flight.insertAdjacentHTML('beforeend',button('defaults','defaults'));
  content.flight.insertAdjacentHTML('beforeend',card(label('fpv'),art.gate || art.action,
    '<output id="pref-info"></output><div class="pref-note"></div>'));
  content.flight.querySelector('.pref-note').append(section.querySelector('.qm-note'));
  content.flight.querySelector('.pref-picture').append($('pref-info'));
  $('pref-defaults').onclick = () => {
    for (const [id,n] of [['qm-fov',105],['qm-tilt',25]]) { $(id).value=n; update($(id),'input'); }
  };

  moveSelect(quality, left.graphics);
  section.querySelector('.qm-fields').remove();
  left.graphics.insertAdjacentHTML('beforeend','<p>' + label('hint') + '</p><dl id="pref-specs"></dl>');
  content.graphics.insertAdjacentHTML('beforeend',card(label('profile'),art.dusk || art.stand,
    '<div class="pref-note"><strong id="pref-quality"></strong></div>'));

  left.sound.append($('qm-audio').closest('label'));
  left.sound.insertAdjacentHTML('beforeend','<h4>' + label('test') + '</h4><div class="pref-sfx">' +
    samples.map(name => '<button type="button" data-preview-cue="' + name + '"></button>').join('') +
    '</div><p id="pref-muted" hidden>' + label('enable') + '</p>');
  content.sound.insertAdjacentHTML('beforeend',card('QUADRO &nbsp; / &nbsp; ' + label('playlist'),null,
    '<div class="pref-player"><strong id="pref-track"></strong><button id="pref-play" type="button"></button>' +
    '<div><i id="pref-progress"></i></div><small id="pref-elapsed"></small></div><div id="pref-list"></div>'));
  document.addEventListener('quadro:mix',installPlaylist,{once:true});
  if ($('qa-track')) installPlaylist();

  left.system.append($('qm-language').closest('fieldset'));
  left.system.insertAdjacentHTML('beforeend','<h4>' + label('intro') + '</h4><div id="pref-startup"></div>');
  content.system.insertAdjacentHTML('beforeend',card('QUADRO.TEAM SIM',art.stand || art.action,
    '<div class="pref-note"><kbd>Esc</kbd> &nbsp; <kbd>Space</kbd> &nbsp; ' + label('skip') + '</div>'));

  left.bf.innerHTML = '<h4>Betaflight SITL</h4><p>' + label('bfInfo') + '</p>' + button('help','help') +
    '<dl><dt>Analog</dt><dd>OSD · PAL</dd><dt>HDZero</dt><dd>OSD · HD</dd></dl>';
  $('pref-help').onclick = () => {
    if ($('menu')?.open || !$('qm-dialog').open) return;
    $('qm-dialog').close();
    navigate('lab',{section:'betaflight'});
  };
  content.bf.insertAdjacentHTML('beforeend',card('PID &nbsp; / &nbsp; RATES &nbsp; / &nbsp; OSD',art.action || art.gate,
    '<div class="pref-note">' + label('bfPath') + '</div>'));

  function flight() {
    syncMode();
    $('pref-mode').textContent = settingsText(mode.value === 'acro' ? 'acro' : 'angle');
    const fov = $('qm-fov'), tilt = $('qm-tilt');
    drawRange(fov); drawRange(tilt);
    $('pref-info').textContent = 'FOV ' + fov.value + '°     TILT ' + tilt.value + '°';
    const img = content.flight.querySelector('img');
    img.style.transform = 'translateY(' + ((tilt.value-25)*.41) + '%) scale(' + (1.24+(140-fov.value)*.011) + ')';
  }
  function graphics() {
    const q = cfg.graphics.presets[quality.value];
    if (!q) return;
    const rows = [[settingsText('render'),q.pixelRatio+'×'],[settingsText('shadow'),q.shadowSize+' px'],
      ['MSAA', q.msaa ? q.msaa + '×' : '—'], ['Bloom', q.bloom ? '✓':'—'],
      [settingsText('water'),q.waterRes+' px'],[settingsText('foliage'),q.trees]];
    $('pref-specs').innerHTML = rows.map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('');
    $('pref-quality').textContent = quality.selectedOptions[0].text;
  }
  function translate() {
    for (const el of section.querySelectorAll('[data-pref-copy]')) el.textContent = settingsText(el.dataset.prefCopy);
    section.querySelectorAll('[data-preview-cue]').forEach((el,i) => el.textContent = labels[lang()][i]);
    flight(); graphics();
  }
  document.addEventListener('quadro:language',translate);
  translate();
  for (const event of ['input','change']) section.addEventListener(event, e => {
    const key = e.target.id;
    if (['qm-mode','qm-tilt','qm-fov'].includes(key)) flight();
    if (key === 'qm-quality') graphics();
    // In a paused session apply any change through the same live control as the quick panel.
    if (!$('menu').open || !/^qm-(mode|tilt|fov|quality|audio)$/.test(key)) return;
    const field = $(key.replace('qm-','set-'));
    if (event !== (field.type==='range' ? 'input' : 'change')) return;
    if (field.type === 'checkbox') field.checked = e.target.checked;
    else field.value = e.target.value;
    update(field,event);
  });
  document.addEventListener('quadro:pause-settings',() => {
    for (const id of ['mode','tilt','fov','quality','audio']) {
      const field = $('qm-'+id), current = $('set-'+id);
      if (id === 'audio') field.checked = current.checked;
      else field.value = current.value;
      if (field.type === 'range') field.previousElementSibling.querySelector('output').value = field.value+'°';
    }
    $('qm-heading').dataset.i18n='settings';
    $('qm-heading').textContent=t('settings');
    $('qm-controls').hidden=true;
    section.hidden=false;
    flight(); graphics();
  });
}

export function showPauseSettings(tab) {
  if (!$('pref-pages') || $('qm-dialog').open) return;
  document.dispatchEvent(new Event('quadro:pause-settings'));
  $('qm-dialog').showModal();
  activateTab(tab);
}
