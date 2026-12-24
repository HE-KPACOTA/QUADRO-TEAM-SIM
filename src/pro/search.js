import { windowsApp } from '../desktop.js';
import { desktopSearch } from './desktopSearch.js';
import { ic } from './icons.js';
import routes from './search-index.json';
import './search.css';

// The index describes features. Only navigation is allowed here. Flight, quit,
// file selection and edits must always be confirmed in the owning screen.
function destination(i, item) {
  let tab = item.target;
  const extra = {};
  if ([0,1,4,5].includes(i)) tab = 'home';
  if ([2,85].includes(i)) tab = 'prefs-system';
  if (item.map) extra.map=item.map;
  if (item.site) extra.site=item.site;
  if (i>=12 && i<=15) {
    extra.map = 'luzhniki';
    extra.mm = [75,130,200,330][i%4];
  }
  if (i===23) { tab = 'lab'; extra.section = 'saved'; }
  if (i===26) { tab = 'lab'; extra.section = 'betaflight'; }
  if (item.target==='lab') {
    extra.section = ({28:'base',29:'blank',31:'fpv',32:'info',45:'layout',49:'led',
      50:'extras',58:'ports',64:'compare',65:'history',66:'tools',69:'map'})[i]
      || (i<=36?'tools':i<=40?'catalog':i<=44?'add':i<=48?'trim':i<=57?'solder':
          i<=60?'test':i<=63?'bill':'saved');
  }
  if (item.target==='editor' && i>95)
    extra.section = i<=99?'files':i===101?'scene':i<=105?'objects':i<=107?'terrain':'race';
  if (i===73 || i===74) tab = 'channels';
  if (i===75) tab = 'monitor';
  if (i>=86 && i<=94)
    tab = ['keys','keys','channels','radio','tracks','tracks','prefs-flight','prefs-sound','keys'][i-86];
  return { tab, extra };
}

const words = {
  title:['Все функции','Усе функцыі','All features'],
  close:['Закрыть','Закрыць','Close'],
  search:['Например, калибровка, VTX, карта, пайка…','Напрыклад, каліброўка, VTX, карта, пайка…','Try calibration, VTX, map, soldering…'],
  all:['Все разделы','Усе раздзелы','All sections'],
  empty:['Совпадений нет. Измените запрос или выберите «Все разделы».',
    'Супадзенняў няма. Змяніце запыт або выберыце «Усе раздзелы».',
    'No matches. Change your search or choose “All sections”.'],
  windows:['В клиенте Windows. Откроется главное меню.','У кліенце Windows. Адкрыецца галоўнае меню.','Windows client only. Opens the main menu.'],
  mac:['В клиенте macOS. Откроется главное меню.','У кліенце macOS. Адкрыецца галоўнае меню.','macOS client only. Opens the main menu.'],
  flight:['В полёте. Откроется связанный раздел меню.','Падчас палёту. Адкрыецца адпаведны раздзел меню.','In flight. Opens the related menu instead of starting a flight.'],
  editor:['Выберите инструмент в редакторе.','Выберыце інструмент у рэдактары.','Choose the tool in the editor.'],
  tools:['Выберите действие в мастерской.','Выберыце дзеянне ў майстэрні.','Choose the action in the workshop.'],
  radio:['Откройте инструмент в настройке пульта.','Адкрыйце інструмент у наладах пульта.','Select the tool in radio setup.'],
  intro:['Откроются настройки заставки.','Адкрыюцца налады застаўкі.','Opens intro settings.'],
  prep:['Выберите карту в подготовке к полёту.','Выберыце карту пры падрыхтоўцы да палёту.','Choose a map in flight setup.'],
  garage:['Откроется ангар.','Адкрыецца ангар.','Opens the hangar.'],
};
function hint(i) {
  if ([0,1,4,5].includes(i)) return windowsApp ? 'windows' : 'mac';
  if ([2,85].includes(i)) return 'intro';
  if ([7,8].includes(i)) return 'prep';
  if ([21,22,24].includes(i)) return 'garage';
  if ([72,76].includes(i)) return 'radio';
  if (i>=86 && i<=94) return 'flight';
  if (i>95) return 'editor';
  if (i>=27 && i<=69) return 'tools';
}
const normalize = value => value.toLowerCase().replaceAll('ё','е')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const index = routes.map(desktopSearch).map((item, i) => ({
  ...item, i, key: item.group[0], hint:hint(i),
  tokens: normalize([...item.title,...item.group,item.options].join(' ')),
  heading: normalize(item.title.join(' '))
}));

