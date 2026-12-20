import { art } from '../pro/assets.js';
import { ic } from '../pro/icons.js';
import { plan } from './siteMap.js';
import { worldSteps } from '../../map-editor/src/race/course.js';
import { fleet } from '../fleet/catalog.js';
import { sitesFor } from './raceSites.js';

const strings = {
  distance:['Длина','Даўжыня','Distance'],
  control:['Контроль','Кантроль','Checkpoints'],
  size:['Класс','Клас','Class'],
  heading:['Трассы','Трасы','Courses'],
  class:['Класс дронов','Клас дронаў','Drone class'],
  hint:['Выберите точку на плане или в списке. У ворот нажмите пробел для участия в гонке.', 'Выберыце пункт на плане ці ў спісе. Націсніце прабел каля варот для ўдзелу ў гонцы.', 'Pick a pin or a course in the list. At the gates, press Space to join.'],
  fit:['подходит для этой трассы','падыходзіць для гэтай трасы','fits this course'],
  confirm:['Выбрать точку старта','Выбраць пункт старту','Select start point'],
  here:['Точка старта','Пункт старту','Launch point'],
  line:['Траектория','Траекторыя','Flight path'],
  site:['Точка гонки: ', 'Пункт гонкі: ', 'Race start: '],
  mm:['мм','мм','mm'],
  m:['м','м','m'],
  gates:['КП','КП','CP'],
  pick:['Выберите дрон', 'Выберыце дрон', 'Choose a drone'],
  arena:['Большая арена', 'Вялікая арэна', 'Grand Arena'],
  field:['Поле', 'Поле', 'Pitch'],
};
const local = k => strings[k][{ru:0,be:1,en:2}[document.documentElement.lang] ?? 0];
const size = mm => mm+' '+local('mm');
const compatible = mm => fleet.filter(d=>d.mm===mm).map(d=>d.name).join(' / ');

export function fillSites(select, type) {
  const saved = select.value;
  for (const old of select.querySelectorAll('optgroup[data-races]')) old.remove();
  const sites = sitesFor(type);
  for (const mm of [...new Set(sites.map(s=>s.mm))].sort((a,b)=>a-b)) {
    const group = document.createElement('optgroup');
    group.dataset.races = String(mm);
    group.label = size(mm)+' · '+compatible(mm);
    for (const s of sites.filter(s=>s.mm===mm)) {
      const label = local('site')+s.name+' · '+size(mm);
      group.append(new Option(label, 'race:'+s.id));
    }
    select.append(group);
  }
  select.value = saved;
}

export function selection(type, value) {
  if (!value.startsWith('race:')) return null;
  const site = sitesFor(type).find(s=>'race:'+s.id===value);
  if (!site) throw new RangeError('Bad launch site');
  return site;
}

export const wrongClass = site => local('pick')+' '+size(site.mm)+' · '+compatible(site.mm);

export function locationName(site, text) {
  if (site.venue!=='luzhniki') return text(site.pad);
  if (site.stadium) return local('arena');
  return local('field')+' '+String(site.fieldNumber).padStart(2,'0');
}

