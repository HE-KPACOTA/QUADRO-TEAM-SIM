// An Energy Lab checkout is local to this installation. A durable, short journal
// lets an interrupted page hand off its last sample without an async unload.
const key = 'quadro.energy.v1';
const journal = id => key + '.flight.' + id;
const identity = x => /^QT-[0-9]{3,8}$/.test(x);
const busy = 'АКБ занята другим вылетом. Повторите проверку в ангаре.';
const changed = 'Изменилась АКБ. Откройте Ангар PRO и выберите борт заново.';
const clamp = x => Math.min(1,Math.max(0,x));
const read = store => JSON.parse(store.getItem(key));
const checked = (ok,msg=changed) => {if(!ok)throw Error(msg);};
const write = (store,db) => {
  db.rev = (db.rev || 0) + 1;
  store.setItem(key,JSON.stringify(db));
};

function installed(db,slot,id) {
  const p = db?.packs?.[id];
  checked(p && identity(id) && p.id === id && db.mount?.[slot] === id && p.k === slot);
  checked(!p.lock,busy);
  checked(p.fault !== 'impact' && !p.diag && p.temp >= 5 && p.temp <= 43 &&
    !db.channels.some(c=>c.id === id) && p.cells.length === p.n &&
    p.cells.every(c=>c.z >= .145 && c.z <= 1 && c.h > 0 && c.h <= 1 && c.r > 0));
  return p;
}

const packet = p => ({v:1,id:p.id,capacityMah:p.cap,temp:p.temp,
  cells:p.cells.map(({z,h,r})=>({z,h,r}))});

// Apply the catalogue delta once, before the normal workshop validator. The
// underlying assembly and the persisted p[] always retain their original parts.
export function energyBuild(build,d,store=localStorage) {
  if(!d.energy)return {build};
  checked(build.id === d.slot && build.p[8] === 0 && !build.real?.bat);
  const p = installed(read(store),d.slot,d.energy.id);
  const idx = [1,0,2][p.i];
  checked(Number.isInteger(idx));
  const parts = [...build.p];
  parts[8] = idx;
  return {build:{...build,p:parts},energy:{
    wire:packet(p),slot:d.slot,token:d.token,snapshot:d.energy.snapshot,
    offset:p.offset,cap:p.cap,
  }};
}

export function confirmEnergy(energy,profile) {
  if(!energy)return !profile;
  const w = energy.wire;
  return profile?.v === w.v && profile.id === w.id && profile.temp === w.temp &&
    profile.capacityMah === w.capacityMah && profile.cells?.length === w.cells.length &&
    w.cells.every((c,i)=>['z','h','r'].every(k=>profile.cells[i]?.[k] === c[k]));
}

function finish(store,id,token) {
  const db = read(store),p = db?.packs?.[id];
  if(!p || p.lock !== token)return;
  const report = JSON.parse(store.getItem(journal(id)));
  if(report?.token === token && report.id === id && report.slot === p.k &&
     (report.used > 0 || report.damage || report.elapsed > 0)) {
    const {used,damage} = report;
    checked(Number.isFinite(used) && used >= 0);
    report.before = {...structuredClone(p),lock:false};
    for(const c of p.cells) {
      c.z = clamp(c.z - used/(p.cap*c.h));
      c.h = Math.max(.60,c.h - .00034*used/p.cap);
      c.r *= 1 + .001*used/p.cap;
      c.rc = 0;
    }
    p.used = (p.used||0) + used;
    p.cycles += used / p.cap;
    p.count++;
    p.temp = report.t;
    if(damage === 'D41')p.fault='impact';
    if(damage === 'D36' || (p.fault === 'weak' && report.peak > .5))p.diag=true;
    report.to = p.cells.reduce((s,c)=>s+c.z,0)/p.n;
    report.n = ++db.serial;
    delete report.token;
    db.flights.unshift(report);
    db.flights.splice(24);
    db.events.unshift({id,seq:++db.serial,desc:'SITL · расход '+used.toFixed(1)+' мА·ч',z:report.to,t:p.temp});
    db.events.splice(48);
  }
  p.lock=false;
  write(store,db);
  store.removeItem(journal(id));
}

// Web Locks, unlike a timer, are released on renderer exit. A paused or
// background pilot must never lose a pack to another tab.
export async function recoverEnergy(store=localStorage,locks=globalThis.navigator?.locks) {
  if(!locks)return;
  for(const p of Object.values(read(store)?.packs || {})) {
    if(!p.lock || !identity(p.id))continue;
    await locks.request(journal(p.id),{ifAvailable:true},lock=>{
      if(lock)return locks.request(key,()=>finish(store,p.id,p.lock));
    });
  }
}

