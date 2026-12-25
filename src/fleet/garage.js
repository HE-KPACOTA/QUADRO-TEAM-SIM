import { ic } from '../pro/icons.js';
import { art } from '../pro/assets.js';
import { keepDrone, fleet, savedDrone, findDrone } from './catalog.js';
import { droneSpec } from './specs.js';
import { videoProfile } from '../betaflight/videoProfile.js';
import './garage.css';

const photos = {
  'type-r':new URL('./images/type-r.jpg',import.meta.url).href,
  void:new URL('./images/void.jpg',import.meta.url).href,
  moth26:new URL('./images/moth26.jpg',import.meta.url).href,
  pyro:new URL('./images/pyro.jpg',import.meta.url).href,
  solovey:new URL('./images/solovey.png',import.meta.url).href,
  vader:new URL('./images/vader.jpg',import.meta.url).href,
};
const labels={
  model:['Модель','Мадэль','Model'],
  assembly:['Мои сборки','Мае зборкі','My builds'],
  group:['Ангар','Ангар','Hangar'],
  pick:['Выбрать дрон','Выбраць дрон','Select drone'],
  size:['Класс','Клас','Class'],
  prop:['Пропеллеры','Прапелеры','Propellers'],
  dry:['Масса без АКБ','Маса без АКБ','Dry mass'],
  osd:['OSD','OSD','OSD'],
  drone:['Дрон','Дрон','Drone'],
  photo:['Фото','Фота','Photo'],
  turn:['Поверните мышью или стрелками','Павярніце мышшу або стрэлкамі','Drag or use arrow keys to rotate'],
  enlarge:['Увеличить','Павялічыць','Enlarge'],
  shrink:['Свернуть','Згарнуць','Collapse'],
  loading:['Загрузка модели…','Загрузка мадэлі…','Loading model…'],
  no3d:['Предпросмотр 3D недоступен','Прагляд у 3D недаступны','3D preview unavailable'],
  unavailable:['Фото недоступно','Фота недаступнае','Photo unavailable'],
  speed:['Макс. скорость','Макс. хуткасць','Top speed'],
  kmh:['км/ч','км/г','km/h'],
  mass:['Масса без АКБ / с АКБ','Маса без АКБ / з АКБ','Dry / takeoff mass'],
  grams:['г','г','g'],
  battery:['Аккумулятор','Акумулятар','Battery'],
  capacity:['мА·ч','мА·г','mAh'],
  endurance:['Гонка / спокойный полёт','Гонка / спакойны палёт','Race / cruise'],
  minutes:['мин','хв','min'],
  video:['Видеосвязь','Відэасувязь','Video link'],
  trainer:['Без класса','Без класа','Unclassified'],
  races:['Участие в гонках','Удзел у гонках','Race entry'],
  loaded:['Масса с АКБ','Маса з АКБ','Takeoff mass'],
  cruise:['Спокойный полёт','Спакойны палёт','Cruise'],
};
const localized = values=>values[({ru:0,be:1,en:2})[document.documentElement.lang]??0];
const t = key=>localized(labels[key]);
const id = key=>document.getElementById('fleet-'+key);
const svg = path=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>';
const expand = 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6';
const collapse = 'M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6';

