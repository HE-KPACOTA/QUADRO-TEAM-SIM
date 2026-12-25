import { t } from './benchView.js';
import { transport } from '../betaflight/endpoint.js';
import { plot, rotor, exportCsv, modes } from './drivePlot.js';
import { accepts, defaults, parseDrive, commit, record, driveKey, ranges } from './driveConfig.js';
import './driveLab.css';
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const local=transport?.hosted===false;
const button=(id,label,state='',disabled=false)=>`<button type="button" data-dl="${id}" class="${state}" ${disabled?'disabled':''}>${label}</button>`;
const num=(arr,k,cb,off=false)=>arr.map((x,i)=>button(k+':'+i,x,cb===i?'dlactive':'',off)).join('');
const copy=t('Копировать','Капіяваць','Copy');
const link='https://github.com/am32-firmware/Offline-Configurator/releases/tag/v2.00';
const escTab=t('Регуляторы','Рэгулятары','ESC settings');
const home=t('К борту','Да борта','Back to aircraft');
const ports=t('Виртуальный USB','Віртуальны USB','Virtual USB');
const saved=t('Сохранено на этом устройстве','Захавана на гэтай прыладзе','Saved on this device');
const names={timing:t('Опережение','Апярэджанне','Timing'),pwm:'PWM',start:t('Старт','Старт','Startup'),brake:t('Торможение','Тармажэнне','Running brake')};
const fmt=(k,v)=>({timing:((v-10)*.9375).toFixed(2)+'°',pwm:v+' kHz',start:v+'%',brake:v+'/10'}[k]);
const cfgTip=/Windows/i.test(navigator.userAgent)?t('Нужна виртуальная пара com0com и QUADRO_ESC_PAIR. Физические COM отключены.',
  'Патрэбная пара com0com і QUADRO_ESC_PAIR. Фізічныя COM адключаныя.',
  'Requires a com0com pair and QUADRO_ESC_PAIR. Physical COM ports are blocked.'):
  t('Введите путь PTY вручную, если его нет в списке. На Mac M3 для Config Tool 2.00 нужна Rosetta.',
  'Увядзіце шлях PTY ўручную. На Mac M3 для Config Tool 2.00 патрэбна Rosetta.',
  'Type the PTY path if missing. Config Tool 2.00 on Apple silicon requires Rosetta.');
const web=t('В браузере доступны эталонные данные и расчёт OFS. Виртуальный USB и прогоны прошивки требуют локального клиента 1.6.0.',
  'У браўзеры даступныя эталонныя даныя і OFS. USB і запуск прашыўкі патрабуюць лакальнага кліента 1.6.0.',
  'Reference data and OFS are available online. Virtual USB and firmware runs require the local 1.6.0 client.');

