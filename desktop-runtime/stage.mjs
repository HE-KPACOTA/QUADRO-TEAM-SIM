// Run on the target OS, after npm ci, bf:setup and npm run build.
// The output belongs in an ordinary extraResources directory outside any asar.
import { chmodSync, cpSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertInstalled, dllDigests } from '../tools/betaflight/paths.mjs';
import { verifyMaps } from './verify-maps.mjs';
import { assets } from './static.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const bf = 'tools/betaflight/';
const client = join(root,'dist');

function copy(source, target, exclude = () => false) {
  mkdirSync(dirname(target), {recursive:true});
  cpSync(source, target, {
    recursive:true, force:false, errorOnExist:true,
    filter(file) {
      if (exclude(basename(file))) return false;
      const st = lstatSync(file);
      if (!st.isFile() && !st.isDirectory()) throw Error('Unsupported runtime file: ' + file);
      return true;
    },
  });
}

// Use the parser already installed by the locked Vite toolchain to trace
// static and dynamic ESM imports. Keep modules at their original paths so
// import.meta.url, native data paths and the workshop validator stay intact.
async function bridgeSources() {
  const { build } = createRequire(import.meta.resolve('vite'))('esbuild');
  const result = await build({
    absWorkingDir:root, entryPoints:[bf+'bridge.mjs'], target:'node22',
    bundle:true, platform:'node', format:'esm', packages:'external', metafile:true, write:false,
  });
  const files = Object.keys(result.metafile.inputs);
  if (!files.includes('src/workshop/contract.js') || files.some(f =>
    !/^(?:src|tools\/betaflight)\/[\w./-]+\.m?js$/.test(f) || f.includes('..'))) {
    throw Error('Inspect changed desktop dependencies');
  }
  return files;
}

export async function stage(destination, { dist = client, native = assertInstalled() } = {}) {
  if (!destination || !isAbsolute(destination)) throw Error('Expected absolute runtime target');
  const out = resolve(destination);
  for (const dir of [dist, native.runtime, join(root,'tools'), join(root,'src'), join(root,'node_modules')]) {
    const rel = relative(dir,out);
    if (!isAbsolute(rel) && !rel.startsWith('..')) throw Error('Runtime target must be separate');
  }
  const sources = await bridgeSources();
  const files = assets(dist);
  mkdirSync(out, { recursive:true });
  if (!lstatSync(out).isDirectory() || readdirSync(out).length) throw Error('Runtime target must be an empty directory');
  writeFileSync(join(out,'package.json'), '{"type":"module","private":true}\n', {flag:'wx'});
  for (const [file, info] of files) copy(info.path, join(out,'dist',file.slice(1)));
  verifyMaps(join(out,'dist'));

  for (const path of [
    ...sources, 'desktop-runtime/worker.mjs','desktop-runtime/static.mjs','tools/firstvds-client/relay.mjs',
    'node_modules/three/package.json', 'node_modules/three/LICENSE',
    'node_modules/three/build/three.module.js','node_modules/three/build/three.core.js',
  ]) copy(join(root,path),join(out,path));

  // The bridge package has production dependencies only. Exclude command
  // shims, TS metadata and tests. Preserve library data files and notices.
  copy(join(root,bf,'node_modules'), join(out,bf,'node_modules'), name =>
    ['.bin','.package-lock.json','@types','undici-types','test','tests'].includes(name) ||
      /\.(?:map|ts)$/.test(name));
  for (const name of ['inter-OFL.txt','oswald-OFL.txt','montserrat-OFL.txt']) {
    copy(join(root,'src/pro/fonts',name),join(out,'notices',name));
  }

  const target = join(out,'native');
  const windows = process.platform === 'win32';
  for (const path of [
    'installed.json', 'LICENSE-Betaflight', 'LICENSE-AM32',
    'bin/'+basename(native.am32), ...(!windows ? ['bin/drive-port'] : []), 'ofs/LICENSE', 'ofs/proto/ofs/v1/sim.proto',
    'ofs/library', 'ofs/godot/ui/osd_font.png', 'ofs/godot/ui/OSD_FONT_LICENSE.md',
    'bin/'+basename(native.sim), 'bin/'+basename(native.sitl),
    ...(windows ? ['MSYS2-NOTICES', ...Object.keys(dllDigests(dirname(native.sitl))).map(name => 'bin/'+name)] : []),
  ]) copy(join(native.runtime,path),join(target,path));

  // bf:setup keeps private native builds mode 0700. A shared, signed .app
  // can be installed by a different user, and the bundle may be read-only.
  if (!windows) for (const file of [native.sim,native.sitl,native.am32,native.drivePort]) {
    chmodSync(join(target,'bin',basename(file)),0o755);
  }
  // Fail packaging before signing if a dependency or native file is absent.
  const link = path => pathToFileURL(join(out,path)).href;
  await import(link(bf+'bridge.mjs'));
  const api = await import(link(bf+'paths.mjs'));
  api.assertInstalled({
    ...native, runtime:target, ...api.executables(target),
    proto:join(target,'ofs/proto/ofs/v1/sim.proto'), manifest:join(target,'installed.json'),
  });
  console.log('QUADRO desktop · ' + files.size + ' assets · ' + sources.length + ' bridge modules');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) throw Error('node desktop-runtime/stage.mjs <ABS_DIR>');
  await stage(process.argv[2]);
}