// A route diagram uses the exact centres of the selected openings, including
// the upper deck of a ladder. Total distance runs from timing gate to finish.
function metrics(site){
  const points=worldSteps(site.doc, {getHeight:()=>0}).map(step=>step.center);
  const length=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(...p.map((v,j)=>v-points[i][j])),0);
  return {points,meters:Math.round(length)+' '+local('m'),gates:(points.length-2)+' '+local('gates')};
}
export function drawSite(canvas, site, compact=false) {
  const c = canvas.getContext('2d');
  const {points,meters,gates}=metrics(site);
  const x = points.map(p=>p[0]), z = points.map(p=>p[2]);
  const dx = Math.max(...x)-Math.min(...x), dz = Math.max(...z)-Math.min(...z);
  const scale = Math.min(484/Math.max(1,dx),196/Math.max(1,dz));
  const xy = p => [289+scale*(p[0]-Math.min(...x)-dx/2),137+scale*(p[2]-Math.min(...z)-dz/2)];
  c.save();
  c.scale(canvas.width/840,canvas.height/400);
  const fade = c.createLinearGradient(0,0,840,400);
  fade.addColorStop(0,'#182536');
  fade.addColorStop(1,'#101b28');
  c.fillStyle=fade;
  c.fillRect(0,0,840,400);
  c.fillStyle='#92e8fa17';
  for(let i=0;i<840;i+=32) {
    c.fillRect(i,0,1.6,400);
    c.fillRect(0,i,840,1.6);
  }
  if(compact)c.translate(131,60);
  c.lineWidth=6;
  c.lineCap=c.lineJoin='round';
  c.strokeStyle='#ff5261';
  c.beginPath();
  points.forEach((p,i)=>i ? c.lineTo(...xy(p)) : c.moveTo(...xy(p)));
  c.stroke();
  points.forEach((p,i)=>{
    const [u,v] = xy(p);
    c.fillStyle='#fff';
    c.beginPath(); c.arc(u,v,6.6,0,Math.PI*2); c.fill();
    if (i===0) return;
    const [a,b]=xy(points[i-1]);
    if (Math.hypot(u-a,v-b)<66) return;
    c.save();
    c.translate((u+a)/2,(v+b)/2);
    c.rotate(Math.atan2(v-b,u-a));
    c.beginPath(); c.moveTo(-7,-8); c.lineTo(9,0); c.lineTo(-7,8); c.fill();
    c.restore();
  });
  const [u,v] = xy(points[0]);
  c.beginPath(); c.arc(u,v,15,0,Math.PI*2);
  c.fillStyle='#39ffd0'; c.fill();
  c.strokeStyle='#10222c'; c.lineWidth=4; c.stroke();
  const [a,b] = xy(points.at(-1));
  c.fillStyle='#fff'; c.fillRect(a-16,b-16,32,32);
  c.fillStyle='#10222c';
  for (let i=0;i<4;i++) for (let j=i%2;j<4;j+=2) c.fillRect(a-16+i*8,b-16+j*8,8,8);
  if(compact){ c.restore();return; }
  c.fillStyle='#ffffff38'; c.fillRect(584,36,2,200);
  c.textAlign='left';
  c.font='italic 900 48px system-ui,sans-serif';
  c.fillStyle='#fff'; c.fillText(size(site.mm),621,90,201);
  c.font='700 36px system-ui,sans-serif';
  c.fillStyle='#60ffda'; c.fillText(meters,621,155,199);
  c.fillStyle='#d2e0eb'; c.fillText(gates,621,212,198);
  c.restore();
}

