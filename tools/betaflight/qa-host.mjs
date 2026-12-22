// The browser suite must not use a pilot's EEPROM, MSP state or Blackbox logs.
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { preview } from 'vite';
import { assertInstalled } from './paths.mjs';

const source = assertInstalled();
await mkdir(source.root, { recursive:true, mode:0o700 });
const temp = await mkdtemp(join(source.root, '.qa-'));
process.env.QUADRO_BF_HOME = temp;
let vite, stopping = false;
async function close() {
  if (stopping) return;
  stopping = true;
  let free = true;
  if (vite) {
    for (let i=0; i<120; i++) {
      const response = await fetch('http://127.0.0.1:4173/__quadro_bf/status',
        { signal: AbortSignal.timeout(2000) }).catch(() => null);
      free = !response?.ok || !(await response.json()).busy;
      if (free) break;
      await sleep(100);
    }
    await vite.close();
  }
  if (free) await rm(temp, {recursive:true,force:true});
  else console.warn('SITL is still using the test profile at', temp);
}
try {
  process.env.QUADRO_BF_RUNTIME = source.runtime;
  assertInstalled();
  vite = await preview({ preview:{host:'127.0.0.1',port:4173,strictPort:true,open:false} });
  const result = await fetch('http://127.0.0.1:4173/__quadro_bf/status');
  if (!result.ok || !(await result.json()).ready) throw new Error('Run npm run bf:setup to prepare the local bridge');
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, close);
} catch (error) {
  await close();
  throw error;
}
