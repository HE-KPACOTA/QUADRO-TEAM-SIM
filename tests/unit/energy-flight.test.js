import { test } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../../src/workshop/data.js';
import { factory } from '../../src/workshop/net.js';
import { packFlightBuild, validateFlightBuild } from '../../src/workshop/contract.js';
import { boards, createState, key, problem, soc, supports, tick, watts } from '../../src/hangar/energy/model.js';
import { confirmEnergy, energyBuild, openEnergy, recoverEnergy } from '../../src/hangar/energyFlight.js';

const historyKey = 'quadro.hangar.8.history';
const journal = id => key + '.flight.' + id;
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-9, a + ' != ' + b);

function mockLocks() {
  const held = new Set();
  return {
    async request(name, options, task) {
      if (typeof options === 'function') task = options;
      if (held.has(name)) {
        assert.equal(options.ifAvailable,true);
        return task(null);
      }
      held.add(name);
      try { return await task({name}); }
      finally { held.delete(name); }
    },
  };
}

function fixture(id = 'QT-031') {
  const entries = new Map(), locks = mockLocks();
  const store = {
    getItem: k => entries.get(k) ?? null,
    setItem: (k,v) => entries.set(k,String(v)),
    removeItem: k => entries.delete(k),
  };
  const db = createState(), p = db.packs[id], slot = p.k;
  db.mount[slot] = id;
  const stock = {...init(slot),layout:{fcYaw:0}};
  stock.harness = factory(stock);
  const dispatch = {slot,token:'dispatch-1',energy:{id,snapshot:{model:slot}}};
  const save = () => {
    store.setItem(key,JSON.stringify(db));
    store.setItem(historyKey,JSON.stringify({[slot]:{dispatch}}));
  };
  save();
  const read = () => JSON.parse(store.getItem(key));
  const prepare = () => energyBuild(stock,dispatch,store);
  const start = () => openEnergy(prepare().energy,store,locks);
  return {id,p,db,stock,dispatch,store,save,read,locks,prepare,start};
}

function telemetry(usedMah, extra = {}) {
  return {
    energy:{id:'QT-031',usedMah,capacityMah:550,soc:.70},
    batteryCurrentA:3,batteryVoltageV:11.4,batteryCellVoltages:[3.8,3.8,3.8],
    motorCmd:[0,0,0,0],...extra,
  };
}

test('Energy · все слоты и три размера АКБ согласованы с контрактом мастерской', () => {
  const packs = Object.values(createState().packs);
  assert.deepEqual(Object.keys(boards).sort(),['moth26','pyro','solovey','type-r','vader','void']);
  for (const [slot,board] of Object.entries(boards)) {
    const validate = build => validateFlightBuild(slot,packFlightBuild(build,'h8-'+slot));
    for (const variant of [0,1,2]) {
      const match = packs.find(p => p.k === slot && p.i === variant && !p.fault && p.temp < 43);
      assert.ok(match,slot+' '+variant);
      const {p,stock,prepare} = fixture(match.id);
      const before = structuredClone(stock), base = validate(stock);
      assert.ok(supports(slot,stock));
      const {build,energy} = prepare(), spec = validate(build);
      assert.equal(base.massG,board[3]);
      assert.equal(spec.massG,base.massG + p.offset);
      assert.equal(spec.dryG,base.dryG);
      assert.equal(spec.capacityMah,p.cap);
      assert.equal(spec.capacityMah,energy.wire.capacityMah);
      assert.equal(spec.cells,p.n);
      assert.equal(spec.cells,energy.wire.cells.length);
      assert.equal(energy.offset,p.offset);
      assert.deepEqual(stock,before);
    }
  }
});

test('Energy · обычный вылет сохраняет сборку, замена сторонней АКБ запрещена', () => {
  const {stock,prepare,store} = fixture();
  assert.equal(energyBuild(stock,{},store).build,stock);
  assert.ok(confirmEnergy(undefined,undefined));
  assert.equal(confirmEnergy(undefined,prepare().energy.wire),false);
  stock.real.bat = {cap:700};
  assert.equal(supports(stock.id,stock),false);
  assert.throws(prepare,/Изменилась АКБ/);
  delete stock.real.bat;
  stock.p[8] = 3;
  assert.equal(supports(stock.id,stock),false);
  assert.throws(prepare,/Изменилась АКБ/);
});

test('Energy · сверка снимка и повторная проверка перед блокировкой', async () => {
  const {prepare,store,locks,p,dispatch,save,read,id} = fixture();
  const {energy} = prepare();
  assert.ok(confirmEnergy(energy,structuredClone(energy.wire)));
  for (const mutate of [
    w => w.v++, w => w.id='QT-042', w => w.temp++, w => w.capacityMah++, w => w.cells.pop(),
    w => w.cells[1].z-=.01, w => w.cells[2].r++, w => w.cells[0].h-=.05,
  ]) {
    const other = structuredClone(energy.wire);
    mutate(other);
    assert.equal(confirmEnergy(energy,other),false);
  }
  for (const change of [() => dispatch.dirty=true, () => dispatch.token='reissued', () => p.temp++]) {
    dispatch.dirty = false;
    dispatch.token = energy.token;
    change();
    save();
    await assert.rejects(openEnergy(energy,store,locks),/Изменилась АКБ/);
    assert.equal(read().packs[id].lock,false);
  }
});

