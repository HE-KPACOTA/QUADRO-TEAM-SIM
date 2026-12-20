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
