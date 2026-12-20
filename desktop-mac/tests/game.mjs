// Only this QA command starts Vite. Its own server, cache and player profile
// are temporary and do not depend on the player's normal Vite process.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../', import.meta.url));
await access(join(root, 'index.html'));
await access(join(root, 'src/main.js'));
const cacheDir = await mkdtemp(join(tmpdir(), 'quadro-vite-'));
let vite;
try {
  vite = await createServer({
    root, cacheDir, clearScreen:false,
    server:{ host:'127.0.0.1', port:5196, strictPort:false, open:false },
  });
  await vite.listen();
  const { port } = vite.httpServer.address();
  const url = 'http://127.0.0.1:' + port + '/';
  const smoke = fileURLToPath(new URL('smoke.cjs', import.meta.url));
  const child = spawn(process.execPath, [smoke, url], { stdio:'inherit' });
  const [code] = await once(child, 'exit');
  process.exitCode = code ?? 1;
} finally {
  await vite?.close();
  await rm(cacheDir, { recursive:true, force:true });
}
