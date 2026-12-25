// Reject imports often hidden by build tools installed on Windows runners.
// MSYS2 binutils is a build-time dependency only. Never run the target PE here.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function checkImports(file, report, shipped) {
  const match = report.match(/MajorSubsystemVersion\s+(\d+)/i);
  const imports = Array.from(report.matchAll(/DLL Name:\s*([^\s]+)/gi), m => m[1].toLowerCase());
  if (!/file format pei-x86-64\b/.test(report) || !match || Number(match[1]) > 10 || !imports.length) {
    throw Error('Expected x64 Windows 10 compatible PE header for ' + file);
  }
  for (const dep of imports) {
    if (/^(vcruntime\d|msvcp\d|concrt\d|libwinpthread-|libgcc_s[_-]|libstdc\+\+-)/.test(dep)) {
      throw Error(file + ' requires a development runtime: ' + dep);
    }
    if (dep.startsWith('msys-') && !shipped.has(dep)) throw Error('Missing ' + dep);
  }
  return imports;
}

export async function inspect(dir, objdump) {
  const bin = join(dir, 'resources', 'quadro-runtime', 'native', 'bin');
  const files = readdirSync(bin).filter(f => /\.(exe|dll)$/i.test(f));
  const shipped = new Set(files.map(x => x.toLowerCase()));
  for (const f of ['ofs-sim.exe', 'betaflight_sitl.exe', 'am32-sitl.exe', 'msys-2.0.dll', 'msys-gcc_s-seh-1.dll']) {
    if (!shipped.has(f)) throw Error('Native package missing ' + f);
  }
  const check = async (base, file) => {
    // Large Electron symbol tables may produce over 180 MB. Read incrementally.
    const child = spawn(objdump, ['-p', join(base, file)], {
      windowsHide:true, env:{...process.env, LC_ALL:'C'}, stdio:['ignore','pipe','inherit'],
    });
    let report = '', tail = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      const block = tail + chunk;
      const end = block.lastIndexOf('\n') + 1;
      const matches = block.slice(0, end).match(/file format [^\r\n]+|MajorSubsystemVersion[^\r\n]+|DLL Name:[^\r\n]+/gi);
      if (matches) report += matches.join('\n') + '\n';
      tail = block.slice(end);
    });
    await new Promise((ok, fail) => {
      child.once('error', fail);
      child.once('close', code => code === 0 ? ok() : fail(Error('objdump failed for ' + file)));
    });
    checkImports(file, report, shipped);
    console.log('Windows x64 PE imports OK: ' + file);
  };
  await check(dir, 'QUADRO-SIM.exe');
  for (const file of files) await check(bin, file);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error('Expected Windows app folder');
  const root = process.env.QUADRO_MSYS_ROOT || 'C:\\msys64';
  await inspect(resolve(process.argv[2]), join(root, 'ucrt64', 'bin', 'objdump.exe'));
}
