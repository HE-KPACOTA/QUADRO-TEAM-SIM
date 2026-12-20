// QUADRO.TEAM • assembly tools. Keep provisional edits outside the installed stock.
const fitApp=(()=>{
  let s, key='', initial, base, models=[], pairs=[], pending=[], undo=[], redo=[], activeDrag, restored=false, notice;
  let mode='move', axis='z', openCoords=false, busy=0;
  const copy=v=>structuredClone(v), eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const ax=['x','y','z'], keys=[...ax,'rx','ry','rz'];
  const finite=p=>p&&keys.every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<=(k.length===1?600:360));
  const okPt=p=>p&&ax.every(k=>Number.isFinite(p[k])&&Math.abs(p[k])<=1200);
  const xy=p=>ax.map(k=>+p[k].toFixed(3));
  const format=n=>Number(n.toFixed(3)).toLocaleString('ru-RU',{maximumFractionDigits:3});
  const sample=()=>hA?.model===fitSample.id, preset=()=>$t(hA)?.[hA.slot||0];
  const active=()=>!!(wQ==='fit'&&PB.frame&&oQ&&hA&&key&&s&&L1()?.id===hA.id);
  const enabled=()=>active()&&t4==='mount';
  const local=()=>s?.manual||models[s?.source]||null;
  const pair=()=>pairs.find(p=>p.id===s?.target);
  const height=()=>pair()?.type==='post'?Math.max(pair().a.length,pair().b.length)+4:8;
  function solution(){
    const m=local(),p=pair();
    if(!m||!p)return {ok:false,reason:!m?'Нужны две точки на детали.':'Выберите две опоры на раме.'};
    return fitGeo.solve(m.a,m.b,p,{normal:m.normal,flip:s.flip,offset:s.gap,tolerance:.15});
  }
  function baseAccessory(){
    const model=i3(L1(),hA.slot);
    return fitGeo.moveAccessory(preset()?model:L0(),hA,sample()?fitSample.accessory:model.accessory);
  }
  function placed(){
    const sol=solution();
    return !!sol.ok && keys.every(k=>Math.abs(k.length===1?hA[k]-sol[k]:((hA[k]-sol[k]+900)%360)-180)<.004);
  }
  function edit(){
    return {...W9(hA),accessory:W9(hA.accessory||{}),slot:hA.slot||0,attachment:hA.attachment||'',light:hA.light||'',moved:!!hA.moved};
  }
  function snapshot(){return {part:edit(),s:copy(s)}}
  const dirty=()=>!!(active()&&(!eq(base,snapshot())||pending.length));
  function restore(v){
    Object.assign(hA,copy(v.part));s=copy(v.s);notice=null;pending=[];mode='move';activeDrag=null;
    if(s.target&&!pair()){s.target='';s.phase='free'}
    if(s.phase==='seated'&&!placed())s.phase='free';
  }
  function discardDraft(){
    if(!key)return;
    if(PB.fitDrafts?.[key]){delete PB.fitDrafts[key];g1()}
    restored=false;
  }
  function saveDraft(){
    if(!active())return true;
    const db=PB.fitDrafts??={};
    const row={...snapshot(),model:Sw(hA),stamp:Date.now(),device:t4==='device',pending:copy(pending),installed:!!L1()?.frame};
    db[key]=row;
    for(const k of Object.keys(db).sort((a,b)=>db[b].stamp-db[a].stamp).slice(100))delete db[k];
    g1();if(!Ot)return false;
    base=snapshot();restored=true;return true;
  }
  function keep(){return !dirty()||saveDraft()}
  function choose(){
    key='';s=null;notice=null;restored=false;pending=[];undo=[];redo=[];activeDrag=null;
    mode='move';axis='z';openCoords=false;busy++;
    if(!hA||wQ!=='fit'||!PB.frame)return;
    key=JSON.stringify([PB.frame,Sw(hA),oQ]);
    const mesh=Ks(hA), frame=Jw().fr;
    models=sample()?[{...fitSample,label:'Втулки · 30,5 мм · Ø7,3'}]:fitGeo.detect(mesh);
    pairs=fitGeo.pairs(frame);
    const saved=PB.fitTemplates?.[Sw(hA)];
    if(saved&&okPt(saved.a)&&okPt(saved.b)&&okPt(saved.normal))models.unshift({...saved,label:'Моя разметка · '+format(saved.pitch)+' мм'});
    const found=models[0], candidate=found&&pairs.find(p=>fitGeo.solve(found.a,found.b,p,{normal:found.normal}).ok);
    s={source:0,target:candidate?.id||'',phase:'free',flip:false,gap:hA.model==='FcamMOD50'&&preset()?1:0,manual:null};
    if(!L1().frame&&!preset()){
      const [x,,z]=qA[hA.model].dims;
      Object.assign(hA,L0(),{x:-Math.min(400,41+x/2),y:-30,z:Math.min(500,Math.max(18,5+z/2))});
      if(sample())hA.accessory=copy(fitSample.accessory);
    }
    if(L1().frame||preset())s.phase=placed()?'seated':'existing';
    initial=snapshot();base=snapshot();
    const draft=PB.fitDrafts?.[key];
    if(draft&&draft.model===Sw(hA)&&draft.installed===!!L1().frame&&finite(draft.part)&&finite(draft.part.accessory)&&draft.s&&(!draft.s.manual||[draft.s.manual.a,draft.s.manual.b,draft.s.manual.normal].every(okPt))){
      restore(draft);base=snapshot();restored=true;
      if(draft.device&&L1()?.frame)t4='device';
      if(draft.pending?.length===1&&okPt(draft.pending[0])&&okPt(draft.pending[0].n)){pending=copy(draft.pending);mode='pick'}
    }
  }
  function select(id){if(id!==oQ&&keep())D8(id)}
  function remember(v=snapshot()){
    if(!eq(undo.at(-1),v))undo.push(v);
    if(undo.length>48)undo.shift();
    redo=[];notice=null;
  }
  function history(from,to){
    if(!from.length)return;
    to.push(snapshot());restore(from.pop());LQ(true);
  }
  function pose(p){
    if(!finite(p))return false;
    hA.accessory=fitGeo.moveAccessory(hA,p,hA.accessory);
    Object.assign(hA,W9(p),{moved:true});
    iQ?.update?.(oQ,hA);
    for(const k of keys){
      const el=LA('[data-k="pos.'+k+'"]');
      if(el&&el!==S8.activeElement)el.value=+hA[k].toFixed(3);
    }
    return true;
  }
  function begin(){if(enabled()){busy++;activeDrag=snapshot();notice=null}}
  function move(p){
    if(enabled()&&pose(p)){
      s.phase='free';const el=LA('.fitReadout');if(el)el.textContent=readout();
    }
  }
  function end(){
    if(!enabled()||!activeDrag)return;
    const prev=activeDrag;activeDrag=null;
    if(eq(W9(prev.part),W9(hA))){restore(prev);paint();return}
    remember(prev);if(placed())s.phase='seated';
    if(['open','lowered'].includes(prev.s.phase))LQ(true);else paint();
  }
  function frame(fr){
    if(!enabled()||!fr||!['open','lowered'].includes(s.phase)||!pair())return fr;
    // The tools remove only the upper deck and its bolts from the working view.
    // The collision pass and the permanent assembly always use the complete frame.
    const z=pair().a.top;
    return {...fr,items:fr.items.filter(o=>Math.abs(o.z-z)>.05||o.tilt),
       hardware:fr.hardware.map(p=>Math.abs(p.z+p.len-z)<.05?{...p,topOff:true}:p)};
  }
  function state(){
    if(!enabled())return {mode:'orbit',axis,targets:[],localPoints:[]};
    const marks=new Map(), first=pairs.find(p=>p.type==='post'), deck=pairs.find(p=>p.type==='hole');
    for(const pp of [pair(),first,deck].filter(Boolean)){
      for(const [i,t] of [pp.a,pp.b].entries())if(!marks.has(t.id))
        marks.set(t.id,{...t,z:t.type==='post'?t.top+2.5:t.z+.5,label:t.type==='post'?t.id:(t.plateLabel||'').replace('Палуба ','')+' '+('AB'[i]),active:pp===pair()});
    }
    if(mode==='target'&&pending[0]){
      const a=pending[0];
      marks.clear();
      for(const p of pairs.filter(p=>[p.a.id,p.b.id].includes(a.id)).sort((u,v)=>Math.abs(u.pitch-(local()?.pitch||0))-Math.abs(v.pitch-(local()?.pitch||0))).slice(0,5)){
        for(const t of [p.a,p.b])marks.set(t.id,{...t,z:(t.top??t.z)+1,label:t.type==='post'?t.id:'№'+t.id.split('_H').at(-1),active:t.id===a.id});
      }
    }
    const preview=s.target&&['free','above','open'].includes(s.phase)&&!restriction()?solution().pose:null;
    return {mode,axis,preview,targets:[...marks.values()],localPoints:mode==='pick'?pending:local()?[local().a,local().b]:[]};
  }
  function resetPair(id){
    if(!enabled())return;
    remember();pending=[];mode='move';s.target=id;s.flip=false;s.phase='free';
    s.gap=pair()?.type==='hole'&&hA.model==='FcamMOD50'&&preset()?1:0;
    LQ(true);
  }
  function target(id){
    if(!enabled())return;
    const t=state().targets.find(t=>t.id===id);if(!t)return;
    if(mode!=='target'||!pending[0]){mode='target';pending=[t];paint();return}
    if(pending[0].id===id){pending=[];mode='move';paint();return}
    const p=pairs.find(p=>[p.a.id,p.b.id].includes(id)&&[p.a.id,p.b.id].includes(pending[0].id));
    if(p)resetPair(p.id);else T1('Выберите опоры одного типа.');
  }
  function pick(p,n){
    if(!enabled()||!okPt(p)||!okPt(n))return;
    // A ray can hit a sleeve wall but not its empty centre. Prefer the
    // nearest actual cylinder axis on that seating plane.
    const near=models.flatMap(m=>[m.a,m.b].map(pt=>({pt,m,d:Math.hypot(p.x-pt.x,p.y-pt.y,p.z-pt.z)})))
      .filter(v=>v.pt.diameter&&v.d<v.pt.diameter/2+.9).sort((a,b)=>a.d-b.d)[0];
    if(near){
      p={...near.pt};n=Object.fromEntries(ax.map(k=>[k,-near.m.normal[k]]));
    }
    if(!pending.length){pending=[{...p,n}];paint();return}
    const a=pending[0];
    const v=a.n||n, normal={x:-v.x,y:-v.y,z:-v.z};
    mode='move';pending=[];openMarks(a,p,normal);
  }
  const button=(act,txt,on=false,off=false)=>`<button type="button" class="${on?'is':''}" data-fit="${eQ(act)}" ${off?'disabled':''}>${eQ(txt)}</button>`;
  function openMarks(a=local()?.a||{x:-10,y:0,z:-qA[hA.model].dims[2]/2},b=local()?.b||{...a,x:10},normal=local()?.normal||{x:0,y:0,z:1}){
    const row=(name,p)=>`<div><b>${name}</b><div class="triple">${ax.map(k=>`<label class="field"><span>${k.toUpperCase()}</span><input data-mark="${name+k}" type="number" step="any" value="${+p[k].toFixed(5)}"></label>`).join('')}</div></div>`;
    N1('Опорные точки STL',`<p>Укажите центры двух отверстий на посадочной стороне, в миллиметрах от центра сетки. Для точек на краях уточните координаты. Вектор N направлен от опоры внутрь детали.</p>
      ${row('A',a)}${row('B',b)}${row('N',normal)}
      <label class="field"><span>Внутренний Ø втулок, мм · для стоек</span><input type="number" step="any" data-mark="dia" value="${a.diameter?+a.diameter.toFixed(4):''}"></label>
      <label class="check"><input type="checkbox" data-mark="remember" checked> Запомнить для этого STL</label>
      <p class="amber" role="alert"></p>${button('points','Применить точки',true)} ${VB('close','Отмена')}`);
  }
  function applyMarks(){
    const get=k=>tQ.querySelector('[data-mark="'+k+'"]');
    const read=n=>Object.fromEntries(ax.map(k=>[k,get(n+k).valueAsNumber]));
    const a=read('A'),b=read('B'),normal=read('N'),dia=get('dia').valueAsNumber;
    const err=text=>{tQ.querySelector('[role=alert]').textContent=text};
    if(![a,b,normal].every(okPt)||Math.hypot(...xy(normal))<.01)return err('Заполните координаты и направление опоры.');
    const pitch=Math.hypot(...ax.map(k=>a[k]-b[k]));
    if(pitch<.1||pitch>1200)return err('Нужны два разных центра.');
    const dims=qA[hA.model].dims;
    if([a,b].some(p=>ax.some((k,i)=>Math.abs(p[k])>dims[i]/2+.2)))return err('Точка за пределами модели. Проверьте координаты в осях STL.');
    if(get('dia').value){
      if(!(dia>0&&dia<pitch))return err('Диаметр должен быть положительным и меньше шага.');
      a.diameter=dia;b.diameter=dia;
    }
    const m={a,b,normal,pitch,label:'Ручная разметка · '+format(pitch)+' мм'};
    if(get('remember').checked){(PB.fitTemplates??={})[Sw(hA)]=copy(m);g1()}
    remember();s.manual=m;s.phase='free';s.flip=false;
    const compatible=pairs.find(p=>fitGeo.solve(a,b,p,{normal}).ok);
    if(compatible)s.target=compatible.id;
    tQ.close();LQ(true);
  }
  function restriction(){
    const p=pair(),sol=solution();
    if(sample()&&p?.type!=='post'&&(!p||sol.ok))return 'Для этого держателя нужны две стойки с шагом 30,5 мм.';
    if(!sol.ok)return sol.reason;
    if(p.type==='post'&&!local()?.a.diameter)return 'Укажите внутренний диаметр втулок в разметке STL.';
    return '';
  }
  function advance(){
    const err=restriction();if(err){notice={block:[err],warn:[]};paint();return}
    if(n3){n3=0;iQ?.setExplode?.(0)}
    const p=pair(),sol=solution(), isPost=p.type==='post';
    remember();mode='move';pending=[];
    const lowering=isPost&&s.phase==='open';
    if(isPost&&s.phase==='above')s.phase='open';
    else if(isPost&&s.phase==='open'){
      s.phase='lowered';pose(sol.pose);
    }else if(isPost&&s.phase==='lowered'){
      s.phase='seated';
    }else if(isPost){
      const high={...sol.pose,z:sol.z+height()};
      if(!pose(high)){T1('Недостаточно места над рамой.');return}
      s.phase='above';
    }else{pose(sol.pose);s.phase='seated'}
    LQ(true);
    // Keep hA at the exact solved pose during the short visual slide.
    if(((iQ?.pose?.()?.zoom||1)>1.65||lowering)&&iQ?.focus)iQ.focus(oQ);
    if(lowering&&iQ?.focus&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const epoch=++busy,view=iQ,part=hA,now=performance.now(),dz=height();
      function tick(t){
        if(!enabled()||epoch!==busy||view!==iQ||part!==hA||f1.hidden)return;
        const u=Math.min(1,Math.max(0,(t-now)/330));
        view.update(oQ,{...part,z:part.z+dz*(1-u*u*(3-2*u))});
        if(u<1)requestAnimationFrame(tick);
      }
      tick(now);
    }
  }
  function inspect(){
    const block=[],warn=[];
    if(n3)block.push('Верните «Разнести» в ноль.');
    if(!finite(W9(hA))||!finite(W9(hA.accessory)))block.push('Недопустимые координаты.');
    const intact=s.phase==='existing'&&(L1().frame||preset());
    if(!intact){
      if(s.phase==='open'||s.phase==='above'||s.phase==='lowered')block.push('Завершите сборку стоек и верните пластину.');
      if((s.phase==='seated'||sample()||s.target)&&restriction())block.push(restriction());
      else if((sample()||s.target)&&!placed())block.push('Сначала совместите деталь с опорами. Для свободного монтажа выберите ручную установку.');
      if(sample()&&s.phase!=='seated')block.push('Закончите установку держателя на стойки.');
    }
    if(!block.length){
      const r=fitClearance.check(Jw().fr,hA,Ks(hA),kQ().filter(p=>p.id!==oQ).map(part=>({part,positions:Ks(part)})),s.phase==='seated'?s.gap:0);
      block.push(...r.block);
      for(const w of r.warn){
        if(!intact&&w.startsWith('Не видна опора')&&(!s.target||!placed()))block.push(w);else warn.push(w);
      }
      if(!s.target&&!intact)warn.push('Ручное крепление. Убедитесь, что выбранная опора удерживает деталь.');
    }
    notice={block,warn};paint();return !block.length;
  }
  function mounted(){
    // Clear stale trials for this physical copy on other stands as well.
    for(const k of Object.keys(PB.fitDrafts||{})){
      try{if(JSON.parse(k)[2]===oQ)delete PB.fitDrafts[k]}catch{}
    }
    s.phase=placed()?'seated':'existing';base=snapshot();initial=snapshot();
    restored=false;undo=[];redo=[];notice=null;pending=[];mode='move';
  }
  function before(action){
    if(!active())return false;
    const [cmd,arg]=action.split(':');
    if(cmd==='load'&&!keep())return true;
    if(cmd==='item'&&arg===oQ)return true;
    if(['item','tab','prepare','demo','publish','confirmApply','add','leave','useFrame'].includes(cmd))return !keep();
    if(cmd==='clear'||cmd==='detach'){discardDraft();return false}
    if(cmd==='align'){
      if(t4==='device'){hA.accessory=baseAccessory();LQ(true)}
      else {remember();restore(initial);LQ(true)}
      return true;
    }
    if(cmd==='mount'){
      if(t4==='device'&&!eq(W9(hA),W9(L1()))){
        t4='mount';LQ(true);T1('Сначала подтвердите положение обвеса.');return true;
      }
      if(!inspect()){if(t4==='device'){t4='mount';LQ(true)}T1(notice.block[0]);return true}
      return false;
    }
    return false;
  }
  const readout=()=>`X ${format(hA.x)}  Y ${format(hA.y)}  Z ${format(hA.z)} мм  ·  ${axis.toUpperCase()} ${format(hA['r'+axis])}°`;
  function details(){
    if(n3)return 'Разнесённый вид. Для монтажа верните ползунок в ноль.';
    if(mode==='pick')return pending.length?'Укажите вторую точку на той же плоскости.':'Выберите на детали точку A у первого отверстия.';
    if(mode==='target')return 'Выберите вторую метку на раме или повторите первую для отмены.';
    if(s.phase==='above')return 'Втулки над стойками. Временно снимите верхнюю пластину и винты.';
    if(s.phase==='open')return 'Пластина снята только для примерки. Опустите деталь по осям стоек.';
    if(s.phase==='lowered')return 'Втулки на стойках. Верните верхнюю пластину для проверки.';
    if(s.phase==='seated')return (s.gap?'Подъём '+format(s.gap)+' мм под проставку. ':'Оси совмещены. ')+(L1().frame?'Деталь установлена. Проверьте оборудование.':'Проверьте посадку сбоку и закрепите деталь.');
    if(s.phase==='existing'&&L1().frame)return 'Деталь на раме. Для изменения выберите опоры или перетащите её вручную.';
    if(s.phase==='existing'&&!hA.moved)return hA.note||'Сохранённое положение. Измените его или откройте оборудование.';
    if(s.target)return restriction()||'Зелёный силуэт показывает место посадки. Нажмите «Совместить».';
    return local()?'Выберите опоры рамы или переместите деталь за оси.':'Перетащите деталь к опоре. Для привязки задайте две точки STL.';
  }
  const pairName=p=>p.label+' · '+format(p.pitch)+' мм';
  const options=(rows,val)=>rows.map(([k,label])=>`<option value="${eQ(k)}" ${String(val)===String(k)?'selected':''}>${eQ(label)}</option>`).join('');
  function panel(){
    const post=pairs.find(p=>p.type==='post'), deck=pairs.find(p=>p.type==='hole'), p=pair();
    const mounts=[...models.map((m,i)=>[i,m.label]),...(s.manual?[[-1,s.manual.label]]:[])];
    const reason=p&&local()?restriction():'';
    const step={above:'Снять верхнюю пластину',open:'Опустить на стойки',lowered:'Вернуть пластину'}[s.phase];
    const warn=notice&&[...notice.block,...notice.warn].join(' ');
    return `<div class="fitRow"><h4>Место установки</h4>${button('marks','Точки STL')}</div>
    ${mounts.length>1?`<select aria-label="Пара на детали" data-fsel="source">${options(mounts,s.manual?-1:s.source)}</select>`:`<span class="fitSmall">${eQ(local()?.label||'Свободная деталь · без разметки')}</span>`}
    <div class="fitPairs">${[post,deck].filter(Boolean).map(q=>button('pair:'+q.id,(q===post?q.label:q.a.plateLabel)+' · '+format(q.pitch)+' мм',q===p)).join('')}</div>
    <select aria-label="Все опоры рамы" data-fsel="target">${options([['','Ручная установка'],...pairs.map(q=>[q.id,pairName(q)])],s.target)}</select>
    <div role="status" class="fitHelp ${notice?.block.length||(!notice&&reason&&s.phase==='free')?'err':notice?.warn.length?'caution':''}">${eQ(notice?(warn||'Пересечений не найдено. Проверьте мелкие зазоры визуально.'):details())}</div>
    ${step||p&&local()&&s.phase!=='seated'&&s.phase!=='existing'?button('snap',step|| (p.type==='post'?'Совместить со стойками':'Совместить с палубой'),true,!!reason||!!n3):''}
    <div class="fitRow"><b>Поворот детали</b>${button('flip','Развернуть 180°')}</div>
    <div class="fitRow axes">${ax.map(k=>button('axis:'+k,k.toUpperCase(),k===axis)).join('')}${button('minus','−90°')}${button('plus','+90°')}</div>
    <div class="fitRow">${button('check','Проверить зазоры')}${button(mode==='pick'?'move':'pick',mode==='pick'?'Прервать':'Выбрать A, B',false,!iQ?.focus)}</div>
    ${restored?'<div class="fitRow">Черновик '+button('forget','Отбросить')+'</div>':''}`;
  }
  function paint(){
    if(!enabled()||!LA('.fitTools'))return;
    LA('.fitTools').innerHTML=panel();
    LA('.fitBar').innerHTML=[['move','Переместить'],['spin','Повернуть'],['orbit','Обзор']].map(([a,b])=>button(a,b,mode===a,!iQ?.focus)).join('')+button('side','Сбоку',false,!iQ?.focus)+button('undo','↶',false,!undo.length)+button('redo','↷',false,!redo.length);
    LA('[data-fit="undo"]').title='Отменить • ⌘Z';LA('[data-fit="redo"]').title='Повторить • ⇧⌘Z';
    LA('.fitReadout').textContent=readout();
    LA('.fitHint').textContent=!iQ?.focus?'Без 3D · доступны точные координаты и посадка':mode==='spin'?'Тяните за кольцо · X, Y, Z меняют ось':mode==='orbit'?'Вращайте вид · колесо меняет масштаб':mode==='move'?'Тяните за деталь · Shift для высоты · фон для обзора':details();
    const mount=LA('[data-a="mount"]');
    const bad=notice?.block?.length||n3||['above','open','lowered'].includes(s.phase)
      ||(s.phase==='free'&&(sample()||s.target&&!placed()));
    mount.disabled=!!bad;
    LA('[data-a="edit:device"]').disabled=!L1()?.frame||!!bad||!eq(W9(hA),W9(L1()));
    const next=LA('[data-fit="snap"]');
    if(next)next.title=restriction()||'Проверить шаг и совместить оси';
    if(notice&&LA('.fitBody'))LA('.fitBody').scrollTop=0;
    const gap=LA('[data-fsel=gap]');if(gap&&S8.activeElement!==gap)gap.value=s.gap;
    fitDrag.refresh();
  }
  function after(){
    if(!enabled()||!LA('.props .triple')||LA('.fitTools'))return;
    const el=LA('.props'),low=el.querySelector('.low');
    el.classList.add('fitProps');
    const details=document.createElement('details'), coords=el.querySelector('.triple'), row=coords.previousElementSibling;
    details.open=openCoords;details.addEventListener('toggle',()=>{if(details.isConnected)openCoords=details.open});
    details.innerHTML='<summary>Координаты и углы вручную</summary>';
    details.append(row,coords);
    details.insertAdjacentHTML('beforeend',`<label class="fitRow">Подъём опор, мм<input type="number" step=".1" value="${s.gap}" data-fsel="gap" min="0" max="60"></label>`);
    el.querySelectorAll(':scope > .note,.low p').forEach(n=>n.remove());
    const body=document.createElement('section');body.className='fitBody';
    body.innerHTML='<div class="fitTools"></div>';body.append(details);low.before(body);
    LA('.display .feed').insertAdjacentHTML('beforeend','<div class="fitBar"></div>');
    LA('.display .feed').insertAdjacentHTML('afterend','<div class="fitFooter"><div class="fitHint"></div><div class="fitReadout"></div></div>');
    paint();
  }
  function command(cmd){
    if(!enabled())return;
    const [a,v]=cmd.split(':');
    if(a==='points'){applyMarks();return}
    if(a==='side'){fitDrag.side();return}
    if(a==='marks')return openMarks();
    if(a==='check')return inspect();
    if(a==='pair')return resetPair(v);
    if(a==='undo')return history(undo,redo);
    if(a==='redo')return history(redo,undo);
    if(a==='forget'){restore(initial);base=snapshot();discardDraft();undo=[];redo=[];LQ(true);return}
    if(a==='snap')return advance();
    if(['move','spin','orbit','pick','axis'].includes(a)){
      notice=null;pending=[];
      if(a==='axis'){axis=v;mode='spin'}else mode=a;
      paint();return;
    }
    if(['minus','plus','flip'].includes(a)){
      if(a==='flip'&&s.target&&!restriction()&&s.phase==='free'){
        const p=W9(hA);p.rz=(p.rz+180)%360;
        begin();move(p);s.flip=!s.flip;end();return;
      }
      if(a==='flip'&&s.target&&!restriction()&&s.phase!=='free'){
        remember();s.flip=!s.flip;const sol=solution();
        if(sol.ok)pose({...sol.pose,z:sol.z+(['above','open'].includes(s.phase)?height():0)});
        if(s.phase==='existing')s.phase='seated';
        LQ(true);return;
      }
      const k='r'+(a==='flip'?'z':axis),p=W9(hA);
      p[k]=(p[k]+(a==='flip'?180:a==='plus'?90:-90))%360;
      begin();move(p);end();return;
    }
  }
  S8.addEventListener('click',ev=>{
    const b=ev.target.closest('button[data-fit]');
    if(!b||b.disabled)return;
    ev.stopImmediatePropagation();ev.preventDefault();command(b.dataset.fit);
  },true);
  S8.addEventListener('keydown',ev=>{
    if(!enabled()||tQ.open||ev.target.closest('input,textarea,select,[contenteditable]')||ev.altKey)return;
    const cmd=(ev.metaKey||ev.ctrlKey)?(ev.code==='KeyZ'?(ev.shiftKey?'redo':'undo'):''):
      ({KeyG:'move',KeyR:'spin',KeyX:'axis:x',KeyY:'axis:y',KeyZ:'axis:z',KeyO:'orbit'})[ev.code];
    if(cmd){ev.preventDefault();ev.stopImmediatePropagation();if(!ev.repeat)command(cmd)}
  },true);
  f1.addEventListener('drop',ev=>{
    if(active()&&!keep()){ev.stopImmediatePropagation();ev.preventDefault()}
  },true);
  S8.addEventListener('input',ev=>{
    if(!enabled()||tQ.open)return;
    const el=ev.target,k=el.dataset.k;
    if(k==='explode'){notice=null;queueMicrotask(paint);return}
    if(!k?.startsWith('pos.'))return;
    ev.stopImmediatePropagation();if(!activeDrag)begin();
    if(el.value!==''&&Number.isFinite(el.valueAsNumber))move({...W9(hA),[k.slice(4)]:el.valueAsNumber});
  },true);
  S8.addEventListener('change',ev=>{
    if(!active()||tQ.open)return;
    const el=ev.target,k=el.dataset.k,sel=el.dataset.fsel;
    if(k==='frame'&&!keep()){ev.stopImmediatePropagation();el.value=PB.frame;return}
    if(!enabled())return;
    if(k==='slot'){remember();s.phase='existing';s.target='';return}
    if(k?.startsWith('pos.')){
      ev.stopImmediatePropagation();el.value=+hA[k.slice(4)].toFixed(3);end();return;
    }
    if(!sel)return;
    ev.stopImmediatePropagation();
    if(sel==='target')return resetPair(el.value);
    remember();
    if(sel==='source'){s.manual=null;s.source=+el.value;s.flip=false}
    if(sel==='gap')s.gap=Math.min(60,Math.max(0,+el.value||0));
    s.phase='free';LQ(true);
  },true);
  const css=document.createElement('style');
  css.textContent=`
  .fitProps{gap:9px;padding:14px;min-width:0}
  .fitProps h3{line-height:1.13}
  .fitProps h4{margin:0}
  .fitProps button[data-fit],.fitBar button{font-size:12px;line-height:1.25;min-height:29px;padding:5px 8px;white-space:normal}
  .fitBody{min-width:0;min-height:120px;overflow:auto;scrollbar-width:thin;padding:0 2px 3px 0}
  .fitTools,.fitPairs{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}
  .fitPairs{gap:4px}
  .fitPairs button{justify-content:flex-start;text-align:left}
  button[data-fit].is{background:#3a4659;border-color:#8399b2;color:white}
  .fitPairs button.is{box-shadow:inset 3px 0 #57d2af;background:#1f3638;border-color:#46766f}
  .fitRow,.fitBar{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:12px}
  .fitRow input{width:72px}
  .fitRow.axes>*{flex:1}
  .fitTools select{width:100%;min-width:0;font-size:12px;height:32px;padding:4px 6px}
  .fitHelp{background:#222f42;color:#deebff;border:1px solid #3e5674;font-size:12px;line-height:1.42;padding:8px 10px;border-radius:6px;overflow-wrap:anywhere}
  .fitHelp.err{background:#461f29;color:#ffdfdf;border-color:#a34a55}
  .fitHelp.caution{background:#342d25;color:#ffdeaa;border-color:#896e42}
  .fitTools [data-fit=snap]:not(:disabled){background:#ba2c3e;border:1px solid #df4a5a;min-height:34px}
  .fitSmall,.fitBody summary,.fitReadout{color:#c3cedc;font-size:12px}
  .fitBody summary{padding:10px 0 4px;cursor:pointer}
  .fitBody details .triple{margin:8px 0}
  .fitBar{position:absolute;bottom:57px;z-index:5;left:50%;transform:translateX(-50%);border:1px solid #626c7c;background:#131922ef;padding:4px;border-radius:8px;max-width:98%;flex-wrap:wrap;justify-content:center}
  .fitBar button{background:transparent;border-color:transparent;white-space:nowrap;min-width:0}
  .fitBar button[data-fit=undo],.fitBar button[data-fit=redo]{font-size:16px}
  .fitBar{width:max-content}
  .fitFooter{padding:7px 12px;border-top:1px solid #394150;color:#fff;font-size:12px;line-height:1.45}
  .fitReadout{font-family:var(--mono)}
  .display:has(.fitBar){display:flex;flex-direction:column}
  .display:has(.fitBar) .feed{flex:1}
  .display:has(.fitBar) .monitor{flex-wrap:wrap;gap:3px}
  .display:has(.fitBar) .monitor .line{flex-wrap:wrap}
  @media(min-width:1041px){.fitProps{height:clamp(605px,calc(100dvh - var(--fit-host-h) - 173px),1150px)}}
  @media(max-width:1180px){.fitBar button{padding-inline:5px}.display:has(.fitBar) .range input{max-width:54px}}
  `;
  S8.append(css);
  return {choose,select,after,frame,state,target,pick,begin,move,end,before,baseAccessory,mounted,dirty,saveDraft,discardDraft};
})();
