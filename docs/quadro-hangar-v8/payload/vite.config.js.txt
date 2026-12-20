import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { defineConfig } from 'vite';

// The menu and editor remain usable while the local controller is offline.
async function enableLocalFlight(server) {
  try {
    const link=pathToFileURL(join(server.config.root,'tools/quadro-pilot-fix/standalone.mjs'));
    await (await import(link.href)).connectExisting(server);
  } catch { console.warn('[QUADRO] Проверьте подключение профиля.'); }
  const bridge = pathToFileURL(join(server.config.root, 'tools/betaflight/bridge.mjs'));
  try {
    (await import(bridge.href)).attach(server);
  } catch (e) {
    console.warn('[QUADRO] SITL offline · npm run bf:setup (' + e.message + ')');
    server.middlewares.use('/__quadro_bf/status', (_req, res) => {
      res.writeHead(503, { 'Content-Type':'application/json', 'Cache-Control':'no-store' });
      res.end('{"ready":false,"busy":false}');
    });
  }
}

// relative base so the build works at any path (GitHub Pages serves this
// project at /hoarder-sams-fpv-drone-simulator/)
export default defineConfig({
  base: './',
  plugins: [{ name:'quadro-local-sitl', configureServer:enableLocalFlight, configurePreviewServer:enableLocalFlight }],
  build: {
    rollupOptions: {
      input: {
        game: fileURLToPath(new URL('./index.html', import.meta.url)),
        hangar: fileURLToPath(new URL('./quadro-hangar-v8.html', import.meta.url)),
        maps: fileURLToPath(new URL('./map-editor/index.html', import.meta.url)),
      },
    },
  },
});
