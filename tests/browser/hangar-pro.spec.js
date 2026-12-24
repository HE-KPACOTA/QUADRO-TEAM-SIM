import { test,expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

async function boot(page,id) {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    localStorage.setItem('quadro.intro.enabled.v1','0');
    localStorage.setItem('fpvsim.settings.v1',JSON.stringify({quality:'low',audio:false,language:'ru',mode:'angle'}));
  });
  await page.goto('/');
  await page.click('#btn-start');
  await page.click('#qf-zabroshka');
  await page.click('#fleet [data-drone="'+id+'"]');
  await page.click('#fleet-hangar-pro');
  await expect(page.locator('#quadro-h8 .h-apply')).toBeEnabled();
  return {ui:page.frameLocator('#quadro-h8 iframe'),errors};
}

test('Ангар PRO · MOTH26 → объектив → выбор → настоящий SITL → бортжурнал', async ({page})=>{
  test.setTimeout(240_000);
  const {ui,errors}=await boot(page,'moth26');
  await ui.locator('[data-gr="dest:optics"]').first().click();
  await ui.locator('input#tilt:visible').fill('31');
  await ui.locator('button#save:visible').click();
  await page.click('#quadro-h8 .h-apply');
  await expect(page.locator('#fleet-builds')).toHaveValue('h8-moth26');
  // The headless software renderer can spend seconds on a single frame
  // on this map. Use the same flight viewport as the foundation smoke test.
  if(process.env.QUADRO_QA_SOFTWARE==='1')await page.setViewportSize({width:760,height:480});
  await page.click('#qf-start');
  await waitForFc(page);
  const state=await page.evaluate(()=>{
    const {rig,quad}=window.__sim;
    return {id:quad.spec.id, lens:rig.lensProfile,rotors:quad.hangar?.rotors?.length,hd:quad.spec.hd};
  });
  expect(state).toMatchObject({id:'moth26',hd:true,lens:{id:'moth',tilt:31},rotors:4});
  await expect(page.locator('#bf-osd')).toHaveAttribute('data-grid','53x20');
  // Let the radio recover from loading the scene before sending the one arm edge.
  const startTime=await page.evaluate(()=>window.__sim.quad.time);
  await page.waitForFunction(t=>{const q=window.__sim.quad;return q.time>t+2 && q.fc?.radio?.linkUp && q.fc.running;},startTime,{timeout:30000,polling:50});
  await page.keyboard.press('KeyP');
  await page.waitForFunction(()=>window.__sim.quad.armed&&window.__sim.quad.fc.motorCmd.every(m=>m>0),null,{timeout:30000,polling:50});
  await page.keyboard.down('KeyW');
  try{await page.waitForFunction(()=>window.__sim.quad.altitude>.3&&window.__sim.quad.hangar.seconds>0,null,{timeout:30000});}
  finally{await page.keyboard.up('KeyW');}
  await page.keyboard.press('KeyP');
  await page.waitForFunction(()=>!window.__sim.quad.armed);
  await page.reload();
  const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('quadro.hangar.8.history')));
  expect(data.moth26.flights[0].input).toBe('Betaflight SITL');
  expect(data.moth26.n).toBe(1);
  expect(data.vader.n).toBe(0);
  expect(errors).toEqual([]);
});

test('Ангар PRO · потеря лопасти M2 закрывает выпуск до ремонта и проверки',async({page})=>{
  const {ui,errors}=await boot(page,'pyro');
  const enter=action=>ui.locator('[data-gr="'+action+'"]').first().click();
  await enter('dest:rotors');
  for(const s of ['[data-plm="1"]','[data-plb="2"]','[data-edit="gone"]','[data-op="apply"]'])await ui.locator(s).first().click();
  const accept=page.locator('#quadro-h8 .h-apply');
  await expect(accept).toBeDisabled();
  await enter('dest:diagnostics');
  for(const op of ['check','fix','verify'])await enter(op);
  await expect(accept).toBeEnabled();
  await accept.click();
  await expect(page.locator('#fleet-builds')).toHaveValue('h8-pyro');
  await page.click('#qf-camera');
  await expect(ui.locator('input#tilt:visible')).toBeVisible();
  await page.click('#quadro-h8 .h-back');
  await expect(page.locator('#fleet-issue')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Ангар PRO · VADER A, тренировка без помех, PAL в SITL',async({page})=>{
  test.setTimeout(220_000);
  const {ui,errors}=await boot(page,'vader');
  await ui.locator('#gcraft').selectOption('vader-a');
  await ui.locator('[data-gr="dest:radio"]').first().click();
  await ui.locator('[data-do="noloss"]').click();
  await page.click('#quadro-h8 .h-apply');
  await expect(page.locator('#fleet-builds')).toHaveValue('h8-vader-a');
  await expect(page.locator('#fleet-type')).toContainText('Аналог');
  await page.click('#qf-start');
  await waitForFc(page);
  await expect(page.locator('#bf-osd')).toHaveAttribute('data-grid','30x16');
  expect(await page.evaluate(()=>window.__sim.quad.spec.hangar)).toMatchObject({lossV:false,lossR:false,hd:false});
  expect(errors).toEqual([]);
});

test.describe('Маршрут клиента без вложенных страниц',()=>{
  test.use({userAgent:'Mozilla/5.0 (Macintosh) Chrome/145.0.0.0 Electron/45.8.1 Safari/537.36'});
  test('Дрифт → Перекладка → Ангар PRO → камера → возврат к тому же старту',async({page})=>{
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>{
      const r=route.request();
      return r.isNavigationRequest()&&r.frame()!==page.mainFrame()?route.abort():route.continue();
    });
    await page.goto('/');
    await page.click('#btn-start');
    await page.click('#qf-drift');
    await page.selectOption('#qf-point','esses');
    await page.click('#fleet [data-drone=moth26]');
    await page.click('#fleet-hangar-pro');
    await expect(page.locator('#quadro-h8.h8-native .h-apply')).toBeEnabled();
    await expect(page.locator('iframe')).toHaveCount(0);
    await page.locator('[data-gr="dest:optics"]').first().click();
    await page.locator('input#tilt:visible').fill('32');
    await page.locator('button#save:visible').click();
    await page.click('#quadro-h8 .h-apply');
    await expect(page.locator('#qf-dialog')).toBeVisible();
    await expect(page.locator('#fleet-builds')).toHaveValue('h8-moth26');
    await expect(page.locator('#qf-camera')).toContainText('32° / 138° H');
    await expect(page.locator('#qf-point')).toHaveValue('esses');
    await expect(page.locator('#qf-start')).toBeEnabled();
    expect(errors).toEqual([]);
  });
});

