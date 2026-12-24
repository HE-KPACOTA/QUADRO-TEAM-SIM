import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { preview } from 'vite';
import { createRelay, local, parseOrigin } from './relay.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const host = '127.0.0.1';

export function options(args) {
  const [address, flag, value] = args;
  const port = args.length === 1 ? 5187 : Number(value);
  if (!(args.length === 1 || (args.length === 3 && flag === '--port' && String(port) === value)) ||
      !Number.isInteger(port) || port < 5187 || port > 5199) {
    throw Error('Запуск из корня игры — npm run play:online -- https://sim.example.org [--port 5187..5199]');
  }
  return { origin:parseOrigin(address), port };
}

// Cookies cross ports, localStorage and IndexedDB do not. Keep each browser
// origin tied to one HTTPS server across restarts without touching saved data.
export function bindPort({ origin, port }, home = homedir()) {
  const dir = join(home, '.quadro-sim', 'firstvds');
  mkdirSync(dir, { recursive:true, mode:0o700 });
  const file = join(dir, port + '.origin');
  try {
    writeFileSync(file, origin + '\n', { flag:'wx', mode:0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const info = lstatSync(file);
    if (!info.isFile() || info.nlink !== 1 || info.size > 1024 || readFileSync(file, 'utf8') !== origin + '\n') {
      throw Error('Порт ' + port + ' закреплён за другим сервером или файл привязки повреждён. Выберите другой --port от 5187 до 5199.');
    }
  }
}

async function start(args) {
  const config = options(args);
  const { origin, port } = config;
  if (!lstatSync(join(root, 'dist/index.html'), { throwIfNoEntry:false })?.isFile()) {
    throw Error('Сначала соберите локальную игру командой npm run build.');
  }
  let attach;
  try { ({ attach } = await import('../betaflight/bridge.mjs')); }
  catch { throw Error('Не удалось загрузить локальный Betaflight. В корне игры выполните npm run bf:setup.'); }
  bindPort(config);
  // Deliberately skip vite.config.js and discovery of any local social service.
  await preview({
    root, configFile:false, envFile:false, appType:'mpa',
    preview:{ host, port, strictPort:true, open:false, cors:false, proxy:undefined },
    plugins:[{
      name:'quadro-local-flight-online-profiles',
      configurePreviewServer(server) {
        const http = server.httpServer;
        http.requestTimeout = 20000;
        http.headersTimeout = 10000;
        server.middlewares.use(createRelay(origin, port));
        http.on('upgrade', (req, socket) => {
          if (['/__quadro_bf/flight','/__quadro_bf/bench','/__quadro_bf/drive'].includes(req.url) && local(req) &&
              req.headers.origin === 'http://' + host + ':' + port) return;
          req.url = ''; // Do not dispatch a rejected upgrade to the SITL bridge.
          socket.destroy();
        });
        attach(server);
      },
    }],
  });
  console.log('Игра и Betaflight на этом компьютере — http://' + host + ':' + port +
    '/\nПрофили — ' + origin + '\nОстановка — Ctrl+C.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start(process.argv.slice(2)).catch(error => {
    console.error('[QUADRO]', error.message);
    process.exitCode = 1;
  });
}
