import {test,expect} from '@playwright/test';

test.use({viewport:{width:1540,height:1180},locale:'ru-RU',
  userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/145.0.0.0 Electron/41.0.0 Safari/537.36 QuadroDesktop/1.5.1'});
const act=(page,cmd)=>page.locator('[data-e="'+cmd+'"]:visible').first();
const data=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('quadro.energy.v1')));
async function enter(page,id='pyro') {
  await page.addInitScript(()=>{
    localStorage.setItem('quadro.intro.enabled.v1','0');
    localStorage.setItem('fpvsim.settings.v1',JSON.stringify({quality:'low',audio:false,language:'ru',mode:'angle'}));
  });
  await page.goto('/');
  await page.locator('[data-pro-go=garage]:visible').first().click();
  await page.locator('#fleet [data-drone="'+id+'"]').click();
  await page.locator('#fleet-hangar-pro').click();
  await page.waitForURL(/quadro-hangar/);
  await page.locator('[data-gr="dest:energy"]:visible').first().click();
  await expect(act(page,'ui:charge')).toBeVisible();
}
async function capture(page,name) {
  if(process.env.QUADRO_ENERGY_CAPTURE==='1'){
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:'docs/desktop/energy/'+name+'.jpg',quality:86,animations:'disabled'});
  }
}
test('Energy Lab · PYRO, паспорт, A/B и стенд без списания',async({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await enter(page);
  await act(page,'pick:QT-042').click();
  await expect(act(page,'mount')).toBeEnabled();
  await capture(page,'battery');
  const before=await data(page);
  await act(page,'ui:load').click();
  await expect(act(page,'fly')).toBeEnabled();
  await capture(page,'compare');
  await act(page,'fly').click();
  await expect(act(page,'csv')).toBeVisible();
  const after=await data(page);
  expect(after.flights[0]).toMatchObject({trial:true,id:'QT-042'});
  expect(after.packs['QT-042'].cells).toEqual(before.packs['QT-042'].cells);
  const download=page.waitForEvent('download');
  await act(page,'csv').click();
  expect((await download).suggestedFilename()).toMatch(/^QUADRO-QT-042-bench-\d+\.csv$/);
  await act(page,'fpv').click();
  await expect(act(page,'close')).toBeVisible();
  await act(page,'close').click();
  await act(page,'overview').click();
  await expect(page.locator('#energyMount')).toHaveCount(0);
  expect(errors).toEqual([]);
});
test('Energy Lab · станция, балансир, остановка, заряд и смена ёмкости',async({page})=>{
  await enter(page);
  await act(page,'dock').click();
  await expect(act(page,'start')).toBeVisible();
  const bal=page.locator('[data-cable=bal]');
  await bal.uncheck();
  await expect(act(page,'start')).toBeDisabled();
  await bal.check();
  await page.locator('[data-cable=cable]').check();
  await act(page,'start').click();
  await expect(act(page,'release')).toBeDisabled();
  await act(page,'next5').click();
  await capture(page,'station');
  await act(page,'start').click();
  await expect(act(page,'release')).toBeEnabled();
  await act(page,'start').click();
  await act(page,'finish').click();
  await expect(act(page,'release')).toBeEnabled();
  await act(page,'release').click();
  await act(page,'pick:QT-033').click();
  await act(page,'mount').click();
  await expect.poll(async()=>(await data(page)).mount.pyro).toBe('QT-033');
  expect((await data(page)).packs['QT-031'].cells[0].z).toBeGreaterThan(.8);
  expect(await page.evaluate(()=>window.hangarSession.snapshot().energy.id)).toBe('QT-033');
  await page.locator('#quadro-h8 .h-apply').click();
  await expect(page.locator('#fleet-builds')).toHaveValue('h8-pyro');
  const sent=await page.evaluate(()=>JSON.parse(localStorage.getItem('quadro.hangar.8.history')).pyro.dispatch);
  expect(sent.energy.id).toBe('QT-033');
  expect(sent.card['АКБ']).toContain('750');
});
test('Energy Lab · MOTH26, 1S без балансира',async({page})=>{
  await enter(page,'moth26');
  await act(page,'dock').click();
  await expect(act(page,'start')).toBeVisible();
  await expect(page.locator('[data-cable=bal]')).toHaveCount(0);
  await act(page,'release').click();
  await act(page,'mount').click();
  await expect.poll(async()=>(await data(page)).mount.moth26).toBe('QT-301');
});