export function openEnergy(energy,store=localStorage,locks=globalThis.navigator?.locks) {
  const {wire,slot,snapshot} = energy;
  checked(locks && identity(wire.id),'АКБ · откройте игру в клиенте или через HTTPS.');
  return new Promise((resolve,reject)=>{
    locks.request(journal(wire.id),{ifAvailable:true},async lock=>{
      checked(lock,busy);
      const token=crypto.randomUUID();
      await locks.request(key,()=>{
        const db=read(store);
        const p=installed(db,slot,wire.id);
        checked(confirmEnergy(energy,packet(p)));
        const active=JSON.parse(store.getItem('quadro.hangar.8.history'))?.[slot]?.dispatch;
        checked(active?.token===energy.token && !active.dirty && active.energy?.id===wire.id);
        store.removeItem(journal(wire.id));
        p.lock=token;
        write(store,db);
      });
      let done,complete,fail;
      const end=new Promise(r=>{done=r;});
      const saved=new Promise((r,f)=>{complete=r;fail=f;});
      const start = wire.cells.reduce((s,c)=>s+c.z,0)/wire.cells.length;
      const log={token,slot,k:slot,id:wire.id,snapshot,trial:false,real:true,used:0,
        from:start,t:wire.temp,low:Infinity,min:Infinity,peak:0,at:0,cell:1,elapsed:0,
        ended:0,tmin:0,cut:'',data:[]};
      const resistance=wire.cells.reduce((s,c)=>s+c.r,0)/1000;
      let checkpoint=-1,step=.25,closed=false;
      function flush() {
        if(!log.data.length)return;
        checked(read(store)?.packs?.[wire.id]?.lock===token);
        store.setItem(journal(wire.id),JSON.stringify(log));
      }
      function sample(state,dt) {
        const e=state?.energy;
        checked(e?.id===wire.id && Number.isFinite(e.usedMah) && e.usedMah>=0 &&
          Number.isFinite(e.soc) && e.soc>=0 && e.soc<=1 &&
          Number.isFinite(e.capacityMah) && e.capacityMah>0, 'Energy Lab · нет подтверждённого расхода от SITL');
        if(closed)return;
        log.used=Math.max(log.used,e.usedMah);
        const a=state.batteryCurrentA,v=state.batteryVoltageV;
        const issues=state.hangar?.issues || [];
        if(issues.some(i=>i.id==='D41'))log.damage='D41';
        else if(!log.damage && issues.some(i=>i.id==='D36'))log.damage='D36';
        if(!Number.isFinite(a)||!Number.isFinite(v)||v<=0||!(dt>0))return;
        if(!log.used && !log.elapsed && !log.damage && !state.motorCmd?.some(x=>x>.001))return;
        log.elapsed=log.ended=log.elapsed+dt;
        const vs=state.batteryCellVoltages;
        const measured=Array.isArray(vs)&&vs.length===wire.cells.length&&vs.every(Number.isFinite);
        const b=measured?Math.min(...vs):v/wire.cells.length;
        const cell=measured?vs.indexOf(b)+1:(e.weakCell??0)+1;
        log.peak=Math.max(log.peak,a);
        log.low=Math.min(log.low,v);
        log.t=Math.max(0,Math.min(90,log.t+(a*a*resistance/(wire.cells.length*wire.capacityMah*.027)-(log.t-22)/410)*dt));
        const point={t:log.elapsed,a,v,b,temp:log.t,used:log.used};
        if(log.data.length>=360) {
          log.data=log.data.filter((_,i)=>!(i%2)||i===log.tmin);
          log.tmin=log.data.findIndex(x=>x.t===log.at);
          step*=2;
        }
        if(b<log.min){
          log.min=b;log.at=point.t;log.cell=cell;
          // Preserve the actual trough even if plots are decimated.
          if(log.tmin===log.data.length-1&&point.t-log.data.at(-1).t<step&&log.data.length>1&&
            point.t-log.data.at(-2).t<step)log.data.pop();
          log.tmin=log.data.length;
          log.data.push(point);
        } else if(!log.data.length||point.t-log.data.at(-1).t>=step)log.data.push(point);
        if(log.elapsed-checkpoint>=1||log.damage){flush();checkpoint=log.elapsed;}
      }
      function close(){
        if(!closed){
          closed=true;
          try {flush();} finally {done();}
        }
        return saved;
      }
      resolve({sample,close,flush:()=>{if(!closed)flush();}});
      await end;
      try{await locks.request(key,()=>finish(store,wire.id,token));complete();}
      catch(error){fail(error);}
    }).catch(reject);
  });
}
