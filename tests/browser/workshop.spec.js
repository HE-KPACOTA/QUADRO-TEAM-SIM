import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

test('Мастерская · отказ ARM, перепайка, точка гонки и полёт с сохранённой сборкой', async ({page}) => {
  test.setTimeout(280_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const click = selector => page.locator(selector).first().click();
  const job = name => click('[data-job="'+name+'"]');
  const act = name => click('[data-act="'+name+'"]');
  const title = 'Neon · test';
  await page.addInitScript(() => {
    localStorage.setItem('quadro.intro.enabled.v1','0');
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({quality:'low',audio:false,language:'ru'}));
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await click('#btn-start');
  await click('#fleet-workshop');
  await job('learn');
  await click('[data-exercise="reverse"]');
  await click('#armTest');
  await click('#goFault');
  await click('#save');
  await page.locator('#naming input').fill(title);
  await click('#naming .primary');
  await expect(page.locator('#naming')).toBeHidden();
  await act('hangar');
  await expect(page.locator('#fleet-name')).toHaveText(title);
  await expect(page.locator('#fleet-issue')).toContainText('RX1');
  await expect(page.locator('#qf-start')).toBeDisabled();
  await expect(page.locator('#qf-status')).not.toContainText('Готов к полёту');

  await click('#fleet-workshop');
  await job('hint');
  await job('correct');
  await click('[data-ink="#1d77ef"]');
  await click('#fuse');
  await expect(page.locator('#tester .safe').first()).toBeVisible();
  await click('#save');
  await click('#naming .primary');
  await expect(page.locator('.maps button[data-map]')).toHaveCount(3);
  await click('.maps [data-map="2"]');
  await page.selectOption('#spot','basement');
  await expect(page.locator('#spot')).toHaveValue('basement');
  await click('.maps [data-map="3"]');
  await expect(page.locator('#spot option')).toHaveCount(4);
  await click('.maps [data-map="0"]');
  await page.selectOption('#spot', {index:1});
  await act('deploy');
  await expect(page.locator('#qf-pad')).toHaveValue('race:luz-main-200');
  await expect(page.locator('#fleet-issue')).toBeHidden();
  await click('#fleet-3d');
  await expect(page.locator('#fleet-canvas[data-model]')).toBeVisible();
  await click('#qf-zabroshka');
  await expect(page.locator('#qf-point')).toHaveValue('yard');
  await expect(page.locator('#qf-race')).toBeDisabled();
  await click('#qf-start');
  await waitForFc(page);
  const snapshot = () => page.evaluate(() => {
    const sim=window.__sim, spec=sim.quad.spec;
    return {key:spec.buildKey, mass:spec.massG, digital:spec.hd,
      line:spec.workshop?.harness?.lines['rx.tx'],
      wires:sim.model.group.getObjectByName('Wiring')?.userData.leads.length};
  });
  const result = await snapshot();
  expect(result.key).toBeTruthy();
  expect(result.digital).toBe(false);
  expect(result.mass).toBeGreaterThan(800);
  expect(result.line).toMatchObject({target:'RX2',color:'#1d77ef',quality:'good'});
  expect(result.wires).toBe(35);
  await page.keyboard.press('KeyP');
  await page.waitForFunction(()=>window.__sim.quad.armed,null,{timeout:15000});
  await page.keyboard.down('KeyW');
  try { await page.waitForFunction(()=>window.__sim.quad.altitude>.45,null,{timeout:20000}); }
  finally { await page.keyboard.up('KeyW'); }
  await page.keyboard.press('KeyP');
  const reset = await page.evaluate(()=>window.__sim.quad.osdReset);
  await page.keyboard.press('KeyR');
  await waitForFc(page,reset);
  expect(await snapshot()).toEqual(result);
  await page.reload();
  await click('#btn-start');
  await expect(page.locator('#fleet-name')).toHaveText(title);
  await expect(page.locator('#fleet-builds')).toHaveValue(result.key);
  await click('#fleet [data-drone="moth26"]');
  await expect(page.locator('#fleet-builds')).toHaveValue('');
  await page.selectOption('#fleet-builds',result.key);
  await expect(page.locator('#fleet-name')).toHaveText(title);
  expect(errors).toEqual([]);
});

test('Мастерская · клиент получает таблицу проводов без скачивания CSV', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'userAgent',{value:navigator.userAgent+' Electron/39'});
    localStorage.setItem('quadro.intro.enabled.v1','0');
  });
  const downloads=[];
  page.on('download', file=>downloads.push(file.suggestedFilename()));
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('#fleet-workshop').click();
  await page.locator('#bar [data-act="bill"]').click();
  await page.locator('#qb-wires summary').click();
  await page.locator('#qb-wire-csv').click();
  const csv=page.locator('#wsCsv');
  await expect(csv).toBeVisible();
  expect((await csv.inputValue()).trim().split('\n')).toHaveLength(36);
  expect(await csv.inputValue()).toContain('RX2');
  expect(downloads).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(csv).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#ws-shell')).toBeHidden();
});
