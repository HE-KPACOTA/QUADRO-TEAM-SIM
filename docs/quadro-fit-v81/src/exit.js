// PrintLab lives in the same window as the Electron hangar and in an
// iframe on the web. Keep all exit paths in this single instance.
const fitExit=(()=>{
  let origin='overview', destination=null, measuredHost=null;
  const overlay=document.createElement('style');
  overlay.textContent=`
    :host{--fit-host-h:0px;--fit-head-h:56px;--fit-nav-h:52px;top:var(--fit-host-h);
      scroll-padding-block-start:var(--fit-head-h);overscroll-behavior:contain}
    .page{min-height:calc(100dvh - var(--fit-host-h))}
    .page > header.row{position:sticky;top:0;z-index:101;background:#15181e}
    .page > header.row .line{flex-wrap:wrap}
    .page > header.row .fitClose{white-space:nowrap;line-height:1.18;border-color:#626c7c}
    .page > header.row .fitClose:focus-visible,.page > header.row .fitClose:hover{border-color:white}
    .fitExitActions{display:grid;gap:8px;margin-top:12px}
    .fitExitActions [role=alert]{color:#ffb997}
    .page.big .machining{height:calc(100dvh - var(--fit-host-h) - var(--fit-head-h) - var(--fit-nav-h) - 36px)}
    @media(max-width:1080px),(max-height:620px){
      .page > header.row .returnBoard span,.page > header.row .division{display:none}
      .page > header.row .line{gap:5px}
      .page > header.row button{padding-inline:8px}
    }
    @media(max-width:840px),(max-height:490px){
      .page > header.row>.line:first-child{display:none}
      .page > header.row>.line:last-child{width:100%;justify-content:flex-end}
      .page > header.row .fitClose{order:-2;margin-right:auto}
      .page > header.row .returnBoard{order:-1}
    }
    @media(max-height:430px){
      .page > header.row{padding-block:4px;min-height:0}
      .page > header.row>.line:last-child{flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start}
      .page > header.row>.line:last-child button{flex:none}
    }`;
  S8.append(overlay);
  const height=(el,name)=>f1.style.setProperty(name,Math.ceil(el?.getBoundingClientRect().height||0)+'px');
  // In the native client the fixed hangar shell sits above the studios
  // (z-index 2147483600). The print lab is offset through --fit-host-h;
  // shift the frame studio below the shell the same way so its header
  // row (project tabs, Импорт DXF, ← Мой борт) stays visible and clickable.
  const cutTop=el=>{
    const cs=document.getElementById('cutstudio');
    if(cs)cs.style.top=el?Math.ceil(el.getBoundingClientRect().height)+'px':'';
  };
  function layout(){
    cutTop(measuredHost);
    height(measuredHost,'--fit-host-h');
    if(f1.hidden)return;
    height(LA('.page > header'),'--fit-head-h');
    height(LA('.page > nav'),'--fit-nav-h');
  }
  const metrics=new ResizeObserver(layout);
  function observe(){
    metrics.disconnect();
    for(const node of [measuredHost,LA('.page > header'),LA('.page > nav')])if(node)metrics.observe(node);
    layout();
  }
  new MutationObserver(observe).observe(Rs,{childList:true});
  // The native shell is created by the host module after this script,
  // so wait for it before measuring.
  measuredHost=document.querySelector('#quadro-h8.h8-native');
  if(measuredHost){metrics.observe(measuredHost);layout();}
  else new MutationObserver((_,obs)=>{
    measuredHost=document.querySelector('#quadro-h8.h8-native');
    if(!measuredHost)return;
    obs.disconnect();
    metrics.observe(measuredHost);
    layout();
  }).observe(document.body,{childList:true});
  function enter(){
    if(f1.hidden)origin=window.hangarSession?.printOrigin?.()||'overview';
    measuredHost=document.querySelector('#quadro-h8.h8-native');
    observe();
  }
  function checkpoint(){
    if(!qs)return;
    // A best-effort final synchronous write. Draft and inventory have
    // separate stores; failure to save one must not cancel the other.
    try {if(!f1.hidden&&fitApp.dirty())fitApp.saveDraft()}
    catch(error){console.warn('Примерка: не удалось записать черновик',error)}
    g1();
    // A final animation frame can change progress between host return and pagehide.
    if(handed)window.quadroPrintHandoff();
  }
  document.addEventListener('visibilitychange',()=>{
    if(qs&&document.hidden&&Object.keys(PB.orders).length)g1();
  });
  const button=(key,label,primary=false)=>VB(key,label,primary?'prime full':'full');
  function complete(){
    const to=destination;
    destination=null;
    g1();
    c3();
    if(typeof to==='function'){to();return}
    if(to==='frame'){window.frameStudio(PB.frame);return}
    if(Q1()?.open)Q1().open(to==='board'?'overview':origin);
    else window.backToHome?.();
  }
  function request(to){
    fitDrag.cancel?.();
    if(tQ.open)tQ.close();
    destination=to;
    const dirty=fitApp.dirty(), stored=T9()&&K9();
    if(!dirty&&!stored){complete();return}
    const label=typeof to==='function'?'К выбору дрона':to==='frame'?'В цех рам':to==='board'?'К моему борту':'Закрыть лабораторию';
    let body=dirty?'<p>Сохранить положение детали? Черновик можно продолжить позже. Установка на борт выполняется отдельно.</p>':'';
    if(stored)body+='<p>На столе есть изменения для «'+eQ(d8())+'». На борту останется прежний обвес, пока вы не примените изменения.</p>';
    if(Object.keys(PB.orders).length)body+='<p>Очередь печати сохранится.</p>';
    const controls=dirty?
      button('fitSaveExit','Сохранить черновик и выйти',true)+button('fitDropExit','Выйти без сохранения правки'):
      button('fitLeave','Оставить на столе и выйти',true)+button('fitCompare','Сверить и применить к борту');
    N1(label,body+'<div class="fitExitActions"><div role="alert"></div>'+controls+button('fitStay','Продолжить работу')+'</div>');
  }
  S8.addEventListener('click',event=>{
    const action=event.target.closest?.('[data-a]')?.dataset.a;
    if(!['fitExit','hangar','frame','fitSaveExit','fitDropExit','fitStay','fitCompare','fitLeave'].includes(action))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(action==='fitExit')return request('previous');
    if(action==='hangar')return request('board');
    if(action==='frame')return request('frame');
    if(action==='fitStay'){destination=null;tQ.close();return}
    if(action==='fitCompare'){destination=null;au();return}
    if(!destination)return;
    if(action==='fitSaveExit'){
      let saved=false;
      try{saved=fitApp.saveDraft()}catch(error){console.warn('Примерка: сохранение',error)}
      if(!saved){
        const error=tQ.querySelector('.fitExitActions [role=alert]');
        if(error)error.textContent='Не удалось сохранить черновик. Освободите место и повторите или продолжите работу.';
        return;
      }
    }
    if(action==='fitDropExit')fitApp.discardDraft();
    complete();
  },true);
  function escape(){
    if(f1.hidden)return false;
    if(tQ.open){destination=null;tQ.close();return true}
    if(fitDrag.cancel?.())return true;
    if(E4){E4=false;LQ(true);return true}
    request('previous');
    return true;
  }
  window.addEventListener('keydown',event=>{
    if(f1.hidden||event.key!=='Escape'||event.isComposing)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(!event.repeat)escape();
  },true);
  window.quadroPrintEscape=escape;
  window.quadroPrintExit=done=>{
    if(f1.hidden)return false;
    request(done);
    return true;
  };

  // Hand off only running jobs. A manual pause or an unrelated project
  // cannot be resumed by a stale session token. No offline wall-clock math.
  const key='quadro.h8.print.transfer.81';
  const identity=job=>[job.model,job.progress,job.qty,job.length,job.name,job.color,job.material].join('|');
  let handed=false;
  window.quadroPrintHandoff=()=>{
    if(!qs)return;
    handed=window===window.top;
    g1();
    try{
      sessionStorage.removeItem(key);
      if(!Ot)return;
      const active=Object.entries(PB.orders).filter(([,job])=>!job.paused);
      if(active.length)sessionStorage.setItem(key,JSON.stringify({
        stamp:Date.now()+'-'+performance.now(),seconds:0,
        jobs:Object.fromEntries(active.map(([id,job])=>[id,identity(job)]))
      }));
    }catch(error){console.warn('Задания печати сохранены на паузе',error)}
  };
  let transfer=null;
  try {transfer=JSON.parse(sessionStorage.getItem(key))} catch {}
  function resume(id,job){
    if(job.paused||!transfer?.stamp||transfer.jobs?.[id]!==identity(job)||
       !Number.isFinite(transfer.seconds)||transfer.seconds<0||!(job.length>0))return false;
    job.progress=Math.min(1,job.progress+transfer.seconds*(PB.speeds[id]||1)/job.length);
    return true;
  }
  function ready(){
    if(!transfer)return;
    try{sessionStorage.removeItem(key)}catch{}
    transfer=null;
    for(const [id,job] of Object.entries(PB.orders))if(!job.paused&&job.progress>=1)fu(id);
    g1();
  }
  return {enter,resume,ready,checkpoint};
})();
