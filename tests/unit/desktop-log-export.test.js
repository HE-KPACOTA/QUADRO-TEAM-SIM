import test from 'node:test';
import assert from 'node:assert/strict';

test('Desktop · журнал экспортирует ожидаемый CSV на экране профиля', async t => {
  const agent = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const doc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => {
    if (agent) Object.defineProperty(globalThis, 'navigator', agent);
    else delete globalThis.navigator;
    if (doc) Object.defineProperty(globalThis, 'document', doc);
    else delete globalThis.document;
  });
  const a = { click() { this.clicked = true; } };
  const nav = { userAgent: 'Windows NT 10.0 Electron/45.8.1 QuadroDesktop/1' };
  const page = { createElement: name => { assert.equal(name, 'a'); return a; } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: nav });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: page });
  let file;
  t.mock.method(URL, 'createObjectURL', blob => { file = blob; return 'blob:example'; });
  const { handle } = await import('../../src/pilot/logs.js');
  const pilot = { state: { flights: [{ at: 1, name: '=2+2', map: 'savok', splits: [142,214] }] } };
  t.mock.method(globalThis, 'setTimeout', fn => fn());
  await handle(pilot, 'logs.export');
  assert.equal(a.clicked, true);
  assert.match(a.download, /^QUADRO-flights-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.equal(file.type, 'text/csv;charset=utf-8');
  assert.match(await file.text(), /"'=2\+2";.*"Савок";.*"142\|214"/);
});
