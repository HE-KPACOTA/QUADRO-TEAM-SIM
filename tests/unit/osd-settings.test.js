import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY, ids, normalize, load, save } from '../../src/osd/settings.js';

test('Три независимых профиля OSD содержат все 23 элемента', () => {
  const d = normalize();
  assert.equal(ids.length, 23);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(d.profiles.map(p => p.visible.timer2), [false,true,false]);
  assert.deepEqual(d.profiles.map(p => p.visible.speed), [true,true,false]);
  d.profiles[0].pos.speed[0] = 81;
  d.profiles[0].timers[0].alarm = 50;
  assert.equal(d.profiles[2].pos.speed[0],12);
  assert.equal(d.profiles[1].timers[0].alarm,0);
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(d))),d);
});

test('Некорректные данные OSD нормализуются без выхода за границы кадра', () => {
  const d = normalize({active:-1,profiles:[{
    pilot:'ABCDEFGHIJKLMNOPQRST',scale:900,font:'no',units:'xyz',enabled:'false',
    visible:{speed:0,alt:false},pos:{speed:[-8,120],alt:[null,Infinity]},
    timers:[{alarm:-100,prec:3,source:'fake'}],limits:{voltage:80,speed:-50,alt:NaN}
  }]});
  const p = d.profiles[0];
  assert.equal(d.active,0);
  assert.equal(p.pilot,'ABCDEFGHIJKLMNOP');
  assert.equal(p.scale,145);
  assert.equal(p.font,'fpv');
  assert.equal(p.units,'metric');
  assert.equal(p.enabled,true);
  assert.equal(p.visible.alt,false);
  assert.equal(p.visible.speed,true);
  assert.deepEqual(p.pos.speed,[0,100]);
  assert.deepEqual(p.pos.alt,[89,50]);
  assert.deepEqual(p.timers[0],{source:'flight',alarm:0,prec:0});
  assert.deepEqual(p.limits,{voltage:16.8,alt:120,speed:0});
});

test('Первый запуск и битый JSON оставляют HUD игры. Изменения в другом окне подхватываются при следующем запуске', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const db = new Map([['fpvsim.settings.v1','radio']]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>db.get(key)??null,setItem:(key,value)=>db.set(key,value),
  }});
  try {
    assert.equal(load(),null);
    db.set(KEY,'{');
    assert.equal(load(),null);
    db.set(KEY,'{"version":8,"profiles":[{},{},{}]}');
    assert.equal(load(),null);
    const next=normalize({active:2});
    assert.ok(save(next));
    next.profiles[2].pilot='CHANGED';
    assert.notEqual(load().profiles[2].pilot,'CHANGED');
    db.set(KEY,JSON.stringify(next));
    assert.equal(load().profiles[2].pilot,'CHANGED');
    assert.equal(db.get('fpvsim.settings.v1'),'radio');
  } finally {
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);
    else delete globalThis.localStorage;
  }
});
