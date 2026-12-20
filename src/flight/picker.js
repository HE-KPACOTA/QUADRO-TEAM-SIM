import './picker.css';
import './siteMap.css';
import { mountBars, navigate } from '../pro/shell.js';
import { art } from '../pro/assets.js';
import { ic } from '../pro/icons.js';
import { savedDrone } from '../fleet/catalog.js';
import { videoProfile } from '../betaflight/videoProfile.js';
import { addControllerPicker } from '../betaflight/choice.js';
import { installGarage } from '../fleet/garage.js';
import { t } from '../i18n/index.js';
import { stadiumChoice } from '../luzhniki/entry.js';
import { savokChoice } from '../savok/entry.js';

const copy = {
  prep:['Старт','Старт','Launch'],
  controller:['Контроллер','Кантролер','Controller'],
  setup:['Дрон и запуск','Дрон і запуск','Drone and flight'],
  camera:['Камера','Камера','Camera'],
  radio:['Пульт','Пульт','Radio'],
  channels:['Каналы','Каналы','Channels'],
  setting:['Режим','Рэжым','Mode'],
  editor:['Редактор карт','Рэдактар карт','Map editor'],
  upload:['Загрузить карту','Загрузіць карту','Load a map'],
  max:['до 3 МБ','да 3 МБ','up to 3 MB'],
  browse:['Все классы','Усе класы','All classes'],
  day:['День','Дзень','Day'],
  dusk:['Вечер','Вечар','Dusk'],
  courses:['трасс','трас','courses'],
  demo:['Пробная трасса','Пробная траса','Practice track'],
  title: ['Подготовка к полёту', 'Падрыхтоўка да палёту', 'Flight setup'],
  back: ['Назад', 'Назад', 'Back'],
  home: ['Главное меню', 'Галоўнае меню', 'Main menu'],
  map: ['Карта', 'Карта', 'Map'],
  stock: ['Промзона', 'Прамзона', 'Industrial park'],
  savok: ['Савок','Савок','Savok'],
  luzhniki: ['Лужники', 'Лужнікі', 'Luzhniki'],
  venue: ['Москва · Вечер', 'Масква · Вечар', 'Moscow · Dusk'],
  field: ['Штрафная', 'Штрафная', 'Penalty area'],
  corner: ['Угловой флаг', 'Вуглавы сцяжок', 'Corner flag'],
  balcony: ['Балкон ложи', 'Балкон ложы', 'Club balcony'],
  plaza: ['У входа', 'Каля ўваходу', 'Entrance plaza'],
  over: ['G — найти трассу, пробел у ворот — начать гонку. На соседние поля можно вылететь через проём в крыше.',
    'G — знайсці трасу, прабел каля варот — пачаць гонку. Да суседніх палёў ляціце праз праём у даху.',
    'G locates a course. Press Space near the gates to race. Fly through the roof opening to reach the other pitches.'],
  atGate: ['После загрузки нажмите пробел, чтобы принять приглашение. После отсчёта опустите газ и нажмите P или включите CH5.',
    'Пасля загрузкі націсніце прабел, каб прыняць запрашэнне. Пасля адліку апусціце газ і націсніце P або ўключыце CH5.',
    'Press Space after loading to accept the invitation. After the countdown, lower throttle and arm with P or CH5.'],
  invite: ['По приглашению у ворот · пробел', 'Па запрашэнні каля варот · прабел', 'Press Space at the gates to join'],
  list: ['Точки гонок', 'Пункты гонак', 'Race starts'],
  city: ['Савёловский район · Москва','Савёлаўскі раён · Масква','Savyolovsky District · Moscow'],
  point: ['Место старта','Месца старту','Launch site'],
  bash: ['Башиловская, 7','Башылаўская, 7','7 Bashilovskaya'],
  court: ['Двор у дома № 9','Двор каля дома № 9','Courtyard · No. 9'],
  pisc: ['Писцовая, 7А','Пісцовая, 7А','7A Pistsovaya'],
  oval: ['Стадион','Стадыён','Stadium'],
  school: ['Вятская, 29', 'Вяцкая, 29', '29 Vyatskaya'],
  market: ['Бутырский рынок', 'Бутырскі рынак', 'Butyrsky Market'],
  bebel: ['2-я Бебеля', '2-я Бебеля', '2nd Bebelya St.'],
  lane: ['4-й Вятский переулок', '4-ы Вяцкі завулак', '4th Vyatsky Lane'],
  north: ['Хуторские · мост', 'Хутарскія · мост', 'Khutorskaya · bridge'],
  sprint: ['Спринт', 'Спрынт', 'Sprint'],
  custom: ['Выбрать карту с компьютера', 'Выбраць карту з камп’ютара', 'Choose a map from your computer'],
  drop: ['Или перетащите сюда файл .quadro.json', 'Або перацягніце сюды файл .quadro.json', 'Or drop a .quadro.json file here'],
  mode: ['Режим полёта', 'Рэжым палёту', 'Flight mode'],
  free: ['Свободный полёт', 'Свабодны палёт', 'Free flight'],
  explore: ['Без маршрута и секундомера', 'Без маршруту і секундамера', 'Explore without a timer'],
  race: ['Гонка', 'Гонка', 'Race'],
  route: ['Старт → чекпоинты → финиш', 'Старт → кантрольныя пункты → фініш', 'Start → checkpoints → finish'],
  begin: ['Начать полёт', 'Пачаць палёт', 'Start flight'],
  go: ['Начать гонку', 'Пачаць гонку', 'Start race'],
  clock: ['На нуле включится таймер. Пролетите стартовые ворота, затем следуйте стрелкам.',
    'На нулі ўключыцца таймер. Праляціце стартавыя вароты, потым кіруйцеся стрэлкамі.',
    'Timing starts at zero. Fly through the start gate, then follow the arrows.'],
  only: ['Эта карта только для свободного полёта.', 'Гэта карта толькі для свабоднага палёту.', 'This map is for free flight only.'],
  nearby: ['Выбор места старта — только для свободного полёта. G — найти трассу, пробел у ворот — начать гонку.',
    'Выбар месца старту — толькі для свабоднага палёту. G — знайсці трасу, прабел каля варот — пачаць гонку.',
    'Launch in free flight. G locates a course. Press Space near the gates to race.'],
  trainer: ['Учебная модель без гоночного класса. Для гонок выберите другой дрон.',
    'Вучэбная мадэль без гоначнага класа. Для гонак выберы іншы дрон.',
    'This trainer has no racing class. Choose another drone to race.'],
  ready: ['Чекпоинтов на трассе', 'Кантрольных пунктаў на трасе', 'Checkpoints on the course'],
  source: ['Встроенная карта', 'Убудаваная карта', 'Built-in map'],
  error: ['Выберите другую карту', 'Выберыце іншую карту', 'Choose another map'],
  invalid: ['Не удалось прочитать карту. Выберите JSON из редактора QUADRO.', 'Не ўдалося прачытаць карту. Выберыце JSON з рэдактара QUADRO.', 'Select a valid JSON map exported by the QUADRO editor.'],
  size: ['Файл больше 3 МБ.', 'Файл большы за 3 МБ.', 'The file exceeds 3 MB.'],
  blocked: ['Освободите место над площадкой в редакторе.', 'Вызваліце месца над пляцоўкай у рэдактары.', 'Clear the space above the launch pad in the editor.'],
  submerged: ['Площадка под водой или землёй. Поднимите её в редакторе.', 'Пляцоўка пад вадой або зямлёй. Падыміце яе ў рэдактары.', 'The pad is under water or underground. Raise it in the editor.'],
  edge: ['Переместите площадку дальше от края карты.', 'Перасуньце пляцоўку далей ад краю карты.', 'Move the pad away from the map edge.'],
  models: ['Не удалось открыть карту. Проверьте файлы моделей трассы.', 'Не ўдалося адкрыць карту. Праверце файлы мадэляў трасы.', 'Could not open this map. Check the course model files.'],
};
const text = key => copy[key][{ru:0,be:1,en:2}[document.documentElement.lang] ?? 0];
const choices=['luzhniki','savok','stock','sprint'];
const savedSetup='quadro.pro.flight.v1';
export function confirmedFlight(){
  let value={}, key='';
  try {
    key=localStorage.getItem('quadro.studio.4.selected')||'';
    value=JSON.parse(localStorage.getItem(savedSetup))||{};
  } catch { /* Local storage may be disabled. */ }
  const map=choices.includes(value.map)?value.map:'luzhniki';
  const site=typeof value.site==='string' && value.site ? value.site : map==='luzhniki'?'field':map==='savok'?'bash':'';
  const preset=savedDrone(), id=preset.id;
  const custom=key && value.key===key && value.id===id;
  return {map,site,race:!!value.race,id,key,
    name:custom && typeof value.name==='string'?value.name:preset.name,
    mm:custom && Number.isFinite(value.mm)?value.mm:preset.mm,
    hd:custom && typeof value.hd==='boolean'?value.hd:videoProfile(id).hd};
}
const $ = id => document.getElementById('qf-'+id);

