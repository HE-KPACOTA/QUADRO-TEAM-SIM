import {ids,load,save,normalize,profile,clamp,language} from './settings.js';
import {createOverlay,icon} from './render.js';
import {example} from './telemetry.js';
import {strings} from './text.js';
import './overlay.css';
import './editor.css';

const names=['race','training','free'];
const $=id=>document.getElementById('qe-'+id);
const tr=k=>'<span data-qt="'+k+'"></span>';
const opt=(k,s=k)=>'<option value="'+k+'" data-qt="'+s+'"></option>';
const row=(key,tag)=>'<label class="qe-field">'+tr(key)+tag+'</label>';
const pick=(key,values)=>'<span class="qe-pick"><select id="qe-'+key+'">'+values.map(x=>typeof x==='string'?opt(x):opt(x[0],x[1])).join('')+'</select>'+icon('down')+'</span>';
const accordion=(k,inner)=>'<section class="qe-section"><button type="button" class="qe-section-head" aria-controls="qe-pane-'+k+'" id="qe-tab-'+k+'">'+icon(k)+tr(k)+icon('down')+'</button><div class="qe-form" id="qe-pane-'+k+'">'+inner+'</div></section>';
function markup(){
  const screen=
    row('pilot','<input type="text" id="qe-pilot" maxlength="16" spellcheck="false" autocomplete="off">')+
    row('font',pick('font',['fpv','digital','sport']))+
    '<label class="qe-field qe-range"><span>'+tr('scale')+'<output id="qe-value" for="qe-scale"></output></span><input id="qe-scale" type="range" min="70" max="145" step="5"></label>'+
    row('aspect',pick('aspect',['auto',['wide','16 : 9'],['classic','4 : 3']]))+
    row('units',pick('units',['metric','imperial']));
  const timers=[1,2].map(n=>'<div class="qe-timer">'+row('timer'+n,pick('source'+n,['flight','session','armed']))+
      '<div class="qe-two">'+row('prec',pick('prec'+n,[[0,'00:00'],[1,'00:00.0'],[2,'00:00.00']]))+
      row('seconds','<input type="number" id="qe-sec'+n+'" min="0" max="59999" step="1">')+'</div></div>').join('')+'<small>'+tr('noAlarm')+'</small>';
  const alarms=['voltage','alt','speed'].map((key,i)=>'<label class="qe-field"><span id="qe-cap-'+key+'"></span><input id="qe-limit-'+key+'" type="number" min="0" step="'+(i===0?'.1':'1')+'"></label>').join('')+
    '<small>'+tr('noAlarm')+'</small><label class="qe-test"><input id="qe-test" type="checkbox">'+tr('hint')+'</label><small>'+tr('sim')+'</small>';
  return `<div class="qe-board">
    <header class="qe-header"><strong>${tr('settings')}</strong></header>
    <div class="qe-band"><section class="qe-panel">
      <div class="qe-toolbar">
        <h2 tabindex="-1" id="qe-title" autofocus>${icon('display')}${tr('title')}</h2>
        <div class="qe-profiles" role="group">${names.map((name,i)=>'<button type="button" id="qe-p'+i+'"><b>'+(i+1)+'</b>'+tr(name)+'</button>').join('')}</div>
        <label class="qe-switch">${tr('on')}<input type="checkbox" id="qe-on"></label>
      </div>
      <div class="qe-main">
        <aside class="qe-left">
          <div class="qe-list-head"><h3>${tr('elements')}</h3>${names.map((n,i)=>'<button type="button" id="qe-col'+i+'">'+(i+1)+'</button>').join('')}</div>
          <div class="qe-search">${icon('search')}<input id="qe-search" type="search" autocomplete="off"></div>
          <div id="qe-list"></div>
        </aside>
        <section id="qe-center">
          <div class="qe-center-head">
            <h3>${tr('preview')}</h3>
            <label class="qe-check"><input id="qe-grid" type="checkbox">${tr('grid')}</label>
            <button type="button" id="qe-full">${icon('expand')}</button>
          </div>
          <div id="qe-frame">
            <div class="qe-window"><div id="qe-overlay" class="qosd-layer"></div></div>
            <div class="qe-off">${tr('off')}</div>
          </div>
          <div class="qe-guide"><span>${icon('drag')}${tr('drag')}</span><button type="button" id="qe-reset">${icon('reset')}${tr('reset')}</button></div>
        </section>
        <aside class="qe-right">${accordion('screen',screen)}${accordion('timers',timers)}${accordion('alarms',alarms)}</aside>
      </div>
    </section></div>
    <footer class="qe-actions">
      <button type="button" id="qe-save">${icon('save')}<em>${tr('save')}</em><kbd>Enter</kbd></button>
      <button type="button" id="qe-back">${icon('back')}<em>${tr('back')}</em><kbd>Esc</kbd></button>
    </footer>
  </div>`;
}
export function installOSD(){
  const section=document.getElementById('qm-options');
  if(!section||$('open'))return;
  const launch=document.createElement('button');
  launch.type='button';launch.id='qe-open';launch.setAttribute('aria-controls','qe-dialog');launch.setAttribute('aria-haspopup','dialog');
  const controller=section.querySelector('[data-controller]');
  if(controller){
    const pair=document.createElement('div');pair.className='qe-shortcuts';
    controller.before(pair);pair.append(controller,launch);
  }else{
    const anchor=section.querySelector('details');
    section.insertBefore(launch,anchor||null);
  }
  const dialog=document.createElement('dialog');
  dialog.id='qe-dialog';dialog.setAttribute('aria-labelledby','qe-title');document.body.append(dialog);
  let init=false,lang,t,draft,overlay,selected='',zoom=false,drag=null,undo=null;
  const current=()=>draft.profiles[draft.active];
  const rows=new Map();
  function localize(){
    lang=language();t=strings(lang);
    launch.innerHTML=icon('display')+'<span>'+t('title')+'</span>'+icon('next');
    if(!init)return;
    for(const node of dialog.querySelectorAll('[data-qt]'))node.textContent=t(node.dataset.qt);
    $('search').placeholder=t('search');$('search').setAttribute('aria-label',t('search'));
    dialog.querySelector('.qe-profiles').setAttribute('aria-label',t('profiles'));
    names.forEach((name,i)=>{
      $('col'+i).title=t('profile')+' '+(i+1)+' · '+t(name);
      $('col'+i).setAttribute('aria-label',$('col'+i).title);
    });
    for(const [id,row] of rows){
      const label=row.querySelector('button');label.textContent=t(id);label.title=t(id);
      row.querySelectorAll('input').forEach((input,i)=>{
        input.setAttribute('aria-label',t(id)+' · '+t(names[i]));
        input.title=input.getAttribute('aria-label');
      });
      const node=overlay.nodes.get(id);node.setAttribute('aria-label',t(id));node.title=t(id)+' · '+t('keys');
    }
    $('empty').textContent=t('empty');
  }
  function filter(){
    const term=$('search').value.toLowerCase().trim().replaceAll('ё','е');
    let empty=true;
    for(const [id,row] of rows){
      row.hidden=!(t(id)+' '+id).toLowerCase().replaceAll('ё','е').includes(term);
      if(!row.hidden)empty=false;
    }
    $('empty').hidden=!empty;
  }
  function pane(k){
    for(const key of ['screen','timers','alarms']){
      $('pane-'+key).hidden=key!==k;
      $('tab-'+key).setAttribute('aria-expanded',key===k?'true':'false');
    }
  }
  function select(id=''){
    if(selected){
      overlay.nodes.get(selected).classList.remove('qe-selected');
      rows.get(selected).classList.remove('qe-picked');
    }
    selected=id;
    if(id){
      overlay.nodes.get(id).classList.add('qe-selected');
      rows.get(id).classList.add('qe-picked');
    }
  }
  function draw(){
    const p=current(), layer=$('overlay');
    $('frame').classList.toggle('qe-disabled',!p.enabled);
    const forced=$('test').checked;
    overlay.layout(p);
    overlay.refresh(example,forced?{...p,visible:{...p.visible,warning:true}}:p,lang,forced||selected==='warning'?t('test'):'');
    if(forced){
      const warning=overlay.nodes.get('warning');
      warning.lastChild.textContent=t('test');
      warning.classList.add('qosd-alert');
    }
    layer.classList.toggle('qe-grid',$('grid').checked);
    $('value').textContent=p.scale+'%';
    $('scale').style.setProperty('--pos',((p.scale-70)/.75)+'%');
  }
  const limitKeys=['voltage','alt','speed'];
  function factor(i){
    return current().units==='imperial'?[1,1/.3048,1/1.609344][i]:1;
  }
  function sync(){
    const p=current();
    names.forEach((name,i)=>{
      for(const id of ['p','col'])$(id+i).setAttribute('aria-pressed',String(i===draft.active));
    });
    $('list').dataset.active=draft.active;
    for(const [id,row] of rows){
      row.querySelectorAll('input').forEach((c,i)=>c.checked=draft.profiles[i].visible[id]);
      row.classList.toggle('qe-used',p.visible[id]);
    }
    $('on').checked=p.enabled;
    for(const id of ['pilot','font','scale','units','aspect'])$(id).value=p[id];
    p.timers.forEach((timer,i)=>{
      $('source'+(i+1)).value=timer.source;
      $('sec'+(i+1)).value=timer.alarm;
      $('prec'+(i+1)).value=timer.prec;
    });
    const suffix=p.units==='imperial'?['','ft','mph']:lang==='en'?['','m','km/h']:['','м',lang==='be'?'км/г':'км/ч'];
    limitKeys.forEach((key,i)=>{
      $('cap-'+key).textContent=t(['minV','high','fast'][i])+(i?', '+suffix[i]:'');
      const el=$('limit-'+key);
      el.max=i?Math.floor([16.8,10000,1000][i]*factor(i)):16.8;
      el.value=i?Math.round(p.limits[key]*factor(i)):p.limits[key];
    });
    draw();
  }
  function resetUndo(){
    undo=null;
    $('reset').lastChild.textContent=t('reset');
  }
  function changeProfile(i){
    draft.active=i;resetUndo();select();$('test').checked=false;sync();
  }
  function toggleZoom(value){
    zoom=value;
    dialog.classList.toggle('qe-zoom',value);
    $('full').innerHTML=icon(value?'shrink':'expand');
    $('full').title=t(value?'shrink':'expand');
    $('full').setAttribute('aria-label',$('full').title);
    $('full').setAttribute('aria-pressed',String(zoom));
    if(zoom)dialog.scrollTop=0;
  }
  function finish(doSave){
    if(zoom&&!doSave){toggleZoom(false);return;}
    if(doSave){
      const ok=save(draft);
      const note=document.getElementById('qm-save');
      if(note){delete note.dataset.i18n;note.textContent=t(ok?'saved':'temp');note.hidden=false;}
    }
    drag=null;toggleZoom(false);dialog.close();launch.focus({preventScroll:true});
  }
  function move(id,x,y,grid=false){
    const place=v=>clamp(grid?Math.round(v/5)*5:Math.round(v*10)/10,0,100);
    current().pos[id]=[place(x),place(y)];
    overlay.position(id,current().pos[id]);
    resetUndo();
  }
  function bindField(id,node){
    node.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||!current().enabled)return;
      e.preventDefault();select(id);node.focus({preventScroll:true});node.setPointerCapture(e.pointerId);
      const b=node.getBoundingClientRect();
      drag={id,pointer:e.pointerId,x:e.clientX-b.left-b.width/2,y:e.clientY-b.top-b.height/2};
    };
    node.onpointermove=e=>{
      if(!drag||drag.pointer!==e.pointerId||drag.id!==id)return;
      const r=$('overlay').getBoundingClientRect();
      move(id,(e.clientX-r.left-drag.x)*100/r.width,(e.clientY-r.top-drag.y)*100/r.height,$('grid').checked);
    };
    node.onlostpointercapture=()=>{drag=null;};
    node.onkeydown=e=>{
      const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if(dir){
        e.preventDefault();select(id);
        const [x,y]=current().pos[id],step=e.shiftKey?2:.2;
        move(id,x+step*dir[0],y+step*dir[1]);
      }else if(e.key==='Delete'||e.key==='Backspace'){
        e.preventDefault();current().visible[id]=false;select();resetUndo();sync();
      }else if(e.key===' '){e.preventDefault();select(id);draw();}
    };
  }
  function fit(){
    // Auto previews the flight window. On portrait screens keep a readable
    // landscape preview for the simulator that will run in landscape.
    const ratio=window.innerWidth/window.innerHeight;
    $('overlay').parentElement.style.setProperty('--ar',ratio<1?16/9:ratio);
    const list=$('list'),cssWidth=dialog.querySelector('.qe-board').clientWidth;
    if(list.clientHeight&&cssWidth){
      const count=Math.max(1,Math.round(list.clientHeight/(cssWidth*.0242)));
      list.style.setProperty('--rowH',list.clientHeight/count+'px');
    }
  }
  function buildList(){
    ids.forEach(id=>{
      const row=document.createElement('div');row.className='qe-row';row.dataset.id=id;
      const label=document.createElement('button');label.type='button';row.append(label);
      label.onclick=()=>{
        if(!current().visible[id]){current().visible[id]=true;resetUndo();}
        select(id);sync();
      };
      names.forEach((name,i)=>{
        const holder=document.createElement('label');
        const c=document.createElement('input');c.type='checkbox';c.id='qe-check-'+i+'-'+id;
        c.onchange=()=>{
          draft.profiles[i].visible[id]=c.checked;
          if(i===draft.active)select(c.checked?id:'');
          resetUndo();sync();
        };
        holder.append(c);row.append(holder);
      });
      rows.set(id,row);$('list').append(row);
      bindField(id,overlay.nodes.get(id));
    });
    const empty=document.createElement('p');empty.id='qe-empty';$('list').append(empty);
  }
  function numField(id,update,step=1){
    const el=$(id);
    function change(finish){
      if(!finish&&el.value==='')return;
      const value=clamp(Math.round((el.valueAsNumber||0)/step)*step,0,+el.max);
      update(+value.toFixed(2));if(finish)el.value=+value.toFixed(2);
      resetUndo();draw();
    }
    el.oninput=()=>change(false);el.onchange=()=>change(true);
  }
  function prepare(){
    init=true;dialog.innerHTML=markup();
    overlay=createOverlay($('overlay'),true);buildList();
    const observer=new ResizeObserver(fit);
    observer.observe($('list'));observer.observe(dialog);
    $('search').oninput=filter;
    $('grid').onchange=draw;
    $('test').onchange=draw;
    $('on').onchange=()=>{current().enabled=$('on').checked;resetUndo();draw();};
    $('full').onclick=()=>toggleZoom(!zoom);
    $('save').onclick=()=>finish(true);$('back').onclick=()=>finish(false);
    $('reset').onclick=()=>{
      if(undo){draft.profiles[draft.active]=undo;resetUndo();}
      else{undo=current();draft.profiles[draft.active]=profile(draft.active);$('reset').lastChild.textContent=t('undo');}
      $('test').checked=false;select();sync();
    };
    names.forEach((name,i)=>{$('p'+i).onclick=$('col'+i).onclick=()=>changeProfile(i);});
    for(const key of ['screen','alarms','timers'])$('tab-'+key).onclick=()=>pane(key);
    for(const key of ['pilot','font','scale','aspect','units'])$(key).oninput=e=>{
      current()[key]=key==='scale'?e.target.valueAsNumber:e.target.value;
      resetUndo();
      if(key==='units')sync();else draw();
    };
    for(let i=1;i<=2;i++){
      $('source'+i).onchange=e=>{current().timers[i-1].source=e.target.value;resetUndo();draw();};
      $('prec'+i).onchange=e=>{current().timers[i-1].prec=+e.target.value;resetUndo();draw();};
      numField('sec'+i,val=>current().timers[i-1].alarm=val);
    }
    limitKeys.forEach((key,i)=>numField('limit-'+key,val=>current().limits[key]=val/factor(i),i?1:.1));
    $('overlay').onpointerdown=e=>{if(e.target===$('overlay')){select();draw();}};
    dialog.oncancel=e=>{e.preventDefault();finish(false);};
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape'){
        e.preventDefault();if(!e.repeat)finish(false);
      }else if(e.key==='Enter'&&!e.isComposing&&!e.repeat&&e.target.tagName!=='BUTTON'&&e.target.tagName!=='SELECT'){
        e.preventDefault();finish(true);
      }
    };
  }
  launch.addEventListener('click',()=>{
    if(dialog.open)return;
    if(!init)prepare();
    draft=load()||normalize(null);localize();select();resetUndo();
    $('grid').checked=$('test').checked=false;
    $('search').value='';filter();pane('screen');toggleZoom(false);sync();
    dialog.showModal();fit();dialog.scrollTop=0;$('list').scrollTop=0;
    $('title').focus({preventScroll:true});
  });
  document.addEventListener('quadro:language',localize);
  localize();
}
