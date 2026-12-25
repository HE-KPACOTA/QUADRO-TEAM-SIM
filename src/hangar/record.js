// The bridge sends cumulative wear. One launch, including resets, owns a single
// log entry. Never count wall clock time, an unarmed preview or a paused frame.
import { bindD35 } from './energy/d35.js';

const key='quadro.hangar.8.history';
const warnings=new Set(('D01 D02 D05 D09 D14 D17 D19 D21 D26 D27 D28 D31 D32 D33 D34 D35 D37 D43 D44 '+
 'F04 F06 F12 F20 F21 F22 F24 F29 F32 F34 F35 F36 F39 F40 V03 V04 V05 V06 V11 V12 V13 V14 V15 '+
 'V20 V21 V23 V24 V26 V27 V29 V34 V38 V39 V40 X02 X03 X06 X07 X09 X11').split(' '));
const labels={motor:'Мотор',prop:'Винт',esc:'Канал ESC',frame:'Рама',bat:'Аккумулятор',bec:'Питание и BEC',
  wire:'Проводка',cam:'Камера',lens:'Линза',vtx:'Видеопередатчик',rx:'Приёмник',rc:'Аппаратура',
  fc:'Контроллер',fw:'Прошивка',imu:'Датчики',gps:'Навигация',aux:'Очки и оснащение'};
const label=k=>k.replace(/^([a-z]+)(\d?)$/,(_,x,i)=>(labels[x]||x)+(i?' M'+i:''));
const fmt=(x,d)=>x.toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d});
const clamp=x=>Math.min(1,Math.max(0,x));

// Same retained blade mass as the 96-section propeller bench.
function lost(rotors,mass){
  let loss=0;
  for(const {geometry} of rotors){
    let out=0,total=0;
    for(const b of geometry)for(let i=0;i<96;i++){
      const t=.16+.84*(i+.5)/96,u=clamp((t-b.hinge)/(1.001-b.hinge));
      const c=(.59+.83*Math.sin(t*2.99))*(1-.34*t)*Math.min(1,Math.sqrt((1-t)*10)+.19);
      out+=c*(1-clamp(.96*b.extent-i)*(1-b.crack*.0007*u));
      total+=c;
    }
    loss+=.78*mass*out/total;
  }
  return loss;
}

function endCard(s,start,h){
  const card={...start.card},missing=[];
  h.rotors.forEach((r,i)=>{
    const p=s.p['prop'+(i+1)],n=r.geometry.filter(b=>!b.extent).length;
    if(n)missing.push('М'+(i+1)+' −'+n);
    card['M'+(i+1)]=p.sn+' · '+fmt(100*r.thrust,1)+'%';
    const codes=p.defects.map(x=>x.id).filter(x=>/^D(?:19|2[0-3])$/.test(x));
    if(codes.length)p.bladeState={sn:p.sn,blades:r.geometry,codes};
  });
  const a=start.setup;
  if(card['Винты'])card['Винты']=card['Винты'].replace(/лоп\. .*$/,'лоп. '+missing.join(' '));
  if(card['Масса']&&a.propMass){
    const delta=lost(h.rotors,a.propMass)-lost(a.rotors,a.propMass);
    card['Масса']=card['Масса'].replace(/[\d\s]+[,.]\d+(?= г$)/,x=>
      (x.startsWith(' ')?' ':'')+fmt(Number(x.replace(/\s/g,'').replace(',','.'))-delta,2));
  }
  const lens={V01:'Изображение прерывается при вибрации',V02:'Блик и двоение на линзе',V03:'Нерезкое изображение',V06:'Вибрация изображения'};
  for(const {id} of h.issues)if(lens[id]&&card['Объектив']&&!card['Объектив'].includes(lens[id]))card['Объектив']+=' · '+lens[id];
  card['Отклонения']=Object.keys(s.p).filter(k=>s.p[k].defects.length).map(label).join(', ')||'Нет';
  card['Допуск']=s.dispatch.dirty?'Допуск закрыт':h.issues.length?'Нужен осмотр':'Допуск открыт';
  return card;
}