test('Energy · горячую АКБ нельзя запустить или заряжать, подключённую нельзя запустить', () => {
  const {id,db,p,prepare,save} = fixture('QT-032');
  assert.throws(prepare,/Изменилась АКБ/);
  const c = Object.assign(db.channels[0],{id,state:'run'});
  assert.match(problem(db,c),/Остудите/);
  const z = soc(p);
  assert.deepEqual(watts(db),[0,0]);
  tick(db,3);
  assert.equal(c.state,'pause');
  assert.equal(soc(p),z);
  p.temp = 24;
  save();
  assert.equal(problem(db,c),'');
  assert.throws(prepare,/Изменилась АКБ/);
  c.id = '';
  save();
  assert.equal(prepare().energy.wire.id,id);
});

test('Energy · второй клиент и восстановление не забирают занятую АКБ, без запуска нет полёта', async () => {
  const {id,p,prepare,store,locks,read} = fixture();
  const {energy} = prepare();
  const lease = await openEnergy(energy,store,locks);
  const active = read();
  assert.ok(active.packs[id].lock);
  assert.match(problem(active,{id}),/полёт/);
  assert.throws(prepare,/занята/);
  await assert.rejects(openEnergy(energy,store,locks),/занята/);
  await recoverEnergy(store,locks);
  assert.deepEqual(read(),active);
  assert.throws(() => lease.sample(telemetry(3,{energy:null}),.5),/расхода/);
  lease.sample(telemetry(0),.5);
  lease.flush();
  assert.equal(store.getItem(journal(id)),null);
  await Promise.all([lease.close(),lease.close()]);
  const db = read();
  assert.deepEqual(db.packs[id],p);
  assert.deepEqual([db.serial,db.events.length,db.flights.length],[0,0,0]);
});

test('Energy · один расход, минимум при сжатии графика и общая последовательность отчётов', async () => {
  const {start,read,id,p,dispatch,store} = fixture();
  const lease = await start();
  for (let i=1;i<=460;i++) {
    const dip = i === 6 ? {batteryCellVoltages:[3.8,3.8,3.1],batteryVoltageV:10.7,batteryCurrentA:12} : {};
    lease.sample(telemetry(i/10,dip),.25);
  }
  lease.sample(telemetry(45),.25);
  await Promise.all([lease.close(),lease.close()]);
  const db = read(), after = db.packs[id], [r] = db.flights;
  assert.equal(after.lock,false);
  assert.equal(store.getItem(journal(id)),null);
  assert.deepEqual([db.flights.length,db.events.length,after.count,after.used],[1,1,1,46]);
  near(after.cycles,p.cycles + 46/p.cap);
  for (const [i,c] of p.cells.entries()) near(after.cells[i].z,c.z - 46/(p.cap*c.h));
  assert.deepEqual([r.id,r.slot,r.n,db.events[0].seq,db.serial],[id,p.k,1,2,2]);
  assert.deepEqual(r.before,p);
  assert.deepEqual(r.snapshot,dispatch.energy.snapshot);
  assert.equal('token' in r,false);
  near(r.from,soc(p));
  near(r.to,soc(after));
  assert.deepEqual([r.low,r.peak,r.min,r.cell,r.at],[10.7,12,3.1,3,1.5]);
  assert.ok(r.data.length <= 360);
  assert.equal(r.data[r.tmin].b,3.1);
  assert.equal(r.data[r.tmin].t,r.at);
  await new Promise(resolve => setImmediate(resolve));
  const next = await start();
  next.sample(telemetry(4),.25);
  await next.close();
  const end = read();
  assert.deepEqual(end.flights.map(x=>x.n),[3,1]);
  assert.deepEqual(end.events.map(x=>x.seq),[4,2]);
  assert.equal(end.packs[id].used,50);
  await lease.close();
  assert.deepEqual(read(),end);
});

test('Energy · закрытие вкладки восстанавливает только последний журнал, ровно один раз', async () => {
  const {start,read,id,store} = fixture();
  const lease = await start();
  lease.sample(telemetry(5),.25);
  lease.sample(telemetry(8),.25);
  lease.flush();
  const fresh = mockLocks();
  await recoverEnergy(store,fresh);
  const after = read();
  assert.equal(after.packs[id].lock,false);
  assert.equal(after.packs[id].used,8);
  assert.equal(after.flights.length,1);
  assert.equal(store.getItem(journal(id)),null);
  await recoverEnergy(store,fresh);
  assert.deepEqual(read(),after);
});

test('Energy · прерывание до первой выборки снимает блокировку без списания', async () => {
  const {start,read,p,id,store} = fixture();
  await start();
  await recoverEnergy(store,mockLocks());
  const db = read();
  assert.deepEqual(db.packs[id],p);
  assert.equal(db.flights.length,0);
  assert.equal(db.events.length,0);
});

test('Energy · D36 требует диагностики, удар D41 блокирует заряд', async () => {
  for (const code of ['D36','D41']) {
    const {start,read,id,prepare} = fixture();
    const lease = await start();
    lease.sample(telemetry(2,{hangar:{issues:[{id:code}]}}),.25);
    await lease.close();
    const db = read();
    assert.equal(db.flights[0].damage,code);
    if (code === 'D36') assert.equal(db.packs[id].diag,true);
    else assert.match(problem(db,{id}),/D41/);
    assert.throws(prepare,/Изменилась АКБ/);
  }
});