export function installPicker(cfg, launch) {
  const root = document.createElement('dialog');
  root.id = 'qf-dialog';
  root.setAttribute('aria-labelledby','qf-title');
  root.innerHTML = `
    <h2 id="qf-title" data-qf="title" hidden></h2>
    <div class="qp-body">
    <div class="qf-columns">
      <section class="qf-map qp-panel">
        <h3>01　/　<span data-qf="map"></span></h3>
        <div class="qf-picks">${choices.map((key,i)=>`<button id="qf-${key}"><img alt="" src="${art[key==='luzhniki'?'dusk':key]}">
          <span><b data-qf="${key}"></b><small data-qf="${['dusk','day','free','demo'][i]}"></small></span>${ic('checkCircle')}</button>`).join('')}</div>
        <input type="file" id="qf-file" hidden accept=".json,application/json">
        <button id="qf-open">${ic('upload')}<span><b data-qf="upload"></b><small>.quadro.json · <span data-qf="max"></span></small></span></button>
        <button data-qp-go="editor">${ic('map')}<span data-qf="editor"></span></button>
      </section>
      <section class="qf-launch qp-panel">
        <h3>02　/　<span data-qf="prep"></span></h3>
        <div id="qf-card">
          <img alt="" id="qf-city-image" hidden>
          <canvas width="840" height="400" id="qf-preview" aria-hidden="true" hidden></canvas>
          <div><small id="qf-source"></small><b id="qf-name"></b><b id="qf-spot" hidden></b></div>
        </div>
        <div id="qf-city" hidden>
          <label for="qf-point" data-qf="point"></label>
          <button type="button" class="qf-race-count" aria-controls="qs-map"></button>
          <select id="qf-point">
            <option value="bash" data-qf="bash"></option>
            <option value="court" data-qf="court"></option>
            <option value="pisc" data-qf="pisc"></option>
            <option value="oval" data-qf="oval"></option>
            <option value="school" data-qf="school"></option>
            <option value="market" data-qf="market"></option>
            <option value="bebel" data-qf="bebel"></option>
            <option value="lane" data-qf="lane"></option>
            <option value="north" data-qf="north"></option>
          </select>
        </div>
        <div id="qf-stadium" hidden>
          <label for="qf-pad" data-qf="point"></label>
          <button type="button" class="qf-race-count" aria-controls="qs-map"></button>
          <select id="qf-pad">
            <option value="field" data-qf="field"></option>
            <option value="corner" data-qf="corner"></option>
            <option value="balcony" data-qf="balcony"></option>
            <option value="plaza" data-qf="plaza"></option>
          </select>
        </div>
        <div id="qf-modes">
          ${['free','race'].map(mode=>`<button id="qf-${mode}" class="qf-option" aria-describedby="qf-msg">
            ${ic(mode==='free'?'plane':'flag')}<span><b data-qf="${mode}"></b><small data-qf="${mode==='race'?'route':'explore'}"></small></span></button>`).join('')}
        </div>
        <div class="qp-message">${ic('info')}<p id="qf-msg" role="status"></p></div>
      </section>
      <section class="qf-pilot qp-panel">
        <h3>03　/　<span data-qf="setup"></span></h3>
        <div class="qp-jumps">
          ${[['view','camera','prefs-flight'],['plane','setting','prefs-flight'],['radio','radio','channels']].map(([icon,key,tab])=>
            `<button data-qp-go="${tab}">${ic(icon)}<span data-qf="${key}"></span><b id="qf-${key}"></b>${ic('right')}</button>`).join('')}
        </div>
        <button class="qp-red" id="qf-start">${ic('play')}<span></span></button>
      </section>
    </div>
    <div id="qs-map" hidden></div></div>`;
  document.getElementById('start-overlay').append(root);
  let current='prep', route=0, backToPrep=false;
  root.dataset.tab=current;
  const setActive=mountBars(root,current);
  const page=root.querySelector('.qp-body');
  const chart=root.querySelector('#qs-map');
  root.querySelectorAll('[data-qp-go]').forEach(btn=>btn.onclick=()=>navigate(btn.dataset.qpGo));
  const garage = installGarage(root, async start => {
    paint();
    if (!start) return;
    show('prep');
    const type=start.venue===1?'savok':'luzhniki';
    await select(type);
    if (choice.type!==type || pending || fault || !root.open) return;
    const pad=$(type==='savok'?'point':'pad');
    const value=start.spot==='free' ? (type==='savok'?'bash':'field') : 'race:'+start.spot;
    if ([...pad.options].some(o=>o.value===value)) {
      pad.value=value;setSite();paint();
    } else {
      fault='invalid';paint();
    }
  },()=>({map:choice.type,site:choice.type==='savok'?$('point').value:choice.type==='luzhniki'?$('pad').value:'',race,file:choice.file,tab:current}));
  const opticsButton=$('camera').closest('button');
  opticsButton.onclick=()=>garage.spec()?.hangar?.optics?garage.workshop('h8-optics'):navigate('prefs-flight');
  let courses;
  function showCounts() {
    if(!courses)return;
    for(const map of ['savok','luzhniki']){
      const node=$(map).querySelector('small');
      node.textContent=text(node.dataset.qf)+' · '+courses(map).length+' '+text('courses');
    }
  }
  import('./raceSites.js').then(m=>{courses=m.sitesFor;showCounts();}).catch(()=>{});
  const opener = document.getElementById('btn-start');
  opener.setAttribute('aria-controls', root.id);
  opener.setAttribute('aria-haspopup','dialog');

  let choice = {type:'stock'}, ticket = 0, pending = false, fault = '';
  let race = false, racing;
  function siteOptions(type) {
    const select = $(type==='savok'?'point':'pad');
    racing.fillSites(select,type);
    const count = select.querySelectorAll('option[value^="race:"]').length;
    const button = select.parentElement.querySelector('.qf-race-count');
    button.innerHTML=ic('flag')+'<span>'+text('list')+'　'+count+'</span><b>'+text('browse')+'</b>'+ic('right');
    button.onclick = () => {
      if (!root.open || choice.type!==type || pending || fault) return;
      tracks({map:type},true);
    };
  }
  function setSite() {
    const city = choice.type==='savok';
    const value = $(city?'point':'pad').value;
    const site = racing.selection(choice.type, value);
    const make = city ? savokChoice : stadiumChoice;
    choice.doc = make(site?.pad ?? value);
    choice.site = site;
  }
  const mismatch = () => choice.site && choice.site.mm!==garage.spec().mm;
  const fc = addControllerPicker(root, paint,()=>navigate('prefs-bf'));
  function updateConfig(){
    const lens=garage.spec()?.hangar?.optics;
    $('camera').textContent=lens?lens.tilt+'° / '+lens.hfov+'° H':cfg.camera.fpvTilt+'° / '+cfg.camera.fpvFov+'°';
    $('setting').textContent=String(cfg.defaultMode||'angle').toUpperCase();
    $('radio').textContent=text('channels');
  }
  root.addEventListener('focusin',updateConfig);
  document.getElementById('qm-dialog')?.addEventListener('close',updateConfig);
  function paint() {
    updateConfig();
    const {type,doc,filename,course,site} = choice;
    const valid = !fault && !pending;
    const spec = garage.spec();
    const allowed = valid && course?.fits(spec.radius);
    if (!allowed) race = false;
    for (const id of ['sprint','stock','savok','luzhniki','free','race']) {
      const selected = id==='free' ? !race : id==='race' ? race : id===type;
      $(id).setAttribute('aria-pressed',String(selected && valid));
    }
    $('race').disabled = !allowed;
    $('free').disabled = !valid;
    fc.workshopBlocked(garage.blocked(), spec.workshop !== undefined);
    $('start').disabled = !valid || !!mismatch() || fc.blocked() || garage.blocked();
    $('start').querySelector('span').textContent = text(race?'go':'begin');
    $('name').textContent = pending ? t('loading') : fault ? text('error') : type==='file' ? doc.name : text(type);
    $('source').textContent = filename || (valid ? text('source') : '');
    $('card').dataset.stock = String(type==='stock' && valid);
    const city = type==='savok' && valid;
    const stadium = type==='luzhniki' && valid;
    $('race').querySelector('small').textContent = text((city || stadium) && spec.mm ? 'invite' : 'route');
    $('modes').hidden=city||stadium;
    $('spot').hidden=!(city||stadium)||!!site;
    if(!$('spot').hidden)$('spot').textContent=text(doc.point);
    $('card').classList.toggle('has-spot',!$('spot').hidden);
    $('city').hidden = !city;
    $('stadium').hidden = !stadium;
    $('city-image').hidden = !(city || stadium) || !!site;
    $('preview').hidden = !valid || !doc || ((city || stadium) && !site);
    $('card').classList.toggle('qf-course',!!site && valid);
    if (site && valid) {
      $('name').textContent = site.name;
      $('source').textContent = text(type)+' · '+racing.locationName(site,text);
      racing.drawSite($('preview'),site);
    } else if (city || stadium) {
      $('source').textContent = text(city ? 'city' : 'venue');
      $('city-image').src = art[(stadium?'lu-':'')+doc.point] || choice.images[doc.point];
    }
    const warning=document.getElementById('fleet-warning');
    warning.hidden=!mismatch();
    warning.textContent=mismatch()?racing.wrongClass(site):'';
    $('msg').classList.toggle('qf-error',!!fault || !!mismatch());
    $('msg').textContent = pending ? t('loading') : fault ? text(fault) :
      mismatch() ? racing.wrongClass(site) : site ? text('atGate') :
      (stadium || city) && !spec.mm ? text('trainer') :
      stadium ? text('over') : city ? text('nearby') : !allowed ? text('only') :
      race ? text('clock') : text('ready')+' · '+doc.race.points.length;
  }
  async function select(type,file,initial) {
    const mine = ++ticket;
    choice = {type,file,filename:file?.name};
    fault = ''; pending = type!=='stock'; race = false;
    if (file?.size>3000000) { fault='size'; pending=false; }
    paint();
    if (!pending) return;
    try {
      if (type==='luzhniki' || type==='savok') {
        const [menu,{images}] = await Promise.all([
          import('./raceMenu.js'),
          type==='luzhniki' ? import('../luzhniki/posters.js') : import('../savok/posters.js'),
        ]);
        if (mine!==ticket) return;
        racing = menu;
        siteOptions(type);
        const pad=$(type==='savok'?'point':'pad');
        if(initial?.site){
          const val=[...pad.options].find(o=>o.value===initial.site||o.value==='race:'+initial.site)?.value;
          if(!val)throw Error('Unknown race site');
          pad.value=val;
        }
        choice = {type, images};
        setSite();
        pending=false;
        paint();
        return;
      }
      const [{readChoice,drawPlan},raw] = await Promise.all([import('./plan.js'),file?.text()]);
      if (mine!==ticket) return;
      const selection = readChoice(type, raw, garage.spec().radius, text('sprint'));
      drawPlan($('preview'), selection);
      Object.assign(choice,selection);
      race=!!initial?.race;
    } catch {
      if (mine!==ticket) return;
      fault = 'invalid';
    }
    pending=false;
    paint();
  }
  document.getElementById('fleet-list').addEventListener('click', paint);
  $('open').onclick = () => $('file').click();
  $('file').onchange = e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) select('file',file);
  };
  root.ondragover = e => { e.preventDefault(); root.classList.add('qf-over'); };
  root.ondragleave = e => { if (!root.contains(e.relatedTarget)) root.classList.remove('qf-over'); };
  root.ondrop = e => {
    e.preventDefault(); root.classList.remove('qf-over');
    const file = e.dataTransfer?.files[0];
    if (file) { show('prep'); select('file',file); }
  };
  $('point').onchange = () => {
    if (choice.type!=='savok' || pending || fault) return;
    setSite();
    paint();
  };
  $('pad').onchange = () => {
    if (choice.type!=='luzhniki' || pending || fault) return;
    setSite();
    paint();
  };
  for (const id of ['stock','sprint','savok','luzhniki']) $(id).onclick = () => select(id);
  for (const id of ['free','race']) $(id).onclick = () => { race=id==='race'; paint(); };
  function back(){
    if(garage.collapseViewer())return;
    if(backToPrep && current!=='prep')show('prep');
    else root.close();
  }
  root.oncancel=e=>{ if(!e.defaultPrevented){e.preventDefault();back();} };
  function show(tab,returnToSetup=false){
    ++route;
    current=tab; root.dataset.tab=tab; setActive(tab);
    backToPrep=returnToSetup;
    garage.collapseViewer();
    chart.hidden=tab!=='tracks';
    page.scrollTop=0;
    paint();
  }
  function confirm(saveMap){
    const value={...confirmedFlight(),...garage.detail()};
    if(saveMap && choice.type!=='file'){
      value.map=choice.type;value.site=choice.site?.id||choice.doc?.point||'';
      value.race=race || !!choice.site;
    }
    garage.remember();
    try{localStorage.setItem(savedSetup,JSON.stringify(value));}catch{}
    document.dispatchEvent(new CustomEvent('quadro:flight-selection',{detail:value}));
  }
  document.getElementById('fleet-detail').onclick=()=>show('garage',true);
  document.getElementById('fleet-use').onclick=()=>{
    if(garage.blocked())return;
    confirm(false);
    show('prep');
  };
  function tracks(extra={},instant=false){
    show('tracks',true);
    const type=['savok','luzhniki'].includes(extra.map)?extra.map:choice.type==='savok'?'savok':'luzhniki';
    racing.showSites(chart,type,extra.site || (choice.type===type&&!extra.mm?choice.site?.id:null),
      Number(extra.mm)||garage.spec().mm, text, garage.detail(), instant, async (map,id,compatible)=>{
        show('prep');
        if(map!==choice.type||fault||!choice.images)await select(map,null,{site:id});
        else{
          const pad=$(map==='savok'?'point':'pad');
          pad.value='race:'+id;
          pad.dispatchEvent(new Event('change',{bubbles:true}));
        }
        if(!root.open || current!=='prep')return;
        if(!compatible&&!instant)show('garage',true);
        else $(map==='savok'?'point':'pad').focus({preventScroll:true});
      });
  }
  root.onclose = () => {
    if (root.open) return;
    ++route;fc.cancel();
    root.classList.remove('qf-over');
    if (pending) select('stock');
  };
  $('start').onclick = async () => {
    if (!root.open || pending || fault || mismatch() || fc.blocked() || garage.blocked()) return;
    if(current!=='prep')return;
    const generation=garage.generation(), session=route;
    // A previous status is not a reservation. Recheck and never launch a
    // different course, pad, or drone if the pilot edits setup while waiting.
    const request = {doc:choice.doc, race, drone:garage.selected(), raceSiteId:choice.site?.id};
    const selection = ticket;
    if (!await fc.check() || !root.open || fc.blocked() || pending || fault) return;
    if (session!==route || generation!==garage.generation() || garage.blocked()) return;
    try { request.assembly=await garage.flight(); }
    catch (error) { console.warn('Workshop launch blocked',error);paint();return; }
    if (session!==route || !root.open || pending || fault || mismatch() || fc.blocked() ||
      document.querySelector('dialog[open]:not(#qf-dialog)') ||
      generation!==garage.generation() || garage.blocked() || selection !== ticket || request.doc !== choice.doc ||
      race !== request.race || request.drone !== garage.selected()) return;
    root.close();
    await launch(request);
    if(document.getElementById('start-overlay').classList.contains('hidden'))confirm(true);
  };
  function localize() {
    root.querySelectorAll('[data-qf]').forEach(n => n.textContent = text(n.dataset.qf));
    showCounts();
    if (racing && choice.images) siteOptions(choice.type);
    if(racing && current==='tracks')tracks({...chart.dataset},chart.dataset.instant==='true');
    $('home').textContent = '← '+text('home');
    paint();
  }
  $('home').onclick = () => location.reload();
  document.addEventListener('quadro:language',localize);
  localize();
  async function open(issue='',tab='prep',extra={}) {
    if(tab==='back'){if(root.open)back();return;}
    if(tab==='home'){if(root.open&&!garage.collapseViewer())root.close();return;}
    const fresh=!root.open;
    const saved=confirmedFlight();
    show(tab==='garage'?'garage':'prep');
    const session=route;
    if(fresh){
      root.showModal();
      $('point').selectedIndex=0;
      $('pad').selectedIndex=0;
    }
    const check=fresh||tab==='quick'?fc.check():null;
    const ready=fresh?garage.open(!!issue,extra.board):null;
    if(issue){ fault=issue;paint(); return; }
    let loading;
    if(extra.file)loading=select('file',extra.file,extra);
    else if(fresh || (tab!=='tracks' && (extra.map||extra.site||extra.race!==undefined))){
      const map=choices.includes(extra.map)?extra.map:fresh?saved.map:choice.type;
      if(choices.includes(map))loading=select(map,null,(extra.map||extra.site)?extra:{...saved,...extra});
    }
    const selection=ticket;
    await Promise.all([ready,loading]);
    if(!root.open || route!==session || selection!==ticket)return;
    if(extra.id)garage.select(extra.id);
    if(tab==='quick' && saved.race && !race && !choice.site)return;
    if(tab==='tracks'){
      racing??=await import('./raceMenu.js');
      if(root.open&&session===route)tracks(extra);
    }else if(tab==='lab'){
      await garage.workshop(extra.section);
    }else if(tab==='quick' && !fault && !pending){
      const generation=garage.generation();
      if(saved.key===garage.detail().key && saved.id===garage.selected() &&
        await check && root.open && session===route && selection===ticket && generation===garage.generation())$('start').click();
    }
  }
  opener.addEventListener('click',() => { if (!opener.closest('[inert]') && !root.open) open(); });
  return open;
}