function el(tag, label, cls) {
  const node = document.createElement(tag);
  if (tag==='button') node.type = 'button';
  if (cls) node.className = cls;
  if (label) node.textContent = label;
  return node;
}

export function installSearch() {
  const dialog = el('dialog');
  dialog.id = 'pro-search';
  dialog.setAttribute('aria-labelledby','pros-title');
  // ic() only accepts names of local, static SVG paths.
  dialog.innerHTML = '<header><h2 id="pros-title"></h2><button type="button">'+ic('close')+'</button></header>'+
    '<label>'+ic('search')+'<input autocomplete="off" type="text" spellcheck="false" maxlength="160" autofocus>'+
    '<small aria-live="polite"></small></label><div class="pros-panels"><nav></nav><section></section></div>';
  const query = dialog.querySelector('input'), close = dialog.querySelector('button');
  const results = dialog.querySelector('section'), groups = dialog.querySelector('nav');
  const counter = dialog.querySelector('small');
  let group, lang;
  const t = key => words[key][lang];
  function render() {
    const term = normalize(query.value);
    const parts = term.split(' ');
    const ranked = index.filter(row=>parts.every(word=>row.tokens.includes(word)));
    if (term) {
      const score = row => row.heading.includes(term) ? 2 : parts.every(word=>row.heading.includes(word)) ? 1 : 0;
      ranked.sort((a,b)=>score(b)-score(a));
    }
    const matches = ranked.filter(row=>!group || row.key===group);
    counter.textContent = matches.length+' / '+index.length;
    for (const button of groups.children) {
      const key = button.dataset.group;
      button.setAttribute('aria-pressed',String(key===group));
      button.lastElementChild.textContent = key?ranked.filter(x=>x.key===key).length:ranked.length;
    }
    const out = document.createDocumentFragment();
    if (!matches.length) out.append(el('p',t('empty')));
    for (const row of matches) {
      const button = el('button');
      button.append(el('small',row.group[lang]),el('b',row.title[lang]));
      // Venue, course and audio track names are also useful in other languages.
      if (lang===0 || (row.i>=12 && row.i<=15))
        button.append(el('p',row.options));
      if (lang!==0 && row.i===84) button.append(el('p',row.options.split(' · ').slice(1).join(' · ')));
      if (row.hint) button.append(el('span',t(row.hint)));
      button.insertAdjacentHTML('beforeend',ic('right'));
      button.onclick = () => {
        dialog.close();
        document.dispatchEvent(new CustomEvent('quadro:pro-nav',{detail:destination(row.i,row)}));
      };
      out.append(button);
    }
    results.replaceChildren(out);
    results.scrollTop = 0;
  }
  close.onclick = () => dialog.close();
  query.oninput = render;
  dialog.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target===query && e.key==='Enter') {
      e.preventDefault();
      results.querySelector('button')?.click();
    }
    if (e.key!=='ArrowUp' && e.key!=='ArrowDown') return;
    if (groups.contains(e.target)) return;
    e.preventDefault();
    const down = e.key==='ArrowDown';
    const target = e.target===query ? results.querySelector('button')
      : down ? e.target.nextElementSibling : e.target.previousElementSibling||query;
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'nearest'});
  });
  document.body.append(dialog);
  return function openSearch() {
    if (dialog.open) { query.focus(); return; }
    lang = ({be:1,en:2})[document.documentElement.lang]||0;
    dialog.querySelector('h2').textContent = t('title');
    close.setAttribute('aria-label',t('close'));
    query.placeholder = t('search');
    query.setAttribute('aria-label', t('title'));
    query.value = '';
    group = '';
    groups.replaceChildren();
    const sections = new Map([['',t('all')],...index.map(x=>[x.key,x.group[lang]])]);
    for (const [key,label] of sections) {
      const button = el('button',label);
      button.dataset.group = key;
      button.append(el('span'));
      button.onclick = () => {
        group = key;
        render();
        query.focus({preventScroll:true});
      };
      groups.append(button);
    }
    render();
    dialog.showModal();
    groups.scrollTop = groups.scrollLeft = 0;
    query.focus();
  };
}