export function installGarage(root, onChange, flightRoute) {
  const section=document.createElement('section');
  section.id='fleet';
  section.innerHTML=`
    <div class="fleet-choices qp-panel">
      <h3 id="fleet-title"></h3>
      <div id="fleet-list" role="group" aria-labelledby="fleet-title">
        ${fleet.map(item=>`<button data-drone="${item.id}" aria-label="${item.name}">
          <img alt="" src="${art[item.id]}"><span><b>${item.name}</b><small></small></span></button>`).join('')}
      </div>
      <select id="fleet-builds" hidden></select>
      <button id="fleet-empty">${ic('box')}<span></span></button>
    </div>
    <div class="fleet-view qp-panel">
      <div id="fleet-stage">
        <span id="fleet-tag"></span>
        <img id="fleet-photo" alt="" draggable="false">
        <canvas id="fleet-canvas" hidden tabindex="0"></canvas>
        <button id="fleet-zoom"></button>
        <small id="fleet-hint" role="status" hidden></small>
      </div>
      <div class="fleet-views"><button id="fleet-render"></button><button id="fleet-3d">3D</button><button id="fleet-photo-toggle"></button></div>
    </div>
    <div class="fleet-spec qp-panel">
      <div class="fleet-ident" aria-live="polite"><b id="fleet-name"></b><small id="fleet-type"></small></div>
      <dl id="fleet-specs"></dl>
      <small class="qf-error" id="fleet-warning" role="status" hidden></small>
      <small id="fleet-issue" role="status" hidden></small>
      <div class="ws-tools">
        <button id="fleet-detail">${svg('M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0m14 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0m14 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 5l14 14m0-14L5 19')}<span></span></button>
        <button id="fleet-hangar-pro" type="button" aria-haspopup="dialog"><span></span>PRO</button>
        <button id="fleet-workshop"  type="button" aria-haspopup="dialog">${svg('M14 6 18 2a6 6 0 0 0-7 8l-8 8a2 2 0 0 0 3 3l8-8a6 6 0 0 0 8-7l-4 4z')}<span></span></button>
      </div>
      <button class="qp-red" id="fleet-use"></button>
    </div>`;
  root.querySelector('.qf-pilot h3').after(section);
  const photo=id('photo'), canvas=id('canvas'), hint=id('hint');
  let selected=savedDrone(), viewer, revision=0, original=false, mode3d=false, hintKey='';
  const builds=id('builds'), edit=id('workshop'), issue=id('issue');
  const storageKey='quadro.studio.4.selected';
  let rows=[], current=null, changing=false, generation=0, error='';
  const profile=()=>current?.spec || droneSpec(selected.id);
  function choose(build, preset=selected) {
    current=build||null;
    if(current)original=false;
    selected=current?findDrone(current.build.id):preset;
    builds.value=current?.key||'';
    error='';
    generation++;
    display(mode3d);
    onChange();
  }
  async function refresh(key, start) {
    const {savedBuilds}=await import('../workshop/library.js');
    rows=await savedBuilds();
    if(localStorage.getItem('quadro.hangar.8.history')){
      const host=await import('../hangar/host.js');
      try {await host.recoverEnergy();}
      catch {console.warn('Energy Lab · проверьте склад в Ангаре PRO');}
      rows.push(...host.readyBoards());
    }
    builds.hidden=!rows.length;
    id('empty').hidden=!!rows.length;
    builds.replaceChildren(new Option(localized(['Заводская','Заводская','Factory']),''));
    for (const row of rows) {
      builds.append(new Option((row.invalid?'⚠ ':'')+row.build.name+' · v'+row.revision,row.key));
    }
    const match=key && rows.find(v=>v.key===key);
    choose(match);
    if (key && !match) error=localized(['Сборка удалена. Выберите дрон заново.','Зборка выдалена. Выберыце дрон нанова.','Build deleted. Select a drone again.']);
    if (match && start && !match.invalid) await onChange(start);
  }
  async function load(editing,section) {
    if (changing) return;
    changing=edit.disabled=builds.disabled=id('hangar-pro').disabled=true;
    generation++;
    onChange();
    try {
      let key, start;
      if(editing==='pro'||section==='betaflight'||(editing&&current?.dispatch)) {
        const {openHangar}=await import('../hangar/host.js');
        if(!root.open)return;
        ({key,start}=await openHangar(selected.id,current,editing==='pro'?undefined:(section||'frame'),flightRoute?.()));
      } else if (editing) {
        const {openWorkshop}=await import('../workshop/mount.js');
        if(!root.open)return;
        ({key,start}=await openWorkshop(selected.id,current?.key,section));
      } else {
        try { key=localStorage.getItem(storageKey); } catch {}
      }
      if(root.open)await refresh(key,start);
    } catch (e) {
      console.error('Workshop',e);
      error=localized(['Не удалось открыть мастерскую. Повторите попытку.','Не ўдалося адкрыць майстэрню. Паўтарыце спробу.','Could not open the workshop. Try again.']);
    } finally {
      changing=edit.disabled=builds.disabled=id('hangar-pro').disabled=false;
      info();
      onChange();
      if(editing&&root.open)edit.focus({preventScroll:true});
    }
  }
  builds.onchange=()=>choose(rows.find(row=>row.key===builds.value));
  id('hangar-pro').onclick=()=>load('pro');
  edit.onclick=()=>load(true);
  id('empty').onclick=()=>load(true,'saved');
  function message(key) {
    hintKey=key;
    hint.hidden=!key;
    hint.textContent=key?t(key):'';
  }
  function setZoom(on) {
    root.classList.toggle('fleet-wide',on);
    id('zoom').innerHTML=svg(on?collapse:expand);
    id('zoom').setAttribute('aria-label',t(on?'shrink':'enlarge'));
    id('zoom').setAttribute('aria-expanded',String(on));
  }
  function info() {
    const analog=localized(['Аналог','Аналаг','Analog']);
    const mm=localized([' мм',' мм',' mm']);
    id('hangar-pro').title=t('group')+' PRO';
    id('hangar-pro').setAttribute('aria-label',t('group')+' PRO');
    id('hangar-pro').firstChild.textContent=t('group')+' ';
    id('use').disabled=changing||!!current?.invalid||!!error;
    id('use').innerHTML=ic('plane')+t('pick');
    id('empty').lastChild.textContent=t('assembly')+' · 0';
    id('render').textContent=t('model');
    id('detail').lastChild.textContent=t('group');
    builds.setAttribute('aria-label',t('assembly'));
    if(builds.options[0]) builds.options[0].text=t('assembly')+' · '+(builds.options.length-1)+' / '+localized(['Заводская','Заводская','Factory']);
    const name=current?.build.name||selected.name;
    edit.querySelector('span').textContent=localized(['Мастерская','Майстэрня','Workshop']);
    issue.hidden=!(error||current?.invalid);
    issue.textContent=error||(current?.invalid?'ARM · '+current.invalid:'');
    photo.alt=name;
    id('name').textContent=name;
    const spec=profile();
    const detail=spec.mm ? spec.mm+localized([' мм',' мм',' mm']) : selected.badge||t('trainer');
    id('tag').textContent=localized(selected.style)+' · '+detail+(spec.propIn?' · '+spec.propIn+'″':'');
    if (current) id('tag').textContent=selected.name+' · '+(current.invalid?localized(['Черновик','Чарнавік','Draft']):detail);
    const specs=id('specs');
    const fmt=v=>Math.round(v*10)/10;
    specs.replaceChildren();
    const rows=spec.mm ? [
      ['speed',fmt(spec.kmh)+' '+t('kmh')],
      ['dry',fmt(spec.dryG)+' '+t('grams')],
      ['loaded',fmt(spec.massG)+' '+t('grams')],
      ...(spec.propIn?[['prop',spec.propIn+'″']]:[]),
      ['battery',spec.cells+'S · '+spec.capacityMah+' '+t('capacity')],
      ['endurance',fmt(spec.raceMin)+' / '+fmt(spec.calmMin)+' '+t('minutes')],
    ] : [
      ['races',t('trainer')],
      ['loaded',fmt(spec.massG)+' '+t('grams')],
      ['battery',spec.cells+'S'],
      ['cruise',fmt(spec.calmMin)+' '+t('minutes')],
    ];
    const video=videoProfile(selected.id,spec.hd);
    id('type').textContent=(spec.mm ? spec.mm+mm : t('trainer'))+' · '+(video.hd?'HDZero':analog);
    if(spec.mm)rows.unshift(['size',spec.mm+mm]);
    rows.push(['video',video.hd?'HDZero · 720p60':analog+' · PAL'],['osd',video.cols+' × '+video.rows]);
    if (current?.invalid) rows.length=0;
    for (const [label,value] of rows) {
      const dt=document.createElement('dt'), dd=document.createElement('dd');
      dt.textContent=t(label);
      dd.textContent=value;
      specs.append(dt,dd);
    }
    id('title').textContent=t('group')+'　/　'+fleet.length+localized([' моделей',' мадэляў',' models']);
    id('stage').dataset.model=selected.name;
    id('photo-toggle').textContent=t('photo');
    canvas.setAttribute('aria-label',name+' · '+t('turn'));
    section.querySelectorAll('[data-drone]').forEach(button=>{
      const model=findDrone(button.dataset.drone);
      const short=(model.mm ? model.mm+mm : localized(model.style))+' · '+(videoProfile(model.id).hd?'HDZero':analog);
      button.querySelector('small').textContent=short;
      button.title=model.name+' · '+short;
      button.setAttribute('aria-pressed',String(!current&&selected.id===button.dataset.drone));
    });
  }
  async function display(use3d) {
    const token=++revision;
    mode3d=use3d;
    info();
    id('photo-toggle').setAttribute('aria-pressed',String(!mode3d && original));
    id('render').setAttribute('aria-pressed',String(!mode3d && !original));
    id('photo-toggle').disabled=!!current?.image;
    id('3d').setAttribute('aria-pressed',String(mode3d));
    const src=current?.image || (original?photos[selected.id]:art[selected.id]);
    id('stage').classList.toggle('original',!mode3d && original && !current?.image);
    if(photo.src!==src)photo.src=src;
    photo.hidden=mode3d;
    canvas.hidden=!mode3d;
    message('');
    if(!mode3d) {
      if(photo.complete&&!photo.naturalWidth) message('unavailable');
      return;
    }
    try {
      if(!viewer) {
        message('loading');
        const {turntable}=await import('./turntable.js');
        if(token!==revision || !root.open) return;
        viewer=turntable(canvas);
      }
      if(current?.dispatch){
        await (await import('../hangar/host.js')).restoreGeometry(current);
        if(token!==revision || !root.open)return;
      }
      viewer.show(selected.id,current?.spec ? current.build : undefined);
      message('turn');
    }catch{
      if(token!==revision) return;
      display(false);
      message('no3d');
    }
  }
  photo.onerror=()=>{if(!mode3d)message('unavailable');};
  id('3d').onclick=()=>display(true);
  id('render').onclick=()=>{original=false;display(false);};
  id('photo-toggle').onclick=()=>{original=true;display(false);};
  id('zoom').onclick=()=>setZoom(!root.classList.contains('fleet-wide'));
  section.querySelectorAll('[data-drone]').forEach((button,i)=>{
    button.onclick=()=>{if(!changing)choose(null,fleet[i])};
  });
  function collapseViewer() {
    if(!root.classList.contains('fleet-wide')) return false;
    setZoom(false);
    id('zoom').focus();
    return true;
  }
  root.addEventListener('cancel',e=>{ if(collapseViewer()) e.preventDefault(); });
  root.addEventListener('close',()=>{
    if(root.open)return;
    ++revision;
    setZoom(false);
    viewer?.dispose();viewer=null;
  });
  document.addEventListener('quadro:language',()=>{
    info();
    message(hintKey);
    setZoom(root.classList.contains('fleet-wide'));
  });
  return {
    collapseViewer,
    async open(retry,board){
      original=false;
      if(!retry) {
        selected=board?.preset?findDrone(board.preset):savedDrone();current=null;builds.value='';error='';
        let has=false;
        try { has=!!localStorage.getItem('quadro.hangar.8.history') || Number(localStorage.getItem('quadro.studio.4.count'))>0 || !!localStorage.getItem(storageKey); } catch {}
        if(board)await refresh(board.key);else if(has || rows.length)await load(false);
      }
      setZoom(false);display(false);
    },
    workshop:section=>load(true,section),
    detail:()=>({id:selected.id,key:current?.key||'',name:current?.build.name||selected.name,
      mm:profile().mm,hd:videoProfile(selected.id,profile().hd).hd}),
    select(id){ if(!changing && fleet.some(v=>v.id===id))choose(null,findDrone(id)); },
    selected:()=>selected.id,
    spec:profile,
    blocked:()=>changing||!!current?.invalid||!!error,
    generation:()=>generation,
    async flight() {
      if(changing||current?.invalid||error)throw Error('ARM blocked');
      if(!current)return null;
      const previous=current;
      if(previous.dispatch){
        const {readyBoards,restoreGeometry}=await import('../hangar/host.js');
        const latest=readyBoards().find(x=>x.key===previous.key);
        if(!latest||latest.invalid||latest.revision!==previous.revision||
           latest.dispatch.token!==previous.dispatch.token||
           JSON.stringify(latest.build)!==JSON.stringify(previous.build)){
          if(previous===current){
            error=localized(['Откройте Ангар PRO и выберите борт заново.','Адкрыйце Ангар PRO і абярыце борт зноў.','Reopen Hangar PRO and reselect your build.']);
            info();onChange();
          }
          throw Error('Hangar revision changed');
        }
        await restoreGeometry(latest);
        if(current!==previous)throw Error('Changed build');
        return {spec:latest.spec,build:latest.build,dispatch:latest.dispatch};
      }
      const {savedBuilds}=await import('../workshop/library.js');
      const latest=(await savedBuilds()).find(x=>x.key===previous.key);
      if(!latest||latest.invalid||latest.revision!==previous.revision||
          JSON.stringify(latest.build)!==JSON.stringify(previous.build)) {
        if(previous===current){
          error=localized(['Сборка изменилась. Выберите сохранённую версию.','Зборка змянілася. Выберыце захаваную версію.','Build changed. Select the saved version.']);
          info();onChange();
        }
        throw Error('Workshop revision changed');
      }
      return {spec:latest.spec,build:latest.build};
    },
    remember(){
      keepDrone(selected.id);
      try { localStorage.setItem(storageKey,current?.key||''); } catch {}
    },
  };
}
