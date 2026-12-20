// QUADRO pilot entry. No changes to the menu layout or flight bindings.
const endpoint='/api/social/pilot';
export async function request(cmd,b={}) {
  let response,data;
  try {
    response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({cmd,b}),signal:AbortSignal.timeout(16000)});
    data=await response.json();
  } catch {
    throw Error('Нет связи с профилем. Запусти игру через npm run dev:all и повтори вход.');
  }
  if(!response.ok) throw Error(data.error||'Запрос не выполнен. Обнови профиль.');
  return data;
}
let generation=0;
export function bind(id) {
  const num=++generation;
  import('./telemetry.js').then(m=>{if(generation===num)m.bindPilot(id||null)}).catch(()=>{});
}
function start() {
  const menu=document.querySelector('#start-overlay');
  if(!menu || document.getElementById('quadro-pilot-button')) return;
  const button=document.createElement('button');
  button.id='quadro-pilot-button';
  button.type='button';
  button.setAttribute('aria-haspopup','dialog');
  button.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ff384e" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="7" r="4"/><path d="M5 21v-2q0-5 7-5t7 5v2"/></svg><span></span>';
  button.style.cssText='position:absolute;z-index:8;letter-spacing:normal;text-transform:none;white-space:nowrap;top:max(14px,2.4vh);right:max(14px,2vw);display:flex;align-items:center;gap:9px;color:#fff;background:linear-gradient(115deg,#242a36,#10141cf5);border:1px solid #ffffff44;border-radius:10px;padding:11px 16px;font:650 clamp(12px,1vw,16px)/1.15 system-ui;cursor:pointer;box-shadow:0 6px 22px #0002;transition:filter .15s,transform .15s';
  const label=()=>button.lastElementChild.textContent=({ru:'Профиль пилота',en:'Pilot profile',be:'Профіль пілота'})[document.documentElement.lang]||'Профиль пилота';
  label();
  document.addEventListener('quadro:language',label);
  button.onpointerenter=()=>{button.style.filter='brightness(1.35)';button.style.transform='translateY(-1px)'};
  button.onpointerleave=()=>{button.style.filter='';button.style.transform=''};
  menu.append(button);
  function place(){
    if(!button.offsetWidth)return;
    const controls=[...menu.querySelectorAll('button,a,input,select,[role=button]')].filter(e=>e!==button&&e.offsetWidth).map(e=>e.getBoundingClientRect());
    for(const side of ['right','left']) for(let row=0;row<4;row++){
      button.style[side==='left'?'right':'left']='auto';button.style[side]='max(14px,2vw)';
      button.style.top='calc(max(14px,2.4vh) + '+(row*(button.offsetHeight+6))+'px)';
      const a=button.getBoundingClientRect();
      if(!controls.some(b=>a.left<b.right+4&&a.right>b.left-4&&a.top<b.bottom+4&&a.bottom>b.top-4)) return;
    }
  }
  new ResizeObserver(place).observe(button);
  window.addEventListener('resize',place);
  const dlg=document.createElement('dialog');
  dlg.id='quadro-pilot-dialog';
  dlg.setAttribute('aria-label','Профиль пилота');
  dlg.style.cssText='position:fixed;inset:0;height:100dvh;width:100vw;margin:0;padding:0;max-height:none;max-width:none;overflow:hidden;border:0;color:white;background:#090c12';
  const host=document.createElement('div'),root=host.attachShadow({mode:'open'});
  dlg.append(host);
  document.body.append(dlg);
  let page;
  dlg.addEventListener('cancel',e=>{ e.preventDefault(); if(page) page.escape();else dlg.close(); });
  dlg.addEventListener('close',()=>{page?.pause();button.focus({preventScroll:true});});
  button.onclick=async()=>{
    if(dlg.open)return;
    dlg.showModal();
    try{
      if(!page){
        root.innerHTML='<p style="font:600 16px system-ui;margin:32px">QUADRO.TEAM SIM　·　Профиль пилота…</p>';
        page=(await import('./app.js')).mount(root,()=>dlg.close(),request,bind);
      }
      if(dlg.open)await page.show();
    } catch (e) {
      root.textContent='Ошибка профиля · '+e.message+' · Esc для выхода';
      page=null;
    }
  };
  const n=generation;
  request('revision').then(data=>{if(n===generation)bind(data.uid);}).catch(()=>{});
}
start();
