// Проверяет собранное или уже запущенное меню. Не подключается к полётной сессии.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, access, readFile, lstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';

import { sitesFor } from '../../src/flight/raceSites.js';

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
    throw new Error('Выполните node docs/quadro-stadium-races/verify.mjs [--client | --live http://localhost:5173]');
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

    for (const [type,pad,normal,count] of [['luzhniki','pad','field',4],['savok','point','bash',9]]) {
      const expected = sitesFor(type);
      const select = el(pad);
      await el(type).click();
      await expect(select).toBeVisible();
      await expect(select.locator('option[value^="race:"]')).toHaveCount(12);
      await expect(select.locator('option:not([value^="race:"])')).toHaveCount(count);
      const options = await select.locator('option[value^="race:"]').evaluateAll(
        rows=>rows.map(row=>[row.value,row.textContent]));
      assert.deepEqual(options.sort(),expected.map(s=>['race:'+s.id,'Точка гонки: '+s.name+' · '+s.mm+' мм']).sort());
      const open = page.locator('#qf-dialog .qf-race-count:visible');
      const map = page.locator('#qs-map');
      for (const [i,mm] of [75,130,330,200].entries()) {
        await open.click();
        await map.locator('[data-mm="'+mm+'"]').click();
        const pins = map.locator('.qs-plot button');
        await expect(pins).toHaveCount(3);
        const ids = await pins.evaluateAll(rows=>rows.map(b=>b.dataset.site));
        assert.deepEqual(ids,expected.filter(s=>s.mm===mm).map(s=>s.id));
        const layout = await map.evaluate(d=>{
          const rect = d.querySelector('canvas').getBoundingClientRect();
          const points = Array.from(d.querySelectorAll('.qs-plot button'),b=>b.getBoundingClientRect());
          return d.scrollWidth<=d.clientWidth+1 && points.every((p,i)=>
            p.left>=rect.left && p.right<=rect.right && p.top>=rect.top && p.bottom<=rect.bottom &&
            points.slice(i+1).every(q=>p.bottom<q.top || p.top>q.bottom || p.left>q.right || p.right<q.left));
        });
        assert.ok(layout,'Метки перекрываются или выходят за границы карты');
        if (mm===200) await page.screenshot({path:join(directory,type+'-map-'+size+'.png'),animations:'disabled'});
        const index=i%3;
        await (i%2===0 ? map.locator('.qs-list button') : pins).nth(index).click();
        await expect(map).toBeHidden();
        await expect(select).toHaveValue('race:'+ids[index]);
        await expect(el('preview')).toBeVisible();
        await expect(el('name')).toHaveText(expected.find(s=>s.id===ids[index]).name);
      }
      await select.selectOption('race:'+expected.find(s=>s.mm===200).id);
      await page.locator('#fleet [data-drone="pyro"]').click();
      await expect(el('start')).toBeDisabled();
      await expect(el('msg')).toContainText('VOID');
      await page.locator('#fleet [data-drone="void"]').click();
      await expect(el('msg')).toContainText('пробел');
      await expect(el('race')).toBeDisabled();
      await expect(el('free')).toHaveAttribute('aria-pressed','true');
      await el('dialog').evaluate(d=>{d.scrollTop=0;});
      await page.screenshot({path:join(directory,type+'-route-'+size+'.png'),animations:'disabled'});
      await select.selectOption(normal);
      await expect(el('city-image')).toBeVisible();
      await el('city-image').evaluate(img=>img.decode());
    }
    assert.equal(await page.evaluate(()=>typeof window.__sim),'undefined');
    assert.deepEqual(errors, [], 'Ошибки страницы '+errors.join(', '));
    console.log('✓ '+size+' · «Лужники» и «Савок» · 24 точки, 4 класса, схема, выбор класса');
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
  const directory = await mkdtemp(join(output, (url ? 'stadium-races-live-' : 'stadium-races-dist-')));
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
