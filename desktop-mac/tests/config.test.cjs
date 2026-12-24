'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const {
  DEFAULT_URL, readServer, configPath, parseURL, allowed, allowExport, shortcut,
} = require('../app/config.cjs');

test('Профиль создаётся один раз. Ошибка JSON сохраняет правки', t => {
  const temp = fs.mkdtempSync(join(tmpdir(), 'quadro-'));
  t.after(() => fs.rmSync(temp, { recursive:true, force:true }));
  assert.equal(readServer(temp), DEFAULT_URL);
  const file = configPath(temp);
  fs.writeFileSync(file, '{"url":"http://127.0.0.1:3100/"}');
  assert.equal(readServer(temp), 'http://127.0.0.1:3100/');
  fs.writeFileSync(file, '{');
  assert.throws(() => readServer(temp));
  assert.equal(fs.readFileSync(file, 'utf8'), '{');
});
test('Разрешены loopback и HTTPS', () => {
  assert.equal(parseURL('http://localhost:5173'), DEFAULT_URL);
  assert.equal(parseURL('http://[::1]:5173'), 'http://[::1]:5173/');
  assert.equal(parseURL('https://sim.example/game/'), 'https://sim.example/game/');
});
test('Небезопасный адрес отклоняется', () => {
  for (const url of [null, 3, '', 'file:///etc/hosts','javascript:alert(1)','http://localhost.attacker.test/',
    'http://localhost:0/', 'http://192.168.1.1/', 'https://admin:x@example.org', 'http://localhost:5173/?token=x',
    'http://localhost:5173/#frag', 'http://user@localhost/', 'data:text/plain,test']) {
    assert.throws(() => parseURL(url));
  }
});
test('Игра, редактор и Vite HMR остаются на одном сервере', () => {
  const origin = new URL(DEFAULT_URL).origin;
  assert.ok(allowed(DEFAULT_URL + 'map-editor/index.html', origin));
  assert.ok(allowed('ws://localhost:5173/?token=dev', origin, true));
  assert.equal(allowed('ws://localhost:5173/', origin), false);
  for (const url of ['http://localhost:5174/', 'http://127.0.0.1:5173/', 'https://localhost:5173/',
    'http://localhost:5173@example.org/', 'file:///sample', 'blob:' + DEFAULT_URL + '123', 'bad']) {
    assert.equal(allowed(url, origin), false);
  }
});
test('Экспорт только карты редактора в JSON', () => {
  const args = ['http://localhost:5173', DEFAULT_URL+'map-editor/index.html', 'blob:'+DEFAULT_URL+'abc', 'Моя трасса.quadro.json', 'application/json'];
  assert.equal(allowExport(...args), true);
  for (const [i, value] of [[1,'https://evil.example/'],[2,'blob:https://example.org/a'],[2,DEFAULT_URL+'a'],[3,'../test.quadro.json'],[3,'test.dmg'],[4,'text/html']]) {
    const changed = args.slice();
    changed[i] = value;
    assert.equal(allowExport(...changed), false);
  }
});
test('Сочетание для экрана отдельно от игровых F, Esc и пробела', () => {
  const full = { type:'keyDown', code:'KeyF', meta:true, control:true };
  assert.equal(shortcut(full), 'fullscreen');
  assert.equal(shortcut({ ...full, type:'keyUp' }), '');
  assert.equal(shortcut({ ...full, meta:false }), '');
  assert.equal(shortcut({ type:'keyDown', code:'KeyQ', meta:true }), 'quit');
  for (const code of ['Escape', 'Space', 'KeyF', 'KeyS', 'KeyD', 'KeyO', 'KeyZ', 'KeyY']) {
    assert.equal(shortcut({ type:'keyDown', code }), '');
    assert.equal(shortcut({ type:'keyDown', code, meta:true }), '');
  }
});
test('Комплект иконки включает 16–1024 пикселей', () => {
  const data = fs.readFileSync(join(__dirname, '../assets/QUADRO.icns'));
  assert.equal(data.toString('ascii', 0, 4), 'icns');
  assert.equal(data.readUInt32BE(4), data.length);
  const sizes = new Set();
  for (let i=8; i < data.length;) {
    const len = data.readUInt32BE(i+4);
    assert.ok(len > 28 && i+len <= data.length);
    assert.equal(data.toString('ascii',i+9,i+12), 'PNG');
    const size = data.readUInt32BE(i+24);
    assert.equal(size, data.readUInt32BE(i+28));
    sizes.add(size);
    i += len;
  }
  assert.deepEqual([...sizes], [16,32,64,128,256,512,1024]);
});

test('Ангар PRO · только активный локальный стенд, системный Betaflight App и точное копирование', async () => {
  const { benchAction } = require('../app/bench.cjs');
  const origin='http://127.0.0.1:5187';
  const address='ws://127.0.0.1:57801';
  const calls=[];
  const opts={
    origin, address, action:'open', source:()=>origin+'/quadro-hangar-v8.html',
    open:uri=>calls.push(uri), copy:value=>calls.push(value),
    request:async(url, init)=>{
      assert.equal(url,origin+'/__quadro_bf/status');
      assert.equal(init.redirect,'error');
      assert.equal(init.cache,'no-store');
      return Response.json({ready:true,benchProtocol:1,benchUrl:address});
    },
  };
  assert.ok(await benchAction(opts));
  assert.ok(await benchAction({...opts,action:'copy'}));
  assert.deepEqual(calls, ['https://app.betaflight.com/?connect=ws%3A%2F%2F127.0.0.1%3A57801',address]);
  for (const bad of [null,12,'https://app.betaflight.com/','ws://localhost:57801','ws://127.0.0.1:80',
    'ws://127.0.0.1:1023','ws://127.0.0.1:65536','ws://127.0.0.1:01234',address+'/path',address+'?x',
    address+'\n',address+'#port',address+'@example.com:5678']) {
    let count=0;
    assert.equal(await benchAction({...opts,address:bad,request:()=>count++}),false);
    assert.equal(count,0);
  }
  let checks=0;
  for (const change of [{action:'shell'}, {origin:'https://example.com',source:()=> 'https://example.com/quadro-hangar-v8.html'},
    {source:()=>origin+'/'}, {source:()=>origin+'/map-editor/index.html'},
    {source:()=>checks++?null:opts.source()}, {address:'ws://127.0.0.1:57802'},
    {request:()=>Response.json({ready:true,benchUrl:address})},
    {request:()=>Response.json({ready:false,benchProtocol:1,benchUrl:address})},
    {request:()=>Promise.reject(Error('offline'))}, {open:()=>Promise.reject(Error('blocked'))}]) {
    assert.equal(await benchAction({...opts,...change}),false);
  }
  assert.equal(calls.length,2);
});
