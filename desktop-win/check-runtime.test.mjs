import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkImports } from './check-runtime.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const header = 'file format pei-x86-64\nMajorSubsystemVersion 10\n';
const base = header + 'DLL Name: KERNEL32.dll\n';
const check = (report, files=[]) => checkImports('probe.exe', report, new Set(files));

test('one x64 Inno installer accepts 19045 and later, preserving per-user upgrade path', () => {
  const script = read('./setup.iss');
  assert.match(script, /^MinVersion=10\.0\.19045\s*$/m);
  assert.match(script, /^AppId=\{\{04C0E098-7545-4AAB-9C18-66856E43FB09\}/m);
  assert.match(script, /^OutputBaseFilename=QUADRO-SIM-Setup-x64\s*$/m);
  assert.match(script, /^PrivilegesRequired=lowest\s*$/m);
  assert.match(script, /^ArchitecturesAllowed=x64compatible\s*$/m);
  assert.doesNotMatch(script, /^OnlyBelowVersion=/m);
});

test('reject incompatible PE, missing runtime, build-tools DLLs and dynamic MSVC CRT', () => {
  assert.deepEqual(check(base), ['kernel32.dll']);
  for (const bad of [base.replace('pei-x86-64','pei-i386'), header, base.replace('Version 10','Version 11')]) {
    assert.throws(() => check(bad), /PE header/);
  }
  for (const dll of ['VCRUNTIME140.dll','vcruntime140_1.dll','MSVCP140.dll','libwinpthread-1.dll','libgcc_s_seh-1.dll','libstdc++-6.dll']) {
    assert.throws(() => check(base + 'DLL Name: ' + dll), /development runtime/);
  }
  const betaflight = base + 'DLL Name: MSYS-2.0.DLL\n';
  assert.throws(() => check(betaflight), /Missing msys/);
  assert.deepEqual(check(betaflight, ['msys-2.0.dll']), ['kernel32.dll', 'msys-2.0.dll']);
  const system = 'api-ms-win-crt-math-l1-1-0.dll';
  assert.deepEqual(check(base + 'DLL Name: ' + system), ['kernel32.dll', system]);
});
