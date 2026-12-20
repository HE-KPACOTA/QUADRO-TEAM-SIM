// Проверяет собранное или уже запущенное меню. Не подключается к полётной сессии.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, access, readFile, lstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';

const starts = { field:'Штрафная', corner:'Угловой флаг', plaza:'У входа', balcony:'Балкон ложи' };

async function target(args) {
  if (!args.length) return null;
  if (args.length===1 && args[0]==='--client') {
    const config = join(homedir(), 'Library', 'Application Support', 'QUADRO.TEAM SIM', 'server.json');
    let address = 'http://localhost:5173/';
    try {
      const info = await lstat(config);
      assert.ok(info.isFile() && info.size<=8192, 'Проверьте файл server.json клиента.');
      address = JSON.parse(await readFile(config,'utf8')).url;
      assert.ok(typeof address==='string', 'В server.json отсутствует поле url.');
      console.log('Адрес из server.json клиента macOS');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      console.log('server.json не найден. Проверяю стандартный адрес клиента.');
    }
    return target(['--live',address]);
  }
  if (args.length !== 2 || args[0] !== '--live')
    throw new Error('Выполните node docs/quadro-luz-fix/verify.mjs [--client | --live http://localhost:5173]');
  assert.ok(/^https?:\/\//i.test(args[1]) && !/[\s\\?#]/u.test(args[1]),'Проверьте адрес сервера.');
  const url = new URL(args[1]);
  if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname) || url.port==='0' ||
      url.username || url.password || url.search || url.hash)
    throw new Error('Проверке нужен локальный адрес игры без пароля и параметров. Удалённый сервер не затронут.');
  return url;
}

async function inspect(browser, url, directory, viewport) {
  const size = viewport.width + 'x' + viewport.height;
  const context = await browser.newContext({
    viewport, locale:'ru-RU', serviceWorkers:'block',
    storageState:{cookies:[], origins:[{origin:url.origin, localStorage:[
      {name:'quadro.intro.enabled.v1', value:'0'},
      {name:'fpvsim.settings.v1', value:JSON.stringify({language:'ru', audio:false})},
    ]}]},
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.setDefaultTimeout(12000);
  const el = key => page.locator('#qf-' + key);
  try {
    await page.route('**/*', route => {
      const request = new URL(route.request().url());
      return request.origin === url.origin || ['data:','blob:'].includes(request.protocol)
        ? route.continue() : route.abort();
    });
    const result = await page.goto(url.href, {waitUntil:'domcontentloaded',timeout:30000});
    assert.ok(result?.ok() && new URL(page.url()).origin === url.origin, 'Локальная страница игры недоступна.');
    await page.locator('#btn-start').click();
    await expect(el('dialog')).toBeVisible();
    await expect(el('luzhniki'), 'В меню должна быть ровно одна кнопка «Лужники»').toHaveCount(1);
    await expect(el('luzhniki')).toHaveText('Лужники');
    await expect(el('luzhniki')).toBeVisible();
    await expect(el('luzhniki')).toBeInViewport({ratio:0.99});
    await el('luzhniki').click();
    await expect(el('luzhniki')).toHaveAttribute('aria-pressed','true');
    await expect(el('name')).toHaveText('Лужники');
    await expect(el('free')).toHaveAttribute('aria-pressed','true');
    await expect(el('race')).toBeDisabled();
    await expect(el('point')).toBeHidden();
    await expect(el('pad')).toBeVisible();
    await expect(el('pad').locator('option')).toHaveCount(4);
    await expect(el('city-image')).toBeVisible();
    const images = new Set();
    for (const [value, label] of Object.entries(starts)) {
      await el('pad').selectOption(value);
      await expect(el('pad')).toHaveValue(value);
      await expect(el('pad').locator('option:checked')).toHaveText(label);
      // Сравниваем содержимое декодированных кадров, даже если у них разные URL.
      images.add(await el('city-image').evaluate(async image => {
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw new Error('Пустое превью стадиона');
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 24;
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL();
      }));
    }
    assert.equal(images.size, 4, 'У каждого места старта должно быть отдельное превью.');
    await el('savok').click();
    await expect(el('point')).toBeVisible();
    await expect(el('pad')).toBeHidden();
    await el('luzhniki').click();
    await expect(el('name')).toHaveText('Лужники');
    await expect(el('pad')).toHaveValue('balcony');
    await el('city-image').evaluate(img => img.decode());
    assert.equal(await page.evaluate(() => typeof window.__sim), 'undefined', 'Неожиданный запуск полёта.');
    assert.deepEqual(errors, [], 'Ошибки страницы ' + errors.join(', '));
    await page.screenshot({path:join(directory, size + '.png'), animations:'disabled'});
    console.log('✓ ' + size + ' · Лужники · 4 старта, 4 превью · возврат с карты «Савок»');
  } catch (error) {
    await page.screenshot({path:join(directory, size + '-error.png'), timeout:4000}).catch(() => {});
    throw new Error(size + ' · ' + error.message + (errors.length ? '\n' + errors.join('\n') : ''));
  } finally {
    await context.close();
  }
}

async function main() {
  let url = await target(process.argv.slice(2)), vite, browser;
  await access('src/main.js');
  const output = join(process.cwd(), 'qa-artifacts');
  await mkdir(output, {recursive:true});
  const directory = await mkdtemp(join(output, (url ? 'luzhniki-live-' : 'luzhniki-dist-')));
  console.log('Снимки меню · ' + directory);
  try {
    if (!url) {
      await access('dist/index.html').catch(() => { throw new Error('Сначала выполните npm run build.'); });
      vite = await preview({
        root:process.cwd(), build:{outDir:'dist'},
        preview:{host:'127.0.0.1', port:0, strictPort:true, open:false},
      });
      url = new URL('http://127.0.0.1:' + vite.httpServer.address().port + '/');
    }
    console.log('Проверка меню · ' + url.href);
    browser = await chromium.launch({executablePath:process.env.FPV_CHROMIUM_PATH || undefined});
    for (const viewport of [{width:1366,height:768}, {width:375,height:812}]) {
      await inspect(browser, url, directory, viewport);
    }
  } finally {
    try { await browser?.close(); } finally { await vite?.close(); }
  }
}

main().catch(error => {
  console.error('Проверка меню не пройдена. ' + error.message);
  if (/executable|playwright install/i.test(error.message))
    console.error('Выполните npm run qa:install или задайте FPV_CHROMIUM_PATH.');
  process.exitCode = 1;
});
