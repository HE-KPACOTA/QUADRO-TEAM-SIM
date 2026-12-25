import { mkdir, readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

const capture = process.env.QUADRO_BOARD_CAPTURE==='1';
test.use({viewport:{width:1540,height:1180},...(capture?{deviceScaleFactor:1}:{}),locale:'ru-RU'});

const field=(ui,k)=>ui.locator('[data-vb-field="'+k+'"]');
const act=(ui,k)=>ui.locator('[data-vb="'+k+'"]').first();
const enter=async (page,lang='ru')=>{
  await page.addInitScript(language=>{
    localStorage.setItem('quadro.intro.enabled.v1','0');
    localStorage.setItem('fpvsim.settings.v1',JSON.stringify({quality:'low',audio:false,language,mode:'angle'}));
  },lang);
  await page.goto('/');
  await page.locator('[data-pro-go=garage]:visible').first().click();
  await page.locator('#fleet [data-drone=void]').click();
  await page.locator('#fleet-hangar-pro').click();
};
async function open(ui){
  await ui.locator('[data-gr="dest:virtual"]:visible').first().click();
  await expect(ui.locator('.vb-node')).toHaveCount(9);
  await expect(ui.locator('.vb-line')).toHaveCount(15);
}
async function shot(page,name){
  if(!capture)return;
  await mkdir('docs/desktop/board',{recursive:true});
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'docs/desktop/board/'+name+'.jpg',quality:88,animations:'disabled'});
}
const record = page => page.evaluate(()=>{
  const s=window.flightContext.s;
  return JSON.stringify([s.b,s.p,s.flights,s.spectrum,s.optics,s.dispatch,localStorage.getItem('quadro.energy.v1')]);
});

test.describe('Virtual Board · desktop',()=>{
  test.use({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/145.0.0.0 Electron/41.0.0 Safari/537.36 QuadroDesktop/1.6.0'});
  test('VOID · GCR, KISS, hardware trace, export, no flight or persistence', async({page})=>{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await enter(page);
    await page.waitForURL(/quadro-hangar/);
    await open(page);
    const before=await record(page);
    const m3=page.locator('.vb-table tbody tr').nth(2);
    const shaft=m3.locator('td').first(), gcr=m3.locator('td').nth(1), kiss=m3.locator('td').nth(2);
    await expect(shaft).not.toHaveText('—');
    await expect(gcr).not.toHaveText('—');
    const rpm=await shaft.innerText();
    await shot(page,'overview');
    await act(page,'node:7').click();
    await expect(field(page,'selection')).toHaveValue('node:7');
    await act(page,'line:7:1').locator('text').click();
    await expect(field(page,'selection')).toHaveValue('line:7:1');
    await field(page,'selection').selectOption('all');
    await field(page,'fault').selectOption('gcr_m3');
    await expect(shaft).toHaveText(rpm);
    await expect(gcr).toHaveText('—');
    await expect(kiss).not.toHaveText('—');
    await act(page,'trace').click();
    await expect(page.locator('.vb-log')).toContainText('GCR');
    await field(page,'channel').selectOption('3');
    await expect(page.locator('.vb-log')).toContainText('M3');
    await shot(page,'trace');
    await field(page,'failed').check();
    await expect(page.locator('.vb-event.ok')).toHaveCount(0);
    await expect(page.locator('.vb-log')).toContainText('GCR');
    const downloading=page.waitForEvent('download');
    await act(page,'csv').click();
    const file=await downloading;
    expect(file.suggestedFilename()).toBe('QUADRO-Virtual-Board.csv');
    const csv=await readFile(await file.path(),'utf8');
    for(const text of ['VirtualBoard-1','KISS','CRSF','GCR','DShot','SPI','MSP','gcr_m3'])expect(csv).toContain(text);
    await field(page,'fault').selectOption('kiss_m3');
    await expect(kiss).toHaveText('—');
    await expect(gcr).not.toHaveText('—');
    await field(page,'throttle').fill('65');
    await expect(shaft).not.toHaveText(rpm);
    await act(page,'reset').click();
    await expect(field(page,'throttle')).toHaveValue('35');
    await expect(shaft).toHaveText(rpm);
    expect(await record(page)).toBe(before);
    await page.keyboard.press('Escape');
    await expect(page.locator('.vb')).toHaveCount(0);
    await expect(page.locator('[data-gr="dest:overview"].gon')).toBeVisible();
    await open(page);
    await act(page,'back').click();
    await expect(page.locator('.vb')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
  test('TYPE-R · PAL, no stale state after changing the build',async({page})=>{
    await enter(page);
    await page.waitForURL(/quadro-hangar/);
    await open(page);
    await field(page,'fault').selectOption('rc_crc');
    await page.locator('[data-gr="craft:type-r"]').click();
    await expect(field(page,'fault')).toHaveValue('none');
    await expect(page.locator('.vb-main')).toContainText('CVBS');
    await act(page,'node:8').click();
    await shot(page,'analog');
    await field(page,'fault').selectOption('camera');
    await expect(page.locator('.vb-meters strong').last()).toHaveText('—');
    await act(page,'trace').click();
    await expect(page.locator('.vb-log')).toContainText('CVBS');
    await act(page,'drive').click();
    await expect(page.locator('.dl4')).toBeVisible();
    await open(page);
    await act(page,'energy').click();
    await expect(page.locator('#energyMount')).toBeVisible();
    await open(page);
    await page.locator('#quadro-h8 .h-back').click();
    await page.waitForURL(url=>url.pathname==='/');
  });
});

test('Virtual Board · browser, compact viewport, EN and focus return',async({page})=>{
  await enter(page,'en');
  const ui=page.frameLocator('#quadro-h8 iframe');
  await open(ui);
  await expect(ui.locator('.vb h2')).toContainText('Connections');
  await page.setViewportSize({width:830,height:860});
  await field(ui,'selection').selectOption('node:5');
  await expect(ui.locator('.vb-details')).toContainText('Power');
  await act(ui,'trace').click();
  await expect(ui.locator('.vb-log')).toContainText('VBAT');
  await field(ui,'selection').selectOption('all');
  await field(ui,'fault').selectOption('imu_miso');
  await expect(ui.locator('.vb-log')).toContainText('WHO_AM_I');
  await act(ui,'back').click();
  await expect(ui.locator('.vb')).toHaveCount(0);
  await page.locator('#quadro-h8 .h-back').click();
  await expect(page.locator('#quadro-h8')).toHaveCount(0);
});
