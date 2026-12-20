import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { messages, normalizeLanguage, warningText } from '../../src/i18n/index.js';

test('Словари полны и содержат все статические ключи HTML', () => {
  const keys = Object.keys(messages.ru).sort();
  for (const [code, dict] of Object.entries(messages)) {
    assert.deepEqual(Object.keys(dict).sort(), keys, code);
    for (const key of keys) assert.ok(dict[key]?.trim(), code + '.' + key);
  }
  for (const name of ['index.html', 'src/ui/preflight.html']) {
    const source = readFileSync(name, 'utf8');
    for (const [, key] of source.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)) {
      assert.ok(keys.includes(key), name + ' → ' + key);
    }
  }
});

test('Поддерживаются ru, be, en. При неверном значении используется ru', () => {
  for (const lang of ['ru', 'be', 'en']) assert.equal(normalizeLanguage(lang), lang);
  for (const invalid of ['', null, undefined, 'by', 'ua', 'toString', '__proto__', ['be']]) {
    assert.equal(normalizeLanguage(invalid), 'ru');
  }
  assert.equal(warningText('THROTTLE HIGH'), 'СБРОСЬ ГАЗ');
  assert.equal(warningText('RESET FIRST (R)'), 'СНАЧАЛА НАЖМИ R');
  assert.equal(warningText(''), '');
});
