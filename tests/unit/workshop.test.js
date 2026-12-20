import { test } from 'node:test';
import assert from 'node:assert/strict';
import { init, index, stats } from '../../src/workshop/data.js';
import { circuit, restoreGroup, solderWire, sync } from '../../src/workshop/net.js';
import { packFlightBuild, validateFlightBuild } from '../../src/workshop/contract.js';

function build(id = 'type-r') {
  const b = { ...init(id), layout:{fcYaw:0} };
  sync(b);
  return b;
}
const pack = b => JSON.parse(JSON.stringify(packFlightBuild(b, 'test-4')));
const launch = b => validateFlightBuild(b.id, pack(b));
function change(b, update) {
  const before = structuredClone(b);
  update(b);
  sync(b, before);
}

test('Мастерская · шесть профилей сохраняют класс, видео, массу и число ячеек', () => {
  for (const [id, mm, hd, massG, cells] of [
    ['type-r',200,false,800,6], ['void',200,true,800,6], ['pyro',130,true,120,3],
    ['moth26',75,true,60,1], ['vader',330,true,900,6], ['solovey',0,false,620,4],
  ]) {
    const b = build(id), spec = launch(b);
    assert.deepEqual([spec.mm,spec.hd,spec.massG,spec.cells], [mm,hd,massG,cells], id);
    assert.equal(stats(b).ok, true);
    for (const key of Object.keys(b.harness.lines)) {
      const broken = pack(b);
      delete broken.harness.lines[key];
      assert.throws(() => validateFlightBuild(id, broken), id+' '+key);
    }
  }
});

test('Пайка · конкретная ошибка блокирует старт, флаг готовности клиента не помогает', () => {
  const b = build();
  for (const [key, edit, code] of [
    ['rx.tx',{target:''},'open'], ['rx.tx',{target:'RX1'},'serial'],
    ['bat.plus',{target:'B-'},'polarity'], ['m2.c',{target:'M2A'},'phase'],
    ['rx.tx',{target:'5V'},'power'], ['stack.m1',{target:'S2'},'wrong'],
    ...['cold','burnt','bridge'].map(quality => ['rx.tx',{quality},quality]),
  ]) {
    const [group, id] = key.split('.');
    solderWire(b, group, id, edit);
    const s = stats(b), fault = s.circuit.issues[0];
    assert.deepEqual([s.ok,fault.code,fault.group,fault.id], [false,code,group,id]);
    const packet = { ...pack(b), ready:true, ok:true, issues:[] };
    assert.throws(() => validateFlightBuild(b.id, packet), code);
    restoreGroup(b, group);
    assert.equal(launch(b).id, b.id);
  }
});

test('Пайка · переназначение порта оставляет провод на старой площадке', () => {
  const b = build(), color = '#2c380b';
  solderWire(b,'rx','tx',{color,route:'left'});
  assert.equal(launch(b).massG,800);
  change(b, a => { a.ports.rx = 3; });
  assert.equal(circuit(b).issues[0].code,'serial');
  assert.equal(b.harness.lines['rx.tx'].target,'RX2');
  assert.throws(() => launch(b));
  restoreGroup(b,'rx');
  assert.deepEqual(pack(b).harness.lines['rx.tx'], {target:'RX3',color,route:'left',quality:'good'});
  assert.equal(launch(b).id,b.id);
  b.ports.rx = b.ports.vtx;
  restoreGroup(b,'rx');
  assert.equal(circuit(b).ok,true);
  assert.throws(() => launch(b));
});

test('Замена узлов · съёмная АКБ оставляет провода, моторы требуют 12 новых соединений', () => {
  const b = build();
  change(b, a => { a.p[index('bat')] = 2; });
  assert.equal(launch(b).capacityMah,1800);
  change(b, a => { a.p[index('motor')] = 1; });
  assert.equal(circuit(b).issues.length,12);
  assert.throws(() => launch(b));
  restoreGroup(b,null);
  assert.ok(launch(b).kv>1750);
});

test('Видео · смена только камеры не даёт взлететь, пара HDZero меняет профиль TYPE-R', () => {
  const b = build();
  change(b, a => { a.p[index('cam')] = 1; });
  restoreGroup(b,null);
  assert.equal(stats(b).mismatch,true);
  assert.throws(() => launch(b));
  change(b, a => { a.p[index('vtx')] = 1; });
  assert.equal(circuit(b).ok,false);
  restoreGroup(b,null);
  assert.equal(launch(b).hd,true);
});

test('Масса · обвесы, LED, STL и смена штатной АКБ на каталожную', () => {
  const b = build();
  b.trim.canopy = true;
  b.buildPrint = {mass:2, vertices:'local-only'};
  b.prints.push({mass:1});
  b.real.bat = {kind:'bat',cellsMin:6,cellsMax:6,cap:1400,mass:222};
  change(b, a => { a.led.type = 'arm'; });
  assert.throws(() => launch(b));
  restoreGroup(b,'led');
  assert.deepEqual(pack(b).prints,[2,1]);
  const s = launch(b);
  assert.equal(s.dryG, 230+3.4+4.6+2+1);
  assert.equal(s.massG,s.dryG+222);
  assert.equal(s.massG,stats(b).mass);
  assert.ok(s.thrustToWeight>0 && s.raceMin>0 && s.calmMin>0);
});

test('Мост · версия, профиль, комплектность и формат проводки проверяются повторно', () => {
  for (const corrupt of [
    p => p.version++, p => p.id = 'void', p => p.p[1] = -1,
    p => delete p.harness, p => p.harness.rev++, p => p.harness.lines['rx.extra'] = p.harness.lines['rx.tx'],
    p => p.harness.lines['rx.tx'].color = 'blue', p => p.harness.lines['rx.tx'].quality = 'unknown',
    p => p.harness.lines['rx.tx'].route = 'constructor', p => p.prints = [-2],
  ]) {
    const packet = pack(build());
    corrupt(packet);
    assert.throws(() => validateFlightBuild('type-r', packet), String(corrupt));
  }
});