export function flightRecorder(assembly,quad){
  const start=assembly?.dispatch;
  if(!start?.token||!start.slot||start.dirty||!start.setup||!quad)return {sample(){},flush(){}};
  let saved=null,flight=0,lastEvent=0,stale=false,notice=null,nextTry=0;
  function save(h){
    const db=JSON.parse(localStorage.getItem(key)),s=db?.[start.slot],d=s?.dispatch;
    if(!d||d.token!==start.token||d.slot!==start.slot||d.revision!==start.revision+(flight?1:0)||
       d.energy?.id!==start.energy?.id||(start.energy&&s.energyD35ByPack&&s.energyD35ByPack.active!==start.energy.id)||
       (flight?s.n!==flight||s.flights[0]?.n!==flight||!!d.dirty!==saved.dirty:!!d.dirty)){
      stale=true;
      throw Error('Сборка изменилась');
    }
    const dt=Math.round(h.seconds),delta=dt-(saved?.dt||0);
    if(!flight){
      s.n++;
      d.revision++;
      s.flights.unshift({n:s.n,name:d.name,before:start.card,input:'Betaflight SITL',count:0});
      s.flights.splice(80);
      s.log.unshift({n:s.n,t:'Полёт',txt:d.name,desc:'Betaflight SITL',hot:false,k:''});
    }
    const record=s.flights[0];
    record.dt=dt;
    s.total+=delta;
    s.hits+=h.hits-(saved?.hits||0);
    d.dirty=!!(d.dirty||h.grounded||h.powerOff||h.issues.some(x=>!warnings.has(x.id)));
    // Bind before merging a new flight incident, even for an old dispatch.
    if(start.energy)bindD35(s,start.energy.id);
    const a=d.setup;
    a.seed=(s.seed+Math.imul(s.n,2654435761))>>>0;
    a.age=Math.max(0,s.total-s.service);
    // A flat serial pack still forces clearance through the hangar. Replacing
    // it must not leave a fictitious permanent failure on the airframe.
    a.issues=start.energy?h.issues.filter(x=>x.k!=='bat'||x.id!=='D40'):h.issues;
    a.rotors=h.rotors.map(({thrust,torque,shake,geometry})=>({thrust,torque,shake,geometry}));
    for(const [k,w] of Object.entries(h.wear)){
      const p=s.p[k];
      if(!p||p.rev!==w.rev||![w.stress,w.hits,w.secs].every(Number.isFinite))throw Error('Узел изменён');
      p.secs+=delta;
      p.hits=Math.max(p.hits,w.hits);
      p.stress=Math.max(p.stress,w.stress);
      if(!flight)p.cycles++;
      a.wear[k]={secs:p.secs,hits:p.hits,stress:p.stress,rev:p.rev};
    }
    for(const {k,id} of a.issues){
      const p=s.p[k];
      if(!p.defects.some(x=>x.id===id)){
        p.defects.push({id,found:false});
        record.count++;
      }
    }
    let logged=lastEvent;
    for(const e of h.events||[]){
      if(e.n<=logged)continue;
      s.log.unshift({n:s.n,t:e.id?'Отказ':'Полёт',txt:e.text,desc:label(e.k)+' · '+fmt(e.at,1)+' с',hot:!!e.id,k:e.k});
      logged=e.n;
    }
    s.log.splice(240);
    d.card=record.after=endCard(s,start,h);
    localStorage.setItem(key,JSON.stringify(db));
    // Advance checkpoints only after a successful storage transaction.
    saved={dt,hits:h.hits,seconds:h.seconds,seq:h.seq,issues:h.issues.length,dirty:d.dirty};
    flight=s.n;
    lastEvent=logged;
  }
  function commit(force){
    const h=quad.hangar;
    if(stale||!Number.isFinite(h?.seconds)||!(h.seconds>0)||!Number.isInteger(h.seq))return;
    if(!force&&h.seq<nextTry)return;
    try {
      if(saved){
        if(h.seq<=saved.seq||h.seconds<saved.seconds||h.hits<saved.hits)return;
        if(h.hits===saved.hits&&h.issues.length===saved.issues&&(h.events?.at(-1)?.n||0)<=lastEvent){
          if(h.seconds===saved.seconds)return;
          if(!force&&quad.armed!==false&&h.seconds-saved.seconds<3)return;
        }
      }
      save(h);
      notice?.remove();
      notice=null;
    } catch {
      nextTry=h.seq+16;
      if(globalThis.document?.body&&!notice){
        notice=document.createElement('div');
        notice.setAttribute('role','alert');
        notice.style.cssText='position:fixed;bottom:2vh;left:2vw;z-index:2147483647;padding:12px;background:#901729;color:white;pointer-events:none';
        notice.textContent='Ангар PRO · Вылет не сохранён. '+(stale?'Откройте актуальную сборку.':'Проверьте хранилище и свободное место.');
        const close=document.createElement('button');
        close.type='button';
        close.style.cssText='pointer-events:auto;margin-left:12px';
        close.textContent='Закрыть';
        close.onclick=()=>notice?.remove();
        notice.appendChild(close);
        document.body.appendChild(notice);
      }
    }
  }
  return {sample:()=>commit(false),flush:()=>commit(true)};
}
