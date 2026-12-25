import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceGitArgs } from '../../tools/betaflight/paths.mjs';
import { buildAM32, firmwareHeaders } from '../../tools/betaflight/drive-am32-build.mjs';

function temporary(t) {
  const path = mkdtempSync(join(tmpdir(), 'quadro eol-'));
  t.after(() => rmSync(path, {recursive: true, force: true, maxRetries: 3}));
  return path;
}

test('Drive Lab · Git text=auto preserves pinned LF even on a CRLF host', t => {
  const cwd = temporary(t);
  const env = {...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL:join(cwd, 'empty.cfg'),
    GIT_ATTR_NOSYSTEM:'1'};
  for (const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_CONFIG_COUNT','GIT_CONFIG_PARAMETERS'])
    delete env[k];
  const git = (...args) => execFileSync('git', args, {cwd, env, windowsHide:true, stdio:'pipe'});
  const src = 'sitl_main.c';
  const lf = 'int main(void) {\n  return 0;\n}\n';
  const binary = Buffer.from([0, 0x80, 10, 13, 10, 0xff]);
  git('init','--quiet');
  git('config','core.autocrlf','false');
  git('config','core.eol','crlf');
  writeFileSync(join(cwd,'.gitattributes'), '* text=auto\n*.cmd text eol=crlf\n');
  writeFileSync(join(cwd,src), lf);
  writeFileSync(join(cwd,'data.bin'), binary);
  writeFileSync(join(cwd,'setup.cmd'), 'exit 0\n');
  git('add','.gitattributes',src,'data.bin','setup.cmd');
  const checkout = args => {
    for (const f of [src, 'data.bin', 'setup.cmd']) rmSync(join(cwd,f));
    git(...args);
    assert.deepEqual(readFileSync(join(cwd,'data.bin')), binary);
    assert.equal(readFileSync(join(cwd,'setup.cmd'),'utf8'), 'exit 0\r\n');
    return readFileSync(join(cwd,src),'utf8');
  };
  const restore = ['checkout','--',src,'data.bin','setup.cmd'];
  assert.equal(checkout(['-c','core.autocrlf=false', ...restore]), lf.replaceAll('\n','\r\n'));
  for (const pref of ['false','true','input']) {
    git('config','core.autocrlf',pref);
    assert.equal(checkout(sourceGitArgs(...restore)), lf);
    assert.equal(git('config','core.autocrlf').toString().trim(),pref);
    assert.equal(git('config','core.eol').toString().trim(),'crlf');
  }
});

test('Drive Lab · rejects unexpected AM32 bytes before compiling', t => {
  const source = temporary(t);
  const dir = join(source,'Mcu','SITL','Src');
  mkdirSync(dir, {recursive:true});
  for (const ending of ['\n','\r\n']) {
    writeFileSync(join(dir,'sitl_main.c'), 'altered' + ending);
    assert.throws(() => buildAM32({source,output:join(source,'unused')}), error =>
      /sitl_main\.c.*SHA-256 [a-f0-9]{64}.*e6eb3eb5/.test(error.message) &&
      error.message.includes('CRLF') === (ending === '\r\n'));
  }
});

test('Drive Lab · quoted AM32 headers cannot shadow <io.h> or <signal.h>', t => {
  const cwd = temporary(t);
  const cc = process.platform === 'win32'
    ? join(process.env.QUADRO_MSYS_ROOT || 'C:\\msys64','ucrt64','bin','gcc.exe') : 'cc';
  const env = {...process.env};
  if (process.platform === 'win32') {
    for (const key of Object.keys(env)) if (key.toLowerCase() === 'path') delete env[key];
    env.PATH = join(cc,'..') + ';' + (process.env.PATH || process.env.Path || '');
  }
  mkdirSync(join(cwd,'system'));
  for (const [dir,file] of [['Mcu/SITL/Inc','io.h'], ['Inc','signal.h']]) {
    // Lowercase on purpose: reproduce the Windows collision even on Linux.
    mkdirSync(join(cwd,dir),{recursive:true});
    writeFileSync(join(cwd,dir,file),'FIRMWARE_HEADER\n');
    writeFileSync(join(cwd,'system',file),'RUNTIME_HEADER\n');
    const input = '#include "' + file + '"\n#include <' + file + '>\n';
    const out = execFileSync(cc, [...firmwareHeaders,'-I','system','-E','-P','-x','c','-'],
      {cwd,env,input,encoding:'utf8',windowsHide:true,timeout:30000});
    assert.deepEqual(out.trim().split(/\s+/),['FIRMWARE_HEADER','RUNTIME_HEADER']);
  }
});
