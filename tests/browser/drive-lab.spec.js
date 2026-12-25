import { readFile } from 'node:fs/promises';
import { test,expect } from '@playwright/test';

test.use({viewport:{width:1540,height:1180},...((process.env.QUADRO_DRIVE_CAPTURE||process.env.QUADRO_BOARD_CAPTURE)?{deviceScaleFactor:1}:{}),locale:'ru-RU',
  userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/145.0.0.0 Electron/41.0.0 Safari/537.36 QuadroDesktop/1.6.0'});
const act=(page,cmd)=>page.locator('[data-dl="'+cmd+'"]');
async function enter(page) {
  await page.addInitScript(()=>{
    localStorage.setItem('quadro.intro.enabled.v1','0');
    localStorage.setItem('fpvsim.settings.v1',JSON.stringify({quality:'low',audio:false,language:'ru',mode:'angle'}));
  });
  await page.goto('/');
  await page.locator('[data-pro-go=garage]:visible').first().click();
  await page.locator('#fleet [data-drone=void]').click();
  await page.locator('#fleet-hangar-pro').click();
  await page.waitForURL(/quadro-hangar/);
  await page.locator('[data-gr="dest:drive"]:visible').first().click();
  await expect(page.locator('.dl4')).toBeVisible();
}
async function capture(page,name) {
  if(process.env.QUADRO_DRIVE_CAPTURE==='1'){
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:'docs/desktop/drive/'+name+'.jpg',quality:86,animations:'disabled'});
  }
}
test('Drive Lab · reference curves, CSV, draft, undo, local port, release to FC', async ({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await enter(page);
  await capture(page,'stand');
  await act(page,'mode:1').click();
  await expect(page.locator('#dlplot')).toContainText('0,530');
  await capture(page,'static');
  await act(page,'mode:2').click();
  await expect(act(page,'blade:0')).toBeDisabled();
  await act(page,'mode:3').click();
  await page.locator('[data-dl-time]').press('End');
  await expect(page.locator('.dlmetrics strong').last()).toContainText('0,00');
  await act(page,'mode:0').click();
  const dl=page.waitForEvent('download');
  await act(page,'csv').click();
  expect((await dl).suggestedFilename()).toBe('QUADRO-Drive-reference.csv');
  await act(page,'tab:1').click();
  await act(page,'motor:1').click();
  await page.locator('[data-k=start]').press('ArrowRight');
  await expect(page.locator('[data-v=start]')).toHaveText('101%');
  await page.locator('[data-enable]').check();
  await act(page,'save').click();
  await expect(page.locator('[data-dl-msg]')).toContainText('Сохранено');
  await capture(page,'settings');
  await page.keyboard.press('Escape');
  await expect(page.locator('.dl4')).toHaveCount(0);
  await page.locator('[data-gr="dest:drive"]:visible').first().click();
  await expect(page.locator('[data-enable]')).toBeChecked();
  await act(page,'tab:1').click();
  await act(page,'motor:1').click();
  await expect(page.locator('[data-v=start]')).toHaveText('101%');
  await act(page,'restore').click();
  await act(page,'save').click();
  await expect(page.locator('[data-v=start]')).toHaveText('100%');
  await expect(page.locator('[data-enable]')).not.toBeChecked();
  await act(page,'tab:2').click();
  await capture(page,'usb');
  if(process.platform!=='win32'){
    await act(page,'port').click();
    await expect(page.locator('.dl4 code')).toContainText('/dev/');
    await act(page,'stop').click();
    await expect.poll(()=>page.evaluate(async()=>(await (await fetch('/__quadro_bf/status')).json()).busy)).toBe(false);
  }
  await page.locator('[data-gr="dest:betaflight"]:visible').first().click();
  await expect(page.locator('#bf-stand')).toHaveAttribute('data-state','bench');
  expect(errors).toEqual([]);
});
test('Drive Lab · native AM32 + OFS + BF via local WS and ARM/DISARM', async ({page})=>{
  test.setTimeout(460000);
  await enter(page);
  await act(page,'loop').click();
  await expect(act(page,'stop')).toBeVisible();
  await expect(page.locator('[data-dl-msg]')).toContainText('Прогон завершён',{timeout:407000});
  await expect(page.locator('#dlplot')).toContainText('OFS');
  const readout=page.locator('[data-vb-msp="139"] tbody tr');
  await expect(readout).toHaveCount(4);
  for(const row of await readout.all()) {
    const cells=await row.locator('td').allTextContents();
    expect(Number(cells[0])).toBeGreaterThan(0);
    expect(Number(cells[1])).toBeLessThan(100);
  }
  for(let i=0;i<4;i++)await page.locator('[data-dl-time]').press('ArrowLeft');
  if(process.env.QUADRO_BOARD_CAPTURE==='1') {
    await page.locator('[data-vb-msp]').scrollIntoViewIfNeeded();
    await page.screenshot({path:'docs/desktop/board/native.jpg',quality:88,animations:'disabled'});
  }
  await capture(page,'coupled');
  await act(page,'back').click();
  await expect(page.locator('.dl4')).toHaveCount(0);
});
test('Drive Lab · four independent ESC streams in CSV',async({page})=>{
  test.setTimeout(640000);
  await enter(page);
  await act(page,'run').click();
  await expect(act(page,'stop')).toBeVisible();
  await expect(page.locator('[data-dl-msg]')).toContainText('Прогон завершён',{timeout:605000});
  const ready=page.waitForEvent('download');
  await act(page,'csv').click();
  const file=await ready;
  expect(file.suggestedFilename()).toBe('QUADRO-Drive-stand.csv');
  const rows=(await readFile(await file.path(),'utf8')).trim().split(/\r?\n/).slice(1);
  expect(rows).toHaveLength(4*865);
  for(const n of [1,2,3,4])expect(rows.filter(line=>line.startsWith('stand,'+n+','))).toHaveLength(865);
});
