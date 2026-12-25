import { mountVirtual } from './virtual/view.js';
import { mountDrive } from './driveLab.js';
import { transport } from '../betaflight/endpoint.js';
import { inspectBench } from './benchBuild.js';
import { structure, paint, heading, standby, t } from './benchView.js';
import './benchHelp.js';
import './bench.css';

// Own the controller only while the Betaflight tab is active. Rendering the tab
// probes capability but never launches SITL. In particular a hosted page never
// contacts a loopback address, even to probe for a desktop installation.
const local = transport?.hosted === false;
const copyKey = 'quadro.bench.copy.v1';
const isDesktop = /Electron\//i.test(navigator.userAgent);
const validURL = value => typeof value === 'string' &&
  /^ws:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(value) && Number(value.split(':')[2])<=65535;
const lost = t('Связь со стендом потеряна. Повторно откройте борт и проверьте сохранённые значения.',
  'Сувязь са стэндам страчана. Адкрыйце борт зноў і праверце захаваныя значэнні.',
  'Connection lost. Reopen this build and check its saved settings.');
let current;

function startView(host,ctx) {
  const panel = host.closest('#reliability');
  const stamp = panel.querySelector('#uh-stamp');
  const initial = stamp.textContent;
  let autoCopy = false;
  try {autoCopy = localStorage.getItem(copyKey)==='1';} catch {}
  const state = {ctx,autoCopy,phase:'check',info:{},url:'',notice:'',lock:false,dirty:false};
  let ws, probe, timer, continuation, modal;
  const done = () => ['verified','restored'].includes(state.phase);
  const showing = () => current?.host === host && host.isConnected;
  function show(phase) {
    if (!showing()) return;
    if (phase) state.phase = phase;
    state.lock = !!ws && !done();
    stamp.textContent = state.lock ? standby : initial;
    stamp.classList.toggle('bf-pause',state.lock);
    for (const el of panel.querySelectorAll('.qfleet button, #gcraft, .qhead .gmain')) el.disabled = state.lock;
    paint(host,state);
    window.dispatchEvent(new Event('quadro:bench'));
  }
  function notice(msg) {
    state.notice=msg;
    const label=host.querySelector('[data-bf-notice]');
    if (label) label.textContent=msg;
  }
  function terminate() {
    clearTimeout(timer);
    state.url='';
    if (ws) {
      const conn=ws;
      ws=null;
      conn.onclose=conn.onerror=conn.onmessage=conn.onopen=null;
      conn.close();
    }
  }
  function fail(err,unsaved=false) {
    terminate();
    modal?.close();
    state.error=err || lost;
    state.info={unsaved};
    state.notice='';
    continuation=null;
    show('error');
  }
  function deadline(ms) {
    clearTimeout(timer);
    timer=setTimeout(()=>fail(lost),ms);
  }
  async function inspect() {
    if (!showing() || ws) return;
    probe?.abort();
    state.info={};state.dirty=false;state.notice='';
    if (!local) return show('web');
    state.build=inspectBench(ctx,window.hangarSession);
    if (state.build.fault) return show('fault');
    show('check');
    const abort = probe=new AbortController();
    const limit=setTimeout(()=>abort.abort(),6000);
    try {
      const res=await fetch(transport.status,{cache:'no-store',redirect:'error',signal:abort.signal});
      const status = res.ok && await res.json();
      if (abort!==probe || !showing()) return;
      if (!status.ready || status.benchProtocol!==1) throw Error();
      if (status.busy) return fail(t('Контроллер занят. Завершите другой сеанс и повторите проверку.',
        'Кантролер заняты. Завяршыце іншы сеанс і праверце зноў.','Controller busy. Close the other session and retry.'));
      show('bench');
    } catch {
      if (abort===probe && showing()) fail(t('Локальный стенд не отвечает. Проверьте установку и версию QUADRO.',
        'Лакальны стэнд не адказвае. Праверце ўстаноўку і версію QUADRO.','Local bench unavailable. Check your QUADRO installation and version.'));
    } finally {clearTimeout(limit);}
  }
  function finish() {
    const next=continuation;
    continuation=null;
    terminate();
    if (!next) return fail(lost);
    show('bench');
    next();
  }
  function receive(event) {
    if (!showing() || event.target!==ws) return;
    let data;
    try { data=JSON.parse(event.data); } catch {return fail(lost);}
    if (data.type==='closed') return finish();
    if (state.phase==='closing') return;
    if (data.type==='error') return fail(data.message,data.unsaved);
    if (data.type==='ready' && state.phase==='starting') {
      clearTimeout(timer);
      if (!validURL(data.url)) return fail(lost);
      state.info=data;
      state.url=data.url;
      show('link');
    } else if (data.type==='connected' && ['link','review'].includes(state.phase)) {
      state.notice='';
      show('connected');
    } else if (data.type==='dirty') {
      state.dirty=true;
      show();
    } else if (data.type==='blocked') {
      notice(data.message);
    } else if (data.type==='disconnected' && state.phase==='connected') {
      state.notice='';
      show('review');
    } else if ((data.type==='verified' && state.phase==='verifying') ||
               (data.type==='restored' && state.phase==='restoring')) {
      clearTimeout(timer);
      state.url='';state.info=data;state.notice='';
      ctx.note(heading(data.type),'Betaflight SITL · '+(data.changes||[]).length+' · '+data.video,'fc');
      ctx.save();
      show(data.type);
    }
  }
  function start() {
    if (!local || ws || state.phase!=='bench') return;
    const build = state.build = inspectBench(ctx,window.hangarSession);
    if (build.fault) return show('fault');
    try {
      const socket=ws=new WebSocket('ws://'+location.host+'/__quadro_bf/bench');
      socket.onopen=()=>socket.send(JSON.stringify(build.request));
      socket.onmessage=receive;
      socket.onclose=()=>continuation?finish():fail(lost);
      socket.onerror=()=>fail(lost);
      deadline(45000);
      show('starting');
    } catch {fail(lost);}
  }
  function verify(op) {
    if (state.phase!==({verify:'review',restore:'verified',transfer:'link'})[op]) return;
    if (ws?.readyState!==WebSocket.OPEN) return fail(lost);
    ws.send(JSON.stringify({op}));
    state.url='';state.notice='';
    show(op==='restore'?'restoring':'verifying');
    deadline(45000);
  }
  function end(next) {
    if (!ws) return next();
    if (continuation) return;
    continuation=next;
    if (ws.readyState!==WebSocket.OPEN) return finish();
    ws.send(JSON.stringify({op:'close'}));
    show('closing');
    deadline(10000);
  }
  function confirmAction(restore,next) {
    if (modal || document.querySelector('dialog[open]')) return;
    const d=modal=document.createElement('dialog');
    d.className='qbf-confirm';
    const title=restore?t('Вернуть копию?','Вярнуць копію?','Restore backup?'):
      t('Завершить сеанс?','Завяршыць сеанс?','End session?');
    const text=restore?t('Вернём исходные настройки этого борта и проверим их после перезапуска.',
      'Вернем зыходныя налады гэтага борта і праверым іх пасля перазапуску.',
      'Restore the original settings of this build and verify them after restart.'):
      t('Без проверки изменения текущего сеанса будут отменены. Чтобы сохранить их, отключитесь в Betaflight App и нажмите «Проверить запись».',
        'Без праверкі змены сеанса будуць скасаваныя. Каб захаваць іх, адключыцеся ў Betaflight App і націсніце «Праверыць запіс».',
        'Unverified changes will be discarded. To keep them, disconnect in Betaflight App and select Verify settings.');
    d.innerHTML='<h2 id="bf-confirm-title">'+title+'</h2><p>'+text+'</p><div><button autofocus data-bf-cancel>'+
      (restore?t('Отмена','Адмена','Cancel'):t('Вернуться к настройке','Назад да наладкі','Keep tuning'))+'</button>'+
      (!restore&&state.phase==='review'?'<button data-bf-review>'+t('Проверить запись','Праверыць запіс','Verify settings')+'</button>':'')+
      '<button data-bf-confirm>'+(restore?t('Вернуть и проверить','Вярнуць і праверыць','Restore and verify'):
      t('Завершить без записи','Завяршыць без запісу','Discard and exit'))+'</button></div>';
    d.setAttribute('aria-labelledby','bf-confirm-title');
    d.onclose=()=>{d.remove();if (modal===d) modal=null;};
    d.onclick=e=>{
      if (!e.target.closest('button')) return;
      d.close();
      if (e.target.hasAttribute('data-bf-confirm')) next();
      if (e.target.hasAttribute('data-bf-review')) verify('verify');
    };
    document.body.append(d);
    d.showModal();
  }
  function leave(next) {
    if (!ws) return next();
    if (['closing','verifying','restoring'].includes(state.phase)) {
      notice(t('Дождитесь завершения операции.','Дачакайцеся завяршэння аперацыі.','Wait for the operation to finish.'));
      return;
    }
    if (done()) return end(next);
    confirmAction(false,()=>end(next));
  }
  async function copy() {
    const url=state.url;
    if (!validURL(url)) return;
    try {
      if (isDesktop) {
        if (!await window.quadroBench?.copy(url)) throw Error();
      } else await navigator.clipboard.writeText(url);
      if (url===state.url) notice(t('Адрес скопирован','Адрас скапіяваны','Address copied'));
    } catch {
      if (url!==state.url) return;
      const field=host.querySelector('.bad');
      if (field?.closest('details')) field.closest('details').open=true;
      field?.focus();field?.select();
      notice(t('Скопируйте выделенный адрес вручную.','Скапіюйце вылучаны адрас уручную.','Copy the selected address manually.'));
    }
  }
  async function open() {
    const url=state.url;
    if (!validURL(url)) return;
    // Both operations must begin in the same trusted user gesture.
    if (state.autoCopy) void copy();
    try {
      if (isDesktop) {
        if (!await window.quadroBench?.open(url)) throw Error();
      } else {
        const tab=window.open('about:blank','_blank');
        if (!tab) throw Error();
        tab.opener=null;
        tab.location.replace('https://app.betaflight.com/?connect='+encodeURIComponent(url));
      }
    } catch {
      if (url===state.url) notice(t('Откройте app.betaflight.com вручную и вставьте адрес в поле «Порт».',
        'Адкрыйце app.betaflight.com уручную і ўстаўце адрас у поле «Порт».','Open app.betaflight.com manually and paste the address into Port.'));
    }
  }
  function click(e) {
    const action=e.target.closest('[data-bf]')?.dataset.bf;
    if (!action) return;
    switch (action) {
      case 'start': return start();
      case 'help': return window.quadroBenchHelp?.(window,state.url);
      case 'retry': return inspect();
      case 'copy': return copy();
      case 'open': return open();
      case 'verify': return verify('verify');
      case 'transfer':
        if (state.phase==='link' && state.info.transfer && window.confirm(t(
          'Перенести P, I, D, рейты и фильтры с предыдущей конфигурации этого борта? Проверим запись после перезапуска. Раскладка OSD и параметры АКБ сохранятся для нового оборудования.',
          'Перанесці P, I, D, рэйты і фільтры з папярэдняй канфігурацыі борта? Пасля перазапуску праверым запіс. Экран і АКБ застануцца новымі.',
          'Copy P, I, D, rates and filters from the previous configuration of this build and verify after restart? Keep the current OSD and battery settings.'
        ))) verify('transfer');
        return;
      case 'restore': return confirmAction(true,()=>verify('restore'));
      case 'close': return leave(inspect);
      case 'again': return leave(inspect);
      case 'check': return leave(()=>ctx.open('check'));
      case 'diagnostics': return ctx.open('diagnostics','fc');
      case 'personal': return panel.querySelector('[data-gr="mode:mine"]')?.click();
      case 'workshop': return ctx.open('workshop','frame');
      case 'solder': return ctx.open('solder',state.build.contact);
    }
  }
  function escape() {
    if (document.querySelector('dialog[open]')) return false;
    leave(()=>ctx.open('overview'));
    return true;
  }
  function dispose() {
    probe?.abort();
    modal?.close();
    terminate();
  }
  host.onclick=click;
  host.onchange=e=>{
    if (!e.target.matches('[data-bf-auto]')) return;
    state.autoCopy=e.target.checked;
    try {localStorage.setItem(copyKey,state.autoCopy?'1':'0');} catch {}
  };
  return {host,inspect,dispose,leave,escape,state,get active(){return !!ws;}};
}

window.quadroBenchUI={
  virtual(root,ctx) {
    current?.dispose();
    current=mountVirtual(root,ctx);
  },
  drive(root,ctx){
    current?.dispose();
    current=mountDrive(root,ctx);
  },
  mount(root,ctx) {
    current?.dispose();
    root.innerHTML=structure(ctx);
    current=startView(root.firstElementChild,ctx);
    current.inspect();
  },
  reset() {
    current?.dispose();
    current=null;
  },
  get active(){return !!current?.active;},
  get locked(){return !!current?.state.lock;},
  get hint(){return current?.hint || (current && heading(current.state.phase));},
  leave(fn){if (current) current.leave(fn); else fn();},
  escape(){return current?.escape()||false;}
};
window.addEventListener('keydown',e=>{
  if (e.key!=='Escape' || !current || e.isComposing || document.querySelector('dialog[open]')) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (!e.repeat) current.escape();
},true);
window.addEventListener('pagehide',()=>window.quadroBenchUI.reset());