export function mountDrive(host,ctx) {
  const b=ctx.s.b,id=b.id;
  const slot='h8-'+ctx.craft.slice(-60);
  const key=driveKey(id,slot);
  const installed=window.quadroProp(ctx);
  const compatible=accepts(id,{propIn:installed?.d/25.4,hangar:{blades:installed?.n}});
  let editable=ctx.mode==='mine' && ctx.storage && !ctx.s.workOrder && !!ctx.A.stats.o.esc &&
    !!ctx.A.stats.o.fc && !!ctx.A.stats.circuit.ok;
  let prior=null,base=record(null),ws,deadline,disposed=false,notice='',port,op='',tick;
  try { prior=localStorage.getItem(key); base=record(prior); }
  catch { editable=false; }
  const state={lock:false,phase:'drive'};
  const d={settings:structuredClone(base.settings),enabled:base.enabled,mode:0,tab:0,channel:0,index:131,racer:false};
  const get=selector=>host.querySelector(selector);
  const dirty=()=>editable&&(d.enabled!==base.enabled || JSON.stringify(d.settings)!==JSON.stringify(base.settings));
  const drop=()=>{d.closed=d.live=null;d.index=[131,29,5,16][d.mode];};
  const msg=s=>{notice=s; const p=get('[data-dl-msg]'); if(p)p.textContent=s;};
  function stop(){
    clearTimeout(deadline);
    clearInterval(tick);
    if(ws){const s=ws;ws=null;s.onmessage=s.onopen=s.onerror=s.onclose=null;s.close();}
    port=null;op='';
  }
  function finish(s){stop();notice=s;render();}
  function start(action) {
    if(!editable||!local||ws||disposed)return;
    const err=action==='port'?cfgTip:t('Стенд не отвечает. Проверьте локальный клиент и закройте другие сеансы.',
      'Стэнд не адказвае. Праверце кліент і зачыніце іншыя сеансы.',
      'No bench response. Check the local client and close other sessions.');
    try{
      const s=ws=new WebSocket('ws://'+location.host+'/__quadro_bf/drive');
      op=action;
      if(action!=='port'){d.mode=0;d.tab=0;drop();}
      notice='';
      render();
      const startTime=Date.now();
      tick=setInterval(()=>{const n=get('[data-elapsed]');if(n)n.textContent=Math.floor((Date.now()-startTime)/1000)+' s';},1000);
      deadline=setTimeout(()=>finish(err),action==='port'?26000:action==='loop'?420000:595000);
      s.onopen=()=>s.send(JSON.stringify({op:action,settings:d.settings,profile:d.racer?'racer':'2216',id}));
      s.onclose=s.onerror=()=>finish(err);
      s.onmessage=e=>{
        if(ws!==s||disposed)return;
        try{
          const {type,value:v}=JSON.parse(e.data);
          if(type==='progress'&&Number.isInteger(v))return msg('AM32 · '+v+' %');
          if(type==='port'&&action==='port'){
            clearTimeout(deadline);
            const next=parseDrive({blades:d.settings.blades,motors:v.motors});
            if(v.writes>(port?.writes||0)){d.settings=next;drop();}
            port=v;
            render();return;
          }
          if(type==='trace'&&action==='run'&&v.length===4 && v.every(x=>x.points?.length===865)){
            d.live=v;d.index=525;
          }else if(type==='loop' && action==='loop' && v.points.length>1){
            d.closed=v;d.index=v.points.length-1;
          }else return finish(err);
          finish(t('Прогон завершён','Прагoн завершаны','Run completed'));
        }catch{finish(err);}
      };
    }catch{finish(err);}
  }
  function cfg(){
    const m=d.settings.motors[d.channel];
    const off=!!ws||!editable;
    return `<section class="dlbox">
      <div class="dlbar"><h3>ESC Studio · M${d.channel+1}</h3><div>${num(['M1','M2','M3','M4'],'motor',d.channel)}</div></div>
      <div class="dledit">${Object.entries(ranges).map(([k,[lo,hi]])=>`<label>
        <span>${names[k]}<b data-v="${k}">${fmt(k,m[k])}</b></span>
        <input type="range" min="${lo}" max="${hi}" value="${m[k]}" aria-label="${names[k]}" data-k="${k}" ${off?'disabled':''}></label>`).join('')}</div>
      <div class="dlbar">${button('sync',t('Применить ко всем ESC','Да ўсіх ESC','Copy to all ESCs'),'',off)}
      ${button('reset',t('Заводские параметры','Заводскія значэнні','Defaults'),'',off)}</div>
      <table><thead><tr><th>ESC</th>${Object.values(names).map(x=>'<th>'+x+'</th>').join('')}</tr></thead>
      <tbody>${d.settings.motors.map((a,i)=>`<tr><th>M${i+1}</th>${Object.keys(names).map(k=>
        `<td class="${base.settings.motors[i][k]===a[k]?'':'dlmod'}">${fmt(k,a[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <p>${t('Красным выделены несохранённые изменения. Значения M1–M4 передаются в AM32 на стенде и в усреднённую модель OFS в полёте.',
        'Чырвоным вылучаныя незахаваныя змены. M1–M4 ужываюцца на стэндзе AM32 і ў мадэлі OFS.',
        'Red values are unsaved. M1–M4 apply to AM32 on the bench and the averaged model during flight.')}</p>
    </section>`;
  }
  function usb(){
    return `<section class="dlbox"><h3>AM32 Offline Configurator · 2.00</h3>
      <div class="dlbar">${button('port',t('Подключить USB','Падключыць USB','Connect USB'),'gmain',!local||!!ws||!editable)}
        ${button('tool',t('Скопировать ссылку на программу','Скапіяваць спасылку','Copy download link'))}</div>
      ${port?`<div class="dlbar"><code>${esc(port.path)}</code>${button('copy',copy)}</div>
      <p>${port.connected?'● FC · MSP / 4-way':'○ USB'} · ${port.selected?'M'+port.selected:'ESC'} · Read ${port.reads} · Save ${port.writes} · ERR ${port.rejected}</p>
      ${port.rejected?`<p class="dlwarn">${t('Отклонены неподдерживаемые параметры. Перечитайте ESC.','Праверце параметры і зноў прачытайце ESC.','Unsupported write rejected. Read the ESC again.')}</p>`:''}`:''}
      <ol>
      <li>${t('Откройте виртуальный USB и укажите выданный порт в ESC Config Tool.','Адкрыйце USB і ўвядзіце шлях у ESC Config Tool.','Start virtual USB and enter only the displayed port in ESC Config Tool.')}</li>
      <li>${t('Снимите обе галочки','Здыміце абедзве пазнакі','Uncheck both options')} <b>USB / Arduino Connect</b> + <b>Offline Mode</b>. <b>Connect</b>.</li>
      <li><b>Settings → Connect and Read Settings → M1–M4.</b> ${t('Меняйте только','Змяняйце толькі','Only edit')} Timing, PWM, Startup Power, Running Brake.</li>
      <li><b>Save Settings → M1–M4 → Close Connection.</b> ${t('Сверьте значения после повторного чтения. Закройте USB и сохраните профиль в игре.',
        'Праверце паўторнае чытанне. Зачыніце USB і захавайце профіль у гульні.',
        'Read back the values. Close USB, then save the profile here.')}</li></ol>
      <p>${local?cfgTip:web}</p>
      <p>${t('Только виртуальные ESC. Прошивка, мотор-тест и физические устройства отключены.',
        'Толькі віртуальныя ESC. Прашыўка і рэальныя прылады адключаныя.',
        'Virtual ESCs only. Flash, motor tests and physical devices are disabled.')}</p></section>`;
  }
  function firmwareSample(){
    const sample=d.closed?.telemetry;
    if(!sample || !Array.isArray(sample.channels) || sample.channels.length!==4) return '';
    const ms=t('мс','мс','ms');
    const invalid=t('Ошибки GCR','Памылкі GCR','Invalid GCR');
    const hint=t('18% газа · ответ Betaflight до DISARM. Ошибки за последние 100 мс. Снимок не зависит от курсора графика.',
      '18% газу · адказ Betaflight да DISARM. Памылкі за апошнія 100 мс. Здымак не залежыць ад курсора графіка.',
      '18% throttle · Betaflight reply before disarm. Invalid replies over the last 100 ms. Independent of graph cursor.');
    return `<section data-vb-msp="139"><strong>Virtual Board · Betaflight MSP 139 · ${Number(sample.atMs)} ${ms}</strong>
      <table style="width:100%;text-align:right;font-variant-numeric:tabular-nums"><thead>
      <tr><th>ESC</th><th>FC · RPM</th><th>${invalid} · %</th><th>FC · A</th></tr></thead><tbody>
      ${sample.channels.map((m,i)=>`<tr><th scope="row">M${i+1}</th><td>${m.invalid===10000?'—':Number(m.rpm)}</td><td>${(m.invalid/100).toFixed(2)}</td><td>${(m.currentCa/100).toFixed(2)}</td></tr>`).join('')}
      </tbody></table><small>${hint}</small></section>`;
  }
  function graphs(){
    return `<section class="dlbox">
      <div class="dlbar">${num(modes,'mode',d.mode,!!ws)}</div>
      ${d.mode===0?`<div class="dlbar"><div>${num(['2216 · 944 KV','Racer · 1750 KV'],'racer',d.closed?-1:+d.racer,!!ws)}</div>
        ${d.live?'<div>'+num(['M1','M2','M3','M4'],'motor',d.channel)+'</div>':''}
        <small>${d.closed?'BF + AM32 ×4 + OFS · '+esc(d.closed.fixture):d.live?'AM32 SITL ×4 · UIUC':t('Архив AM32','Архіў AM32','Recorded AM32')}</small></div>`:''}
      <div id="dlplot">${plot(d)}</div>
      ${firmwareSample()}
      ${d.closed?`<p>${t('Срывы','Зрывы','Desyncs')} · ${d.closed.loss.map((v,i)=>'M'+(i+1)+' '+v).join(' / ')}</p>`:''}
      ${d.mode===0?`<div class="dlbar">
        ${button('run',t('Прогнать 4 ESC','Запусціць 4 ESC','Run 4 ESCs'),'gmain',!local||!editable||!!ws)}
        ${button('loop',t('Оба SITL + OFS','Два SITL + OFS','Both SITLs + OFS'),'',!local||!editable||!!ws||!['type-r','void'].includes(id))}
        ${button('csv','CSV ↓','',!!ws)}</div>
        <p>${local?t('4 ESC · постоянная нагрузка Q/ω² и отдельные АКБ. Оба SITL · штатный TYPE-R или VOID, общая АКБ, шаг обмена 1 мс. Прогон может занять несколько минут.',
          '4 ESC · асобныя АКБ. Два SITL · штатны TYPE-R ці VOID, агульная АКБ, абмен 1 мс. Запуск можа заняць некалькі хвілін.',
          '4 ESCs · constant Q/ω², independent packs. Both SITLs · stock TYPE-R or VOID, common pack, 1 ms exchange. Allow several minutes.'):web}</p>`:
        `<p>DA4022 · 5 × 3.75″ · UIUC Propeller Database Vol. 2 · CCBlade.jl</p>`}
    </section>`;
  }
  function paintLock(){
    state.lock=!!ws||dirty();
    window.dispatchEvent(new Event('quadro:bench'));
  }
  function render(){
    if(disposed)return;
    const was=document.activeElement;
    const focus=host.contains(was)&&was.dataset?.dl;
    const title=t('Силовая установка','Сілавая ўстаноўка','Powertrain');
    const off=!editable||!!ws;
    host.innerHTML=`<div class="dl4" data-engine="QUADRO_DRIVE_LAB_4">
      <div class="dlbar">
        <div><small>DRIVE LAB / 04　·　${esc(ctx.A.model.name)}</small><h2>${title}</h2></div>
        <div>${num([t('Испытания','Выпрабаванні','Bench'),escTab,ports],'tab',d.tab,!!ws)}</div>
        ${button('back','← '+home)}
      </div>
      <div class="dlflex">
        <aside>
          <div class="dlbar"><div><small>UIUC　/　DA4022</small><h3>5 × 3.75″</h3></div><b>Ø 127 mm</b></div>
          ${rotor(d.mode===2 && !d.tab?3:d.settings.blades)}
          <div class="dlbar">${num([2,3,4].map(v=>v+' '+t('лоп.','лоп.','bl.')),'blade',d.mode===2&&!d.tab?1:d.settings.blades-2,!!ws||(!d.tab&&d.mode===2))}</div>
          <p>${t('Стендовый винт','Стэндавы вінт','Bench propeller')} · ρ 1.225 kg/m³</p>
        </aside>
        ${d.tab===0?graphs():d.tab===1?cfg():usb()}
      </div>
      <div class="dlbar dlsave">
        <div><label><input type="checkbox" data-enable ${compatible&&d.enabled?'checked':''} ${off||!compatible?'disabled':''}>
          ${t('В полёте · OFS + модель BLDC','У палёце · OFS + мадэль BLDC','In flight · OFS + averaged BLDC')}</label>
          <p>${!compatible?t('Пока доступен стенд. Для полёта установите винты 5″ с 2–4 лопастями.',
            'Для палёту пастаўце вінты 5″ з 2–4 лопасцямі. Стэнд даступны.',
            'Bench only. Fit 5-inch propellers with 2–4 blades for flight.'):
            t('Сохраните профиль для тренировки без общего зачёта. Ангар PRO использует установленные винты',
            'Захавайце профіль для трэніроўкі па-за агульным залікам. Ангар PRO выкарыстоўвае ўсталяваныя вінты',
            'Save for unranked training. Hangar PRO uses installed rotors')+' · '+installed.n+'B · '+
            t('Снять отметку и сохранить — штатный полёт.',
            'Зніміце пазнаку і захавайце для звычайнага палёту.',
            'Uncheck and save for normal flight.')}</p>
        </div>
        <div>${button('restore',t('Предыдущий профиль','Папярэдні профіль','Previous profile'),'',off||!base.backup)}
        ${button('save',t('Сохранить профиль','Захаваць профіль','Save profile'),'gmain',off||!dirty())}</div>
      </div>
      ${!editable?`<p class="dlwarn">${t('Только просмотр. Проверьте питание, пайку ESC и FC, завершите ремонт и откройте свой борт.',
        'Толькі прагляд. Праверце ESC, FC і рамонт. Выберыце свой борт.',
        'Read-only. Check ESC, FC, soldering and repairs, then open your own aircraft.')}</p>`:''}
      <div class="dlbar"><span data-dl-msg role="status">${esc(notice||(dirty()?t('Изменения не сохранены','Змены не захаваныя','Unsaved changes'):''))}</span></div>
      ${ws?`<div class="dlbar dlbusy"><b>${op==='port'?ports:op==='loop'?'Betaflight × AM32 × OFS':'AM32 SITL × 4'}　<span data-elapsed></span></b>
        ${button('stop',op==='port'?t('Закрыть USB','Зачыніць USB','Close USB'):t('Остановить','Спыніць','Stop'))}</div>`:''}
      </div>`;
    paintLock();
    if(focus)get('[data-dl="'+focus+'"]')?.focus({preventScroll:true});
  }
  function leave(next){
    if((ws||dirty())&&!window.confirm(t('Остановить стенд и выйти без сохранения изменений?',
      'Спыніць стэнд і выйсці без захавання?','Stop the bench and leave without saving?')))return;
    stop();d.settings=structuredClone(base.settings);d.enabled=base.enabled;state.lock=false;
    next();
  }
  function behavior(e){
    const target=e.target.closest('[data-dl]');
    if(!target||target.disabled)return;
    const [act,v]=target.dataset.dl.split(':');
    if(act==='back')return leave(()=>ctx.open('overview'));
    if(act==='copy'||act==='tool'){
      const value=act==='copy'?port?.path:link;
      if(value)Promise.resolve().then(()=>navigator.clipboard.writeText(value)).then(()=>
        msg(t('Скопировано','Скапіявана','Copied')),()=>{
          const p=get('[data-dl-msg]');
          if(!p||disposed)return;
          const field=document.createElement('input');
          field.readOnly=true;
          field.value=value;
          field.size=Math.min(48,value.length+1);
          field.setAttribute('aria-label',copy);
          p.replaceChildren(field);
          field.focus();field.select();
        });
      return;
    }
    if(act==='stop')return finish(t('Стенд отключён','Стэнд адключаны','Bench disconnected'));
    if(ws)return;
    notice='';
    if(act==='tab')d.tab=+v;
    if(act==='mode'){
      d.mode=+v;
      d.index=[d.closed?d.closed.points.length-1:d.live?525:131,29,5,16][d.mode];
    }
    if(act==='racer'){d.racer=!!+v;drop();}
    if(act==='motor')d.channel=+v;
    if(act==='blade'){d.settings.blades=2+(+v);drop();}
    if(act==='csv')return exportCsv(d);
    if(editable){
      if(act==='reset'){d.settings=defaults();d.enabled=false;drop();}
      if(act==='sync'){d.settings.motors=d.settings.motors.map(()=>({...d.settings.motors[d.channel]}));drop();}
      if(act==='restore'&&base.backup){
        d.settings=structuredClone(base.backup.settings);d.enabled=compatible&&base.backup.enabled;drop();
      }
      if(act==='save'){
        try{
          prior=commit(localStorage,key,prior,d.settings,compatible&&d.enabled);
          base=record(prior);d.enabled=base.enabled;notice=saved;
        }catch{notice=t('Не удалось записать профиль. Проверьте хранилище и откройте актуальную версию.',
          'Запіс не атрымаўся. Праверце сховішча і адкрыйце актуальны профіль.','Write failed. Check storage and reopen this profile.');}
      }
      if(['port','run','loop'].includes(act))return start(act);
    }
    render();
  }
  host.onclick=behavior;
  host.oninput=({target:n})=>{
    if(n.matches('[data-dl-time]')){
      d.index=Number(n.value);
      const old=get('#dlplot'), next=document.createElement('div');
      next.innerHTML=plot(d);
      for(const node of Array.from(old.children))if(node!==n)node.remove();
      for(const node of Array.from(next.children)){
        if(node.tagName==='INPUT')continue;
        if(node.tagName==='P')old.append(node);
        else old.insertBefore(node,n);
      }
    }else if(n.dataset.k&&editable&&!ws){
      const k=n.dataset.k;
      d.settings.motors[d.channel][k]=Number(n.value);
      get('[data-v="'+k+'"]').textContent=fmt(k,Number(n.value));
      drop();
      get('[data-dl="save"]').disabled=!dirty();
      paintLock();
    }
  };
  host.onchange=({target:n})=>{
    if(!editable||ws)return;
    if(n.matches('[data-enable]'))d.enabled=n.checked;
    else if(!n.dataset.k)return;
    notice='';
    render();
    if(n.dataset.k)get('[data-k="'+n.dataset.k+'"]').focus({preventScroll:true});
  };
  render();
  return {host,state,get active(){return !!ws||dirty();},hint:t('Завершите работу со стендом','Завяршыце працу са стэндам','Finish your bench session'),
    leave,escape(){leave(()=>ctx.open('overview'));return true;}, dispose(){disposed=true;stop();host.onclick=host.oninput=host.onchange=null;}};
}