export function showSites(modal,type,selected,mm,text,drone,instant,choose) {
  const sites=sitesFor(type);
  const classes=[...new Set(sites.map(s=>s.mm))].sort((a,b)=>a-b);
  modal.dataset.map=type;
  modal.dataset.instant=String(instant);
  modal.innerHTML=`
    <div class="qp-panel qs-select">
      <h2 id="qs-heading">${local('heading')}</h2>
      <div class="qs-venues">${['luzhniki','savok'].map(map=>`<button data-venue="${map}" aria-pressed="${type===map}">${text(map)}</button>`).join('')}</div>
      <h3>${local('class')} · ${local('mm')}</h3>
      <div class="qs-classes"></div>
      <div class="qs-list"></div>
      <div class="qp-message">${ic('info')}<span>${local('hint')}</span></div>
    </div>
    <div class="qp-panel qs-center">
      <b>${ic('map')}${text(type)}</b>
      <div class="qs-plot"><canvas aria-hidden="true" width="900" height="780"></canvas><div></div></div>
      <small><i></i>${local('here')}<i></i>${local('line')}</small>
    </div>
    <div class="qp-panel qs-result">
      <div class="qs-cover"><small></small><b></b></div>
      <canvas width="840" height="400" aria-hidden="true"></canvas>
      <div class="qs-stats">${['distance','control','size'].map(key=>`<div><small>${local(key)}</small><b></b></div>`).join('')}</div>
      <p role="status"></p><button class="qp-red"></button>
    </div>`;
  const tabs=modal.querySelector('.qs-classes');
  const pins=modal.querySelector('.qs-plot div');
  const list=modal.querySelector('.qs-list');
  const result=modal.querySelector('.qs-result');
  const cover=result.querySelector('.qs-cover');
  const apply=result.querySelector('button');
  const verdict=result.querySelector('p');
  for(const button of modal.querySelectorAll('[data-venue]')) {
    button.onclick=()=>showSites(modal,button.dataset.venue,null,Number(modal.dataset.mm),text,drone,instant,choose);
  }
  function preview(site) {
    const fit=site.mm===drone.mm;
    modal.dataset.site=site.id;
    for(const button of modal.querySelectorAll('button[data-site]')) {
      button.setAttribute('aria-pressed',String(site.id===button.dataset.site));
    }
    const scene=type==='savok'?art[site.pad]||art.citygate:site.stadium?art.gate:art.aux;
    cover.style.backgroundImage='linear-gradient(transparent 25%,#0a1119ed),url("'+scene+'")';
    cover.querySelector('small').textContent=locationName(site,text);
    cover.querySelector('b').textContent=site.name;
    drawSite(result.querySelector('canvas'),site,true);
    const {meters,gates}=metrics(site);
    result.querySelectorAll('.qs-stats b').forEach((el,i)=>el.textContent=[meters,gates,size(site.mm)][i]);
    verdict.innerHTML=ic(fit?'checkCircle':'warning');
    verdict.append(document.createTextNode(fit?drone.name+' '+local('fit'):wrongClass(site)));
    verdict.classList.toggle('qf-error',!fit);
    apply.innerHTML=ic(fit||instant?'pin':'drone')+(fit||instant?local('confirm'):local('pick'));
    apply.onclick=()=>choose(type,site.id,fit);
  }
  function filter(mm) {
    modal.dataset.mm=String(mm);
    for(const b of tabs.children)b.setAttribute('aria-pressed',String(Number(b.dataset.mm)===mm));
    const visible=sites.filter(s=>s.mm===mm);
    const positions=plan(modal.querySelector('canvas'),type,visible);
    list.replaceChildren();pins.replaceChildren();
    for(const [i,site] of visible.entries()) {
      const pin=document.createElement('button');
      const [x,y]=positions[i];
      pin.style.left=x+'%';pin.style.top=y+'%';
      pin.textContent=String(i+1).padStart(2,'0');
      const row=document.createElement('button');
      const {meters,gates}=metrics(site);
      row.innerHTML='<i></i><span><b></b><small></small></span>'+ic('right');
      row.firstChild.textContent=pin.textContent;
      row.querySelector('b').textContent=site.name;
      row.querySelector('small').textContent=meters+'　/　'+gates;
      for(const button of [pin,row]) {
        button.dataset.site=site.id;
        button.setAttribute('aria-label',local('site')+site.name+' · '+size(mm));
        button.onclick=()=>instant?choose(type,site.id,drone.mm===mm):preview(site);
        const highlight=on=>{
          pin.classList.toggle('qs-highlight',on);row.classList.toggle('qs-highlight',on);
          if(instant&&on)preview(site);
        };
        button.onfocus=button.onpointerenter=()=>highlight(true);
        button.onblur=button.onpointerleave=()=>highlight(false);
      }
      pins.append(pin);list.append(row);
    }
    preview(visible.find(s=>s.id===selected)||visible[0]);
  }
  for(const n of classes) {
    const button=document.createElement('button');
    button.dataset.mm=String(n);
    button.textContent=String(n);
    button.title=compatible(n);
    button.onclick=()=>filter(n);
    tabs.append(button);
  }
  filter(sites.find(s=>s.id===selected)?.mm ?? (classes.includes(mm)?mm:200));
}
