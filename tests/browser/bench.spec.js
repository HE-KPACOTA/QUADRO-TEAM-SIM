import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { resolve } from 'node:path';
const { WebSocket } = createRequire(resolve('tools/betaflight/package.json'))('ws');

test.use({viewport:{width:1600,height:1000},locale:'ru-RU',
  userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Electron/41.0.0 Safari/537.36 QuadroDesktop/1.3.0'});

async function visit(page) {
  await page.addInitScript(()=>{
    localStorage.setItem('quadro.intro.enabled.v1','0');
    localStorage.setItem('fpvsim.settings.v1',JSON.stringify({quality:'low',audio:false,language:'ru',mode:'angle'}));
    // The test harness has no OS shell. Exercise the renderer side only.
    window.benchCalls=[];
    window.quadroBench={
      open:async url=>!!window.benchCalls.push(['open',url]),
      copy:async url=>!!window.benchCalls.push(['copy',url])
    };
  });
  await page.goto('/');
  await page.locator('[data-pro-go=garage]:visible').first().click();
  await page.locator('#fleet [data-drone=pyro]').click();
  await page.locator('#fleet-hangar-pro').click();
  await page.waitForURL(/quadro-hangar/);
  await expect(page.locator('#gcraft')).toBeVisible();
  await page.locator('[data-gr="dest:betaflight"]:visible').first().click();
  return page.locator('#bf-stand');
}
async function capture(page,name) {
  if(process.env.QUADRO_BENCH_CAPTURES==='1'){
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:'docs/desktop/bench/'+name+'.jpg',quality:90,animations:'disabled'});
  }
}
async function request(ws,cmd,payload=Buffer.alloc(0)){
  const body=Buffer.from([payload.length,cmd,...payload]);
  const next=once(ws,'message',{signal:AbortSignal.timeout(6000)});
  ws.send(Buffer.from([36,77,60,...body,body.reduce((c,x)=>c^x,0)]));
  const [data]=await next;
  expect(data.subarray(0,3).toString()).toBe('$M>');
  expect(data[4]).toBe(cmd);
  return Buffer.from(data.subarray(5,-1));
}
test('Ангар PRO · шесть шагов без запуска полёта',async({page})=>{
  const ui=await visit(page);
  await expect(ui).toHaveAttribute('data-state','bench');
  await ui.locator('[data-bf=help]').first().click();
  const dialog=page.locator('#quadro-bench-guide');
  for(let i=1;i<=6;i++){
    await expect(dialog.locator('small')).toContainText(i+' • 6');
    await expect.poll(()=>dialog.locator('img').evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true);
    if(i===4)await capture(page,'guide');
    await dialog.locator('.next').click();
  }
  await expect(dialog).toHaveCount(0);
  await expect(ui).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ui).toHaveCount(0);
  await expect(page.locator('#gcraft')).toBeVisible();
});
test('Ангар PRO · виртуальный USB, MSP, подтверждение, восстановление и допуск',async({page,request:api})=>{
  test.setTimeout(240_000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const ui=await visit(page);
  const button=name=>ui.locator('[data-bf="'+name+'"]:visible').first();
  const phase=state=>expect(ui).toHaveAttribute('data-state',state,{timeout:75000});
  const status=async()=>await (await api.get('/__quadro_bf/status')).json();
  await phase('bench');
  await button('start').click();
  await phase('link');
  const url=await ui.locator('input[readonly]').inputValue();
  expect(url).toMatch(/^ws:\/\/127\.0\.0\.1:\d+$/);
  expect((await status()).benchUrl).toEqual(url);
  await capture(page,'link');
  await ui.locator('[data-bf-auto]').check();
  await button('open').click();
  await expect.poll(()=>page.evaluate(()=>window.benchCalls)).toEqual([['copy',url],['open',url]]);
  await page.keyboard.press('Escape');
  await page.locator('[data-bf-cancel]').click();
  await phase('link');
  const ws=new WebSocket(url,'binary',{origin:'https://app.betaflight.com'});
  try {
    await once(ws,'open',{signal:AbortSignal.timeout(4000)});
    expect((await request(ws,2)).toString()).toBe('BTFL');
    await phase('connected');
    const pid=await request(ws,112), rates=await request(ws,111), filters=await request(ws,92);
    pid[0]++;rates[1]++;filters.writeUInt16LE(filters.readUInt16LE(3)+1,3);
    await request(ws,202,pid);await request(ws,204,rates);await request(ws,93,filters);
    await request(ws,250);
  } finally {ws.close();}
  await phase('review');
  await button('verify').click();
  await phase('verified');
  for(const name of ['Roll P','Roll Expo','Yaw LPF'])await expect(ui).toContainText(name);
  expect((await status()).benchUrl).toBeNull();
  await capture(page,'verified');
  const readback=ui.locator('.bscroll details');
  await readback.locator('summary').click();
  await expect(readback.locator('.delta').first()).toBeVisible();
  await readback.locator('summary').click();
  await button('restore').click();
  await page.locator('[data-bf-confirm]').click();
  await phase('restored');
  await button('check').click();
  await expect(ui).toHaveCount(0);
  await expect.poll(async()=>(await status()).busy).toBe(false);
  expect(errors).toEqual([]);
});

test.describe('HTTPS',()=>{
  test.use({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36'});
  test('FirstVDS · ссылки на установщики без запроса к локальному стенду',async({page})=>{
    const local=[], host='https://sim.quadro.team';
    page.on('websocket',socket=>local.push(socket.url()));
    await page.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin!==host){local.push(u.href);return route.abort();}
      if(u.pathname.startsWith('/api/'))return route.fulfill({json:{hosted:true,ready:true,busy:false}});
      const response=await route.fetch({url:'http://127.0.0.1:4173'+u.pathname+u.search});
      await route.fulfill({response});
    });
    await page.addInitScript(()=>{
      localStorage.setItem('quadro.intro.enabled.v1','0');
      localStorage.setItem('fpvsim.settings.v1',JSON.stringify({quality:'low',audio:false,language:'ru',mode:'angle'}));
    });
    await page.goto(host+'/');
    await page.locator('[data-pro-go=garage]:visible').first().click();
    await page.locator('#fleet [data-drone=pyro]').click();
    await page.locator('#fleet-hangar-pro').click();
    const ui=page.frameLocator('#quadro-h8 iframe');
    await ui.locator('[data-gr="dest:betaflight"]:visible').first().click();
    const stand=ui.locator('#bf-stand');
    await expect(stand).toHaveAttribute('data-state','web');
    await expect(stand.locator('a[href$=".dmg"],a[href$=".exe"]')).toHaveCount(2);
    await expect(stand.locator('[data-bf=start],[data-bf=copy]')).toHaveCount(0);
    await expect(stand).not.toContainText('127.0.0.1');
    await capture(page,'web');
    expect(local.filter(u=>/127\.0\.0\.1|localhost|__quadro_bf/.test(u))).toEqual([]);
  });
});

test('Настройки · переход сразу к стенду и возврат в игру',async({page})=>{
  await page.goto('/');
  await page.locator('#qm-options-btn').click();
  await page.locator('#pref-link-bf').click();
  await page.locator('#pref-help').click();
  await page.waitForURL(/quadro-hangar/);
  await expect(page.locator('#bf-stand')).toHaveAttribute('data-state','bench');
  await page.locator('#quadro-h8 .h-back').click();
  await page.waitForURL(url=>url.pathname==='/');
  await expect(page.locator('[data-pro-go=garage]:visible').first()).toBeVisible();
});
