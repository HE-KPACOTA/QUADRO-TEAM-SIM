import { mountBars, navigate, say } from './shell.js';
import { ic } from './icons.js';
import { art } from './assets.js';
import { fleet } from '../fleet/catalog.js';
import { videoProfile } from '../betaflight/videoProfile.js';
import { installSearch } from './search.js';
import './home.css';

const $ = id => document.getElementById(id);
const cards = [
  ['tracks','action','flag'],['garage','void','drone'],
  ['lab','type-r-split','tool'],['editor','ext','map']
];
const local = key => '<span data-home-text="'+key+'"></span>';

export function prepareHome(board, cfg, saved) {
  const panel = document.createElement('div');
  panel.className = 'pro-stage';
  panel.innerHTML =
    '<div class="motif"></div><div class="heroShip"><img alt="" draggable="false"></div>'+
    '<div class="heroText"><div class="meta"><span class="stripes"></span>'+local('map')+
    '<b>/</b>'+local('place')+'</div><h1>'+local('top')+'<br>'+local('sub')+'</h1>'+
    '<p>'+ic('drone')+local('name')+'<i></i>'+local('mm')+'<i></i>'+local('video')+'<i></i>'+local('mode')+'</p>'+
    '<div class="cta"><button type="button" class="primary" data-pro-go="quick" id="pro-quick">'+
    ic('play')+local('quick')+'<kbd>Enter</kbd></button></div></div>'+
    '<button type="button" data-pro-go="garage" class="heroName"><span><small>'+local('active')+
    '</small><strong>'+local('name')+'</strong></span>'+ic('right')+'</button><div class="tiles"></div>';
  board.append(panel);
  const start = $('btn-start');
  start.innerHTML = ic('map')+local('choose');
  panel.querySelector('.cta').append(start);
  cards.forEach(([tab,pic,icon],i)=>{
    const el = tab==='editor' ? $('qm-map-editor') : document.createElement('button');
    if(tab!=='editor') { el.type='button'; el.dataset.proGo=tab; }
    el.className='tile tile'+i;
    el.innerHTML='<img alt="" src="'+art[pic]+'"><div></div><b>'+ic(icon)+'</b>'+
      '<strong data-home-text="'+tab+'"></strong>'+local(tab+'Sub')+ic('next');
    panel.querySelector('.tiles').append(el);
  });
  const image = $('qm-art');
  image.insertAdjacentHTML('afterend','<div class="pro-veil"></div>');
  mountBars(board,'home');
  let current=saved(), sites=null;
  function paint() {
    const {id,mm,race,map,site,name,hd} = current;
    const venue = map==='savok'||map==='luzhniki';
    const course = venue && sites?.(map).find(s=>s.id===site);
    const loc = $(map==='savok'?'qf-point':'qf-pad');
    const spot = loc && [...loc.options].find(opt=>opt.value===site)?.textContent;
    const main = {luzhniki:'dusk',savok:'bash',stock:'stock',sprint:'sprint'}[map] || 'dusk';
    const area = ({luzhniki:say('Лужники','Лужнікі','Luzhniki'),savok:say('Савок','Савок','Savok'),
      stock:say('Промзона','Прамзона','Industrial park'),sprint:say('Спринт','Спрынт','Sprint')})[map];
    const sky = art[map==='savok'&&spot?site:main] || art[main];
    if(image.getAttribute('src')!==sky) image.src=sky;
    const model = panel.querySelector('.heroShip img');
    model.src=art[id] || art['type-r'];
    const count = sites && sites('luzhniki').length+sites('savok').length;
    const captions = {
      map:area,place:course?.name || (venue && spot) ||
        (map==='sprint'?say('Пробная трасса','Пробная траса','Practice track'):say('Старт','Старт','Launch')),
      top:race?say('Гонка','Гонка','Time'):say('Свободный','Вольны','Free'),
      sub:race?say('на время','на час','trial'):say('полёт','палёт','flight'),
      name,mm:mm ? mm+say(' мм',' мм',' mm') : say('Учебный','Навучальны','Trainer'),
      video:hd?'HDZero':say('Аналог','Аналаг','Analog'),mode:(cfg.defaultMode||'angle').toUpperCase(),
      quick:say('Быстрый старт','Хуткі старт','Quick start'),choose:say('Выбрать карту','Выбраць карту','Choose map'),
      active:say('Активный дрон','Актыўны дрон','Selected drone'),
      tracks:say('Гонки на время','Гонкі на час','Time trials'),
      tracksSub: (count?count+say(' трассы · ',' трасы · ',' courses · '):'')+say('4 класса','4 класы','4 classes'),
      garage:say('Ангар','Ангар','Hangar'),garageSub:fleet.length+say(' дронов · Свои сборки',' дронаў · Свае зборкі',' drones · My builds'),
      lab:say('Мастерская','Майстэрня','Workshop'),labSub:say('Сборка · Пайка · Тесты','Зборка · Пайка · Тэсты','Parts · Soldering · Tests'),
      editor:say('Редактор карт','Рэдактар карт','Map editor'),editorSub:say('Рельеф · Объекты · Гонки','Рэльеф · Аб’екты · Гонкі','Terrain · Objects · Races')
    };
    for (const n of panel.querySelectorAll('[data-home-text]')) n.textContent=captions[n.dataset.homeText];
  }
  // Pre-existing workshop selections may predate the optional quick-start record.
  // Read only via the same normaliser and validator as the hangar, never via a new store.
  async function refreshBuild() {
    const snapshot=current;
    if(!snapshot.key) return;
    try {
      const { savedBuilds } = await import('../workshop/library.js');
      const row = (await savedBuilds()).find(item=>item.key===snapshot.key);
      if (snapshot!==current || !row || !fleet.some(item=>item.id===row.build.id)) return;
      current={...snapshot, id:row.build.id, name:row.build.name, mm:row.spec?.mm ?? snapshot.mm,
        hd:videoProfile(row.build.id,row.spec?.hd).hd};
      paint();
    } catch { /* The picker reports unavailable or invalid builds before launch. */ }
  }
  refreshBuild();
  function resize(){
    const scale=Math.min(innerWidth/1600, (innerHeight - board.querySelector('.pro-top').offsetHeight -
      board.querySelector('.pro-foot').offsetHeight)/746);
    panel.style.setProperty('--stage',Math.max(.25,scale));
  }
  resize(); window.addEventListener('resize',resize);
  document.addEventListener('quadro:flight-selection',e=>{ current=e.detail;paint();refreshBuild(); });
  document.addEventListener('quadro:language',()=>queueMicrotask(paint));
  $('qm-dialog').addEventListener('close',paint);
  paint();
  // Keep the 3D world and race models out of the critical path.
  import('../flight/raceSites.js').then(m=>{sites=m.sitesFor;paint();}).catch(()=>{});
  return paint;
}

