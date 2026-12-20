// Optional, explicit one-time local asset import. No network request from the game.
// Run before Vite starts, then rebuild. Existing custom fonts are never replaced.
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, readFile, writeFile, rm, link } from 'node:fs/promises';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
const file = fileURLToPath(new URL('../../src/betaflight/BTFL_000.bmp', import.meta.url));
const origin = 'https://raw.githubusercontent.com/hd-zero/hdzero-osd-font-library/main/BTFL/BTFL_SNEAKY_FPV_Default_V1.0.0.bmp';
const digest = '82ba861485e55498e1b018fccc248cc71623cd4c6c09fbebeb67d69ab91e09bb';
const valid = bytes => bytes.length === 1327160 && createHash('sha256').update(bytes).digest('hex') === digest;

async function install(mode) {
  if (!['--install', '--check', '--remove-stock'].includes(mode)) throw new Error('Use --install, --check or --remove-stock');
  const current = await lstat(file).catch(e => { if (e.code !== 'ENOENT') throw e; });
  if (current) {
    if (!current.isFile()) throw new Error('Expected regular file BTFL_000.bmp');
    if (current.size !== 1327160 || !valid(await readFile(file))) {
      console.log('CUSTOM · BTFL_000.bmp left untouched. Check the in-game font before play.');
      return;
    }
    if (mode === '--remove-stock') {
      await rm(file);
      console.log('Removed stock BTFL_000.bmp');
    } else console.log('OK · HDZero BTFL Sneaky FPV Default 1.0.0');
    return;
  }
  if (mode !== '--install') return console.log('Built-in HD font · no external file');
  const tmp = file + '.' + randomUUID();
  try {
    const { stdout } = await promisify(execFile)('curl', [
      '-q', '--fail', '--silent', '--show-error', '--proto', '=https',
      '--max-time', '30', '--max-filesize', '1327160', origin,
    ], { encoding:'buffer', maxBuffer:1400000, timeout:35000 });
    if (!valid(stdout)) throw new Error('Unexpected upstream font. Check its release and SHA-256.');
    await writeFile(tmp, stdout, { flag:'wx', mode:0o600 });
    await link(tmp, file);
    console.log('OK · HDZero BTFL Sneaky FPV Default 1.0.0 verified and installed locally');
  } finally { await rm(tmp, {force:true}); }
}
install(process.argv[2]).catch(e => {
  console.error('HDZero font · ' + e.message);
  process.exitCode = 1;
});