test('Ангар PRO · VADER на раме лаборатории, печать STL, посадка камеры, масса и SITL',async({page})=>{
  test.setTimeout(280_000);
  const {ui,errors}=await boot(page,'vader');
  const enter=action=>ui.locator('[data-gr="'+action+'"]').first().click();
  await ui.locator('#gcraft').selectOption('vader-a');
  await enter('dest:production');
  await enter('dest:sample3d');
  for(const a of ['tab:print','start','boost','storage','wear','mount','edit:device','mount','transfer','publish:kit']){
    await ui.locator('#plastic [data-a="'+a+'"]').first().click({timeout:60_000});
  }
  await ui.locator('[data-act=hangar]').first().click({timeout:40000});
  const save=page.locator('#quadro-h8 .h-apply');
  await expect(save).toBeEnabled();
  await save.click();
  const choice=page.locator('#fleet-builds');
  await expect(choice).toHaveValue(/^h8-frame-/);
  const slot=(await choice.inputValue()).slice(3);
  const detail=await page.evaluate(k=>{
    const d=JSON.parse(localStorage.getItem('quadro.hangar.8.history'))[k];
    return {mesh:d.dispatch.mesh,mounts:d.b.cutFrame.plastics.length,frame:d.b.cutFrame.mm};
  },slot);
  expect(detail).toMatchObject({mesh:true,mounts:1});
  await page.click('#qf-start');
  await waitForFc(page);
  const airframe=await page.evaluate(()=>{
    const q=window.__sim.quad;
    return {mm:q.spec.mm,mass:q.spec.massG,span:q.spec.wheelbase,axes:q.spec.motorAxes?.length,model:q.spec.id};
  });
  expect(airframe).toMatchObject({mm:330,model:'vader',axes:4});
  expect(airframe.span).toBeCloseTo(detail.frame,2);
  expect(airframe.mass).toBeCloseTo(866.66,1);
  expect(errors).toEqual([]);
});

test('Ангар PRO · раскрой, стол, карта сборки и проверка готовой рамы',async({page})=>{
  const {ui,errors}=await boot(page,'void');
  const enter=action=>ui.locator('[data-gr="'+action+'"]').first().click();
  await enter('dest:production');
  await enter('dest:frame');
  const act=k=>ui.locator('#cutstudio [data-a="'+k+'"]').first().click();
  await ui.locator('#cutstudio .rail .seg button').nth(1).click();
  await act('go:1');
  if(await ui.locator('#cutstudio [data-a=pack]').count())await act('pack');
  await act('skip');
  await act('autofit');
  await act('go:3');
  await act('use:kit');
  await ui.locator('#ws-shell [data-act=hangar]').first().click();
  const accept=page.locator('#quadro-h8 .h-apply');
  await expect(accept).toBeEnabled();
  await accept.click();
  const builds=page.locator('#fleet-builds');
  await expect(builds).toHaveValue(/^h8-frame-/);
  const items=await page.evaluate(k=>JSON.parse(localStorage.getItem('quadro.hangar.8.history'))[k].b.cutFrame.items.length,(await builds.inputValue()).slice(3));
  expect(items).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Ангар PRO · перенос сохранённой сборки с сохранением исходника',async({page})=>{
  const {ui,errors}=await boot(page,'vader');
  await page.click('#quadro-h8 .h-back');
  const click=selector=>page.locator(selector).click();
  await click('#fleet-workshop');
  await click('#bar [data-act="tools"]');
  for (const part of ['vtx','cam']) {
    const slot = page.locator('#slots [data-k="' + part + '"]');
    await slot.click();
    await click('#right [data-filter="game"]');
    const analog = page.locator('#options [data-option="1"]');
    await expect(analog).toContainText('Analog');
    await analog.click();
    await click('#right [data-act="commit"]');
    await expect(slot).toContainText('Analog');
  }
  // Component swaps open real Workshop joints. Use the same wiring helper as a player.
  await click('#bar [data-act="solder"]');
  await click('[data-job="reference"]');
  await click('[data-job="restore"]');
  await click('#applyRef');
  await expect(page.locator('#tester .safe').first()).toBeVisible();

  await page.click('#save');
  await page.locator('#naming input').fill('VADER • Двор');
  await page.click('#naming .primary');
  await page.click('[data-act=deploy]');
  const choices=page.locator('#fleet-builds');
  await expect(page.locator('#fleet-name')).toHaveText('VADER • Двор');
  const key=await choices.inputValue();
  await page.click('#fleet-hangar-pro');
  await expect(ui.locator('#gcraft')).toHaveValue(/^import-/);
  await page.click('#quadro-h8 .h-apply');
  await expect(choices).toHaveValue(/^h8-import-/);
  await choices.selectOption(key);
  await expect(page.locator('#fleet-name')).toHaveText('VADER • Двор');
  expect(errors).toEqual([]);
});