export function installNavigation({board, reopen, options, open, radio, paint}) {
  const search = installSearch();
  const picker = $('qf-dialog');
  paint();
  const available = () => !board.closest('[inert],.hidden') &&
    ![...document.querySelectorAll('dialog[open]')].some(d=>d!==picker);
  document.addEventListener('click',event=>{
    const action = event.target.closest?.('[data-pro-go]');
    if(action && (board.contains(action)||picker?.contains(action)))navigate(action.dataset.proGo);
  });
  document.addEventListener('quadro:pro-nav',event=>{
    if (!available()) return;
    const {tab,extra={}}=event.detail || {};
    if (['prep','garage','home','back','tracks','lab','quick'].includes(tab)) return reopen('',tab,extra);
    if (tab==='settings'||tab?.startsWith('prefs-')) return open(options,tab.split('-')[1]);
    if (['keys','monitor','channels','radio'].includes(tab)) return radio(tab==='radio'?'monitor':tab);
    if (tab==='search'||tab==='index') return search();
    if (tab==='music') return $('qm-music-enable')?.click();
    if (tab==='intro' && !picker?.open) return $('qa-replay')?.click();
    if (tab==='editor'){
      const dest = new URL($('qm-map-editor').href);
      if (extra.section) dest.searchParams.set('section',extra.section);
      location.assign(dest);
    }
    if (tab==='fullscreen' && document.fullscreenEnabled) {
      const transition = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      transition.catch(()=>{});
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented || e.repeat || e.isComposing || e.altKey || !available()) return;
    if((e.metaKey||e.ctrlKey) && e.code==='KeyK') { e.preventDefault(); search(); return; }
    if (e.key==='Enter' && !picker?.open && !e.metaKey && !e.ctrlKey && !e.shiftKey &&
        [document.body,document.documentElement,board].includes(e.target)) {
      e.preventDefault(); navigate('quick');
    }
  });
  const url = new URL(location.href);
  if(url.searchParams.get('quadroMap')==='1'){
    const key='quadro.pro.editor.transfer.v1';
    let raw;
    try{raw=sessionStorage.getItem(key);}catch{}
    if(!raw) return;
    // Use the ordinary local map parser, size check and spawn validation.
    const transfer=()=>{
      if (!available()) return;
      url.searchParams.delete('quadroMap');
      history.replaceState(history.state,'',url);
      try{sessionStorage.removeItem(key);}catch{}
      reopen('','prep',{file:new File([raw],'editor.quadro.json',{type:'application/json'})});
    };
    queueMicrotask(()=>{
      const intro = $('qa-intro');
      if (intro?.open) intro.addEventListener('close',transfer,{once:true});
      else transfer();
    });
  }
}
