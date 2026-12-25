import { t } from '../benchView.js';
import { runBoard, faults } from './index.js';
import './view.css';

// This stand never requests a flight, writes to the workshop, or owns a USB port.
const language = t('ru', 'be', 'en');
const esc = v => String(v ?? '').replace(/[&<>"']/g, k => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[k]);
const num = (v, places=1) => Number.isFinite(v) ? v.toLocaleString(language, {
  minimumFractionDigits:places, maximumFractionDigits:places
}) : '—';
const micro = t('мкс','мкс','μs');
const suffix = (v, unit, places=1) => num(v, places) + (Number.isFinite(v) ? ' '+unit : '');
const code = id => String(id).padStart(2, '0');
const state = s => ['ok','error','warn'].includes(s) ? s : 'warn';
const status = s => ({ok:t('В норме','У норме','Normal'), warn:t('Проверить','Праверыць','Check'),
  error:t('Сбой','Збой','Fault')})[state(s)];
const names = [
  t('Пилот','Пілот','Pilot'), t('Контроллер','Кантролер','Controller'),
  t('Регуляторы','Рэгулятары','ESCs'), t('Моторы','Матары','Motors'),
  t('Винты','Шрубы','Props'), t('Питание','Сілкаванне','Power'),
  t('Рама','Рама','Frame'), t('Радиосвязь','Радыёсувязь','Radio'),
  t('Камера','Камера','Camera'), t('Видеотракт','Відэатракт','Video link')
];
const options = {
  none:t('Без внесённого отказа','Без дадатковай адмовы','No injected fault'),
  rc_crc:t('CRSF · ошибка CRC','CRSF · памылка CRC','CRSF · bad CRC'),
  imu_miso:t('IMU · обрыв MISO','IMU · абрыў MISO','IMU · broken MISO'),
  dshot_m3:t('M3 · сбой команды DShot','M3 · збой каманды DShot','M3 · DShot command fault'),
  gcr_m3:t('M3 · битая телеметрия GCR','M3 · збой тэлеметрыі GCR','M3 · corrupt GCR reply'),
  kiss_m3:t('M3 · нет ответа KISS','M3 · няма адказу KISS','M3 · missing KISS reply'),
  power_vtx:t('VTX · потеря питания','VTX · страта сілкавання','VTX · power loss'),
  camera:t('Камера · обрыв кабеля','Камера · абрыў кабелю','Camera · broken cable'),
  osd_crc:t('Повреждение OSD','Пашкоджанне OSD','Corrupt OSD'),
  blade_m3:t('M3 · повреждение лопасти','M3 · пашкоджанне лопасці','M3 · damaged blade')
};
const mapTitle = t('Соединения','Злучэнні','Connections');
const traceTitle = t('Трассировка','Трасіроўка','Trace');
const allTitle = t('Весь борт','Увесь борт','All devices');
const reset = t('Сбросить','Скінуць','Reset');
const toBoard = t('К обзору','Да агляду','Overview');
const solder = t('Проверить пайку','Праверыць пайку','Inspect soldering');
const diagnose = t('К диагностике','Да дыягностыкі','Diagnostics');
const button = (cmd,label,flag='') => `<button type="button" data-vb="${cmd}" ${flag}>${label}</button>`;
const palette = ['#76ceff','#ffc475','#70e2cc','#c5a5ff','#ff697b','#ffe055'];
const position = [[],[356,52],[705,52],[705,206],[705,360],[356,206],[356,360],[9,52],[9,360],[9,206]];
const routes = {
  '7:1':[0,'M214 94 H353',285,81], '1:2':[0,'M561 76 H702',632,64],
  '2:1':[0,'M705 113 H564',634,134], '2:3':[1,'M807 136 V203',863,175],
  '3:4':[2,'M807 290 V357',865,330], '4:6':[2,'M705 403 H564',634,391],
  '6:1':[2,'M561 375 H602 V169 H543 V139',648,327],
  '5:2':[1,'M561 230 H670 V169 H759 V139',642,198],
  '5:1':[1,'M459 206 V139',406,190], '6:8':[2,'M356 403 H217',285,391],
  '8:9':[3,'M111 360 V293',169,333], '1:9':[0,'M376 136 V162 H240 V229 H217',298,190],
  '5:9':[1,'M356 267 H217',286,286], '9:0':[3,'M36 206 V163 H3 V19 H75',43,40],
  '0:7':[0,'M111 26 V49',161,28]
};
const key = line => line.from + ':' + line.to;
const related = (s, line) => s.link ? s.link === key(line) : !s.node || [line.from,line.to].includes(s.node);
const buttonProps = (id, label, on) => `role="button" tabindex="0" data-vb="${id}" aria-label="${esc(label)}" aria-pressed="${on}"`;
function diagram(data,s) {
  const overview = !s.node && !s.link;
  const lines = data.links.map(link => {
    const id = key(link);
    if (!routes[id]) return '';
    const [type,d,x,y] = routes[id];
    const colour = link.status==='error'?4:link.status==='warn'?5:type;
    return `<g ${buttonProps('line:'+id, names[link.from]+' → '+names[link.to]+' · '+link.label, s.link===id)}
      class="vb-line ${!related(s,link)?'vb-muted':''} ${state(link.status)}">
      <path d="${d}" stroke="transparent" stroke-width="18" fill="none"/>
      <path class="vb-path" d="${d}" stroke="${palette[colour]}" stroke-width="2.4" marker-end="url(#vb-head-${colour})" fill="none"/>
      <text x="${x}" y="${y}" fill="${palette[colour]}">${esc(link.label)}</text></g>`;
  }).join('');
  const nodes = data.nodes.map(n => {
    const [x,y] = position[n.id];
    const active = s.node===n.id || !!s.link && s.link.split(':').includes(String(n.id));
    const metric = [
      '', n.status==='ok'?'FC · IMU':status(n.status), '4 × ESC', 'M1 — M4', 'T / Q',
      suffix(data.metrics.volts,'V',2), 'φ · τ', 'RX · CRSF', data.hd?'HD':'CVBS',data.hd?'HD':'PAL'
    ][n.id];
    return `<g transform="translate(${x} ${y})" ${buttonProps('node:'+n.id,names[n.id]+' · '+status(n.status),active)}
      class="vb-node ${state(n.status)} ${!active&&!overview?'vb-passive':''}">
      <rect width="205" height="84" rx="10"/><text x="13" y="34" class="vb-num">${code(n.id)}</text>
      <text x="47" y="34">${names[n.id]}</text><text x="14" y="62" class="vb-caption">${esc(metric)}</text>
      <text x="181" y="62" class="vb-lamp">${n.status==='ok'?'●':n.status==='error'?'×':'!'}</text></g>`;
  }).join('');
  return `<div class="vb-scroll" tabindex="0"><svg viewBox="-8 0 930 456" aria-label="${mapTitle}">
    <defs>${palette.map((col,i)=>`<marker orient="auto" markerUnits="userSpaceOnUse" id="vb-head-${i}" markerHeight="11" markerWidth="11" refX="9" refY="5"><path d="M0 0 L10 5 L0 10Z" fill="${col}"/></marker>`).join('')}</defs>
    ${lines}${nodes}
  </svg></div>
  <div class="vb-key">${[t('Данные','Даныя','Data'),t('Питание и фазы','Сілкаванне і фазы','Power and phases'),
    t('Механика','Механіка','Mechanics'),t('Видео','Відэа','Video'),status('error'),status('warn')]
    .map((label,i)=>`<span><i style="background:${palette[i]}"></i>${label}</span>`).join('')}</div>`;
}

// Preserve protocol bytes exactly, and keep imported captions from becoming
// spreadsheet formulas. No workshop record, firmware image or user profile here.
function exportTrace(data,s) {
  function cell(v) {
    let str = String(v??'');
    if (typeof v==='string' && /^\s*[=+@-]/.test(str)) str = "'"+str;
    return '"'+str.replaceAll('"','""')+'"';
  }
  const lines = ['model,aircraft,video,fault,throttle,roll,us,src,dst,motor,event,hex,status,detail,pulse_ns'];
  for (const e of data.events) lines.push(['VirtualBoard-1',data.id,data.hd?'HD':'PAL',s.fault,s.throttle,s.roll,
    e.us,e.from,e.to,e.ch,e.label,e.hex,e.status,e.detail,e.widthNs?.join(' ')].map(cell).join(','));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF',lines.join('\r\n')+'\r\n'], {type:'text/csv;charset=utf-8'}));
  a.download = 'QUADRO-Virtual-Board.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
const stat = (title,value) => `<div><small>${title}</small><strong>${esc(value)}</strong></div>`;
function meters(m) {
  return stat('VBAT',suffix(m.volts,'V',2))+
    stat(t('Ток АКБ','Ток АКБ','Pack current'),suffix(m.amps,'A',2))+
    stat(t('Ток ESC','Ток ESC','ESC current'),suffix(m.escAmps,'A',2))+
    stat(t('По KISS','З KISS','Via KISS'),suffix(m.reportedAmps,'A',2))+
    stat(t('Тяга','Цяга','Thrust'),suffix(m.thrustN,'N',2))+
    stat(t('Видео · модель','Відэа · мадэль','FPV · model'),suffix(m.videoMs,'ms',2));
}
function motorStats(m) {
  return `<div class="vb-table"><table>
    <thead><tr><th>ESC</th><th>${t('Вал','Вал','Shaft')} · RPM</th><th>GCR · RPM</th><th>KISS · A</th></tr></thead>
    <tbody>${[0,1,2,3].map(i=>`<tr><th>M${i+1}</th><td>${num(m.rpm[i],0)}</td>
      <td>${num(m.measuredRpm?.[i],0)}</td><td>${num(m.kissAmps?.[i],2)}</td></tr>`).join('')}</tbody></table></div>`;
}
const point = (n) => n===0 ? names[0] : code(n);
const flow = link => point(link.from)+' → '+point(link.to);
const empty = t('Нет событий для выбранного фильтра','Няма падзей для абранага фільтра','No events match the current filter');
function waveform(event) {
  if (event.widthNs?.length !== 16) return '';
  const d=event.widthNs.map((v,i)=>{
    const x=4+30*i;
    const low=v*30*300000/1e9;
    return `M${x} 3 v20 h${low} v-20 H${x+30}`;
  }).join(' ');
  return `<svg class="vb-pulses" viewBox="0 0 488 27" aria-label="DShot300 · 16 bit"><path d="${d}" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>`;
}
function trace(data,s) {
  const events = data.events.filter(e=>related(s,e) && (!s.channel || e.ch===s.channel) && (!s.failed || e.status!=='ok'));
  return `<div class="vb-events">
    <div class="vb-row"><b>${traceTitle} · ${events.length} / ${data.events.length}</b>
      <label><select data-vb-field="channel" aria-label="ESC">
        <option value="0">${t('Все каналы','Усе каналы','All channels')}</option>
        ${[1,2,3,4].map(i=>`<option value="${i}" ${s.channel===i?'selected':''}>M${i}</option>`).join('')}
      </select></label>
      <label><input type="checkbox" data-vb-field="failed" ${s.failed?'checked':''}>
      ${t('Только отклонения','Толькі адхіленні','Only anomalies')}</label>
      ${button('csv',t('Весь журнал ↓ CSV','Увесь журнал ↓ CSV','All events ↓ CSV'))}</div>
    <div class="vb-log" tabindex="0">
      ${events.map(e=>`<div class="vb-event ${state(e.status)}">
        <time>${num(e.us,1)} ${micro}</time><b>${esc(flow(e))}</b>
        <div><strong>${e.ch&&!e.label.includes('M'+e.ch)?'M'+e.ch+' · ':''}${esc(e.label)}</strong> · ${status(e.status)}
        ${e.hex?`<code>${esc(e.hex)}</code>`:''}
        ${waveform(e)}${e.detail?`<p>${esc(e.detail)}</p>`:''}</div>
      </div>`).join('') || `<p>${empty}</p>`}
    </div></div>`;
}

function readout(data,s) {
  const n = data.nodes.find(n=>n.id===s.node);
  const link = data.links.find(l=>key(l)===s.link);
  const failed = data.events.filter(e=>e.status!=='ok' && related(s,e));
  const failures = data.nodes.filter(n=>n.status!=='ok');
  const summary = n || link;
  const title = n ? code(n.id)+' · '+names[n.id] : link ? link.label : allTitle;
  const caption = link ? names[link.from]+' → '+names[link.to] :
    n ? n.name+' · '+n.detail : t('Выберите узел или соединение на схеме.','Абярыце вузел або злучэнне на схеме.','Select a device or a connection.');
  const connected = n ? data.links.filter(l=>related(s,l)) : [];
  const count = data.events.filter(e=>related(s,e)).length;
  const selection = [
    `<option value="all">${allTitle}</option>`,
    ...data.nodes.map(n => `<option value="node:${n.id}" ${s.node===n.id?'selected':''}>${code(n.id)} · ${names[n.id]}</option>`),
    ...data.links.map(l => `<option value="line:${key(l)}" ${s.link===key(l)?'selected':''}>${flow(l)} · ${esc(l.label)}</option>`)
  ].join('');
  const meter = summary ? state(summary.status) :
    failures.some(n=>n.status==='error') || data.issues.length ? 'error' : failures.length||failed.length?'warn':'ok';
  const event = failed[0] || (summary && data.events.find(e=>related(s,e)));
  return `<div class="vb-row"><b>${esc(title)}</b><span class="vb-chip ${meter}">${status(meter)}</span></div>
    <select data-vb-field="selection" aria-label="${mapTitle}">${selection}</select>
    <p>${esc(caption)}${n?.reason?'<br>'+esc(n.reason):''}</p>
    ${connected.length?`<div class="vb-related">${connected.map(l=>button('line:'+key(l),esc(l.label))).join('')}</div>`:''}
    ${event?`<div class="vb-first ${state(event.status)}">
      <small>${num(event.us,1)} ${micro} · ${flow(event)}</small> <b>${esc(event.label)}</b>
      ${event.hex?`<code>${esc(event.hex)}</code>`:''}${event.detail?`<p>${esc(event.detail)}</p>`:''}
    </div>`:''}
    ${!s.tracing ? button('trace',traceTitle+' · '+count+' →','class="vb-primary"') : button('map','← '+mapTitle)}
    ${motorStats(data.metrics)}
    <small>${t('Вал рассчитан физикой. GCR и KISS — принятые данные. Прочерк означает отсутствие измерения.',
      'Вал разлічаны фізікай. GCR і KISS — атрыманыя даныя. Прочырк азначае адсутнасць вымярэння.',
      'Shaft speed comes from physics. GCR and KISS show received data. A dash means no reading.')}</small>
    ${data.metrics.cellV?.length?`<small>${t('Ячейки','Ячэйкі','Cells')} · V　${data.metrics.cellV.map(x=>num(x,2)).join(' / ')}</small>`:''}
    <small>${t('ESC измерены в конце опыта. KISS опрашивает их по очереди. В ток АКБ входит питание электроники.',
      'Ток ESC у канцы доследу. KISS апытвае іх па чарзе. Ток АКБ уключае электроніку.',
      'ESC current is sampled at the end. KISS polls one ESC at a time. Pack current includes electronics.')}</small>
    <small>OSD　${esc(data.metrics.osd || '—')}</small>`;
}

const initial = () => ({throttle:35, roll:0, fault:'none', language, node:0, link:'', tracing:false, failed:false, channel:0});
const slider = (field,label,min) => `<label>${label} <output data-value="${field}"></output>
  <input type="range" min="${min}" max="100" step="1" data-vb-field="${field}"></label>`;
const errorText = t('Расчёт недоступен. Проверьте комплект и пайку.',
  'Разлік недаступны. Праверце дэталі і пайку.', 'Could not run. Check installed parts and solder joints.');
const testNotice = t(
  'Расчёт на копии сборки. Без запуска Betaflight и AM32, расхода АКБ и записи дефектов. Допуск проверяется отдельно.',
  'Разлік на копіі зборкі. Без запуску Betaflight і AM32, расходу АКБ і запісу дэфектаў. Допуск правяраецца асобна.',
  'Model of this build. Betaflight and AM32 are not running. No charge or damage is recorded. Preflight checks are separate.');
export function mountVirtual(host,ctx) {
  let s=initial(), data, timer;
  const get = selector => host.querySelector(selector);
  const field = name => get('[data-vb-field="'+name+'"]');
  const label = ctx.s.b.name || ctx.A.model.name;
  host.innerHTML=`<div class="vb" data-stand="QUADRO_VIRTUAL_BOARD_1">
    <div class="vb-row">
      <div><small>VIRTUAL BOARD　/　${t('МОДЕЛЬ','МАДЭЛЬ','MODEL')}</small><h2>${mapTitle} · ${esc(label)}</h2></div>
      <div class="vb-tools">
        ${button('back','← '+toBoard)}${button('map',mapTitle)}${button('trace',traceTitle)}
      </div>
    </div>
    <p>${testNotice}</p>
    <div class="vb-controls">
      <label>${t('Сценарий испытания','Сцэнар выпрабавання','Test scenario')}
        <select data-vb-field="fault">${faults.map(f=>`<option value="${esc(f.id)}">${esc(options[f.id]||f.label)}</option>`).join('')}</select>
      </label>
      ${slider('throttle',t('Газ','Газ','Throttle'),0)}${slider('roll',t('Крен','Нахіл','Roll'),-100)}
      ${button('reset',reset)}
    </div>
    <div class="vb-issues" role="status"></div>
    <div class="vb-meters"></div>
    <div class="vb-columns"><div class="vb-main"></div><div class="vb-details"></div></div>
    <div class="vb-row">
      <div class="vb-tools">${button('diagnose',diagnose)}${button('solder',solder)}</div>
      <div class="vb-tools">${button('energy','Energy Lab ↗')}${button('drive','Drive Lab ↗')}${button('betaflight','Betaflight ↗')}</div>
    </div>
  </div>`;
  function paint() {
    const active=document.activeElement;
    const attr=host.contains(active) && active.dataset;
    const main=get('.vb-main'), info=get('.vb-details');
    const scroll=get('.vb-scroll')?.scrollLeft || 0;
    for (const id of ['map','trace']) get('.vb-tools [data-vb="'+id+'"]').setAttribute('aria-pressed',String((id==='trace')===s.tracing));
    for (const id of ['throttle','roll']) {
      field(id).value=String(s[id]);
      get('[data-value="'+id+'"]').textContent=s[id]+' %';
    }
    field('fault').value=s.fault;
    get('.vb-issues').textContent=data ? data.issues.join(' · ') : errorText;
    get('[data-vb="solder"]').disabled=ctx.mode!=='mine';
    get('.vb-meters').innerHTML=data?meters(data.metrics):'';
    main.classList.toggle('vb-dark',!s.tracing);
    main.innerHTML=data ? (s.tracing?trace(data,s):diagram(data,s)) : '';
    info.innerHTML=data?readout(data,s):'';
    if (get('.vb-scroll')) get('.vb-scroll').scrollLeft=scroll;
    // Regenerated SVG controls must remain reachable by keyboard.
    if (attr && !active.isConnected) {
      const replacement = attr.vbField ? field(attr.vbField) :
        attr.vb ? get('[data-vb="'+attr.vb+'"]') : null;
      replacement?.focus({preventScroll:true});
    }
  }
  function calculate() {
    clearTimeout(timer);
    timer=null;
    try {
      data=runBoard(ctx,{throttle:s.throttle,roll:s.roll,fault:s.fault,language});
    } catch (error) {
      console.warn('Virtual Board',error.message);
      data=null;
    }
    paint();
  }
  function select(cmd) {
    s.node=cmd.startsWith('node:') ? Number(cmd.slice(5)) : 0;
    s.link=cmd.startsWith('line:') ? cmd.slice(5) : '';
    s.failed=false;
    s.channel=0;
    paint();
  }
  function action(cmd) {
    switch (cmd) {
      case 'reset': s=initial();return calculate();
      case 'map':case 'trace':s.tracing=cmd==='trace';return paint();
      case 'back':return ctx.open('overview');
      case 'diagnose':return ctx.open('diagnostics', ['','fc','esc','motor1','prop1','bat','frame','rx','cam','vtx'][s.node]);
      case 'solder':return ctx.open('solder',data?.contact);
      case 'betaflight':case 'energy':case 'drive':return ctx.open(cmd);
      case 'csv':if(timer)calculate();if(data)exportTrace(data,s);return;
      default:select(cmd);
    }
  }
  host.onclick=e=>{
    const cmd=e.target.closest('[data-vb]')?.dataset.vb;
    if (cmd) action(cmd);
  };
  host.onkeydown=e=>{
    if (e.target.matches('g[data-vb]') && ['Enter',' '].includes(e.key)) {
      e.preventDefault();
      if(!e.repeat) action(e.target.dataset.vb);
    }
  };
  host.oninput=e=>{
    const k=e.target.dataset.vbField;
    if(k==='throttle'||k==='roll') {
      s[k]=Number(e.target.value);
      get('[data-value="'+k+'"]').textContent=s[k]+' %';
      clearTimeout(timer);
      timer=setTimeout(calculate,80);
    }
  };
  host.onchange=e=>{
    switch (e.target.dataset.vbField) {
      case 'throttle':case 'roll':if(timer)calculate();return;
      case 'selection':return select(e.target.value);
      case 'fault':s.fault=e.target.value;s.failed=false;return calculate();
      case 'channel':s.channel=Number(e.target.value);return paint();
      case 'failed':s.failed=e.target.checked;return paint();
    }
  };
  calculate();
  return {host,state:{phase:'virtual',lock:false},active:false,
    leave(next){next();}, escape(){ctx.open('overview');return true;},
    dispose(){clearTimeout(timer);host.onclick=host.onkeydown=host.oninput=host.onchange=null;}};
}
