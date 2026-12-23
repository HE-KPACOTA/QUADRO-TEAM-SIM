import { test, expect } from '@playwright/test';
import { generate } from '../../map-editor/src/model.js';
import { waitForFc } from './waitForFc.js';
import { readFileSync } from 'node:fs';

const settings = 'fpvsim.settings.v1';
const seed = {
  [settings]: JSON.stringify({language:'ru',quality:'low',audio:false,mode:'acro',
    camera:{fpvFov:114,fpvTilt:31,extension:15},controllers:{profiles:{'test-id':{trim:7}}},
    rates:{pitch:{expo:.24}}, extension:'unrelated'}),
  'quadro.fleet.v1':'void',
  'quadro.menu.music.v1':JSON.stringify({on:true,level:36,track:'apex'}),
  'quadro.ui.sounds.v1':JSON.stringify({on:false,level:12}),
  'quadro.pro.flight.v1':JSON.stringify({map:'drift',site:'arc',race:false}),
  'quadro.ui.test-sentinel':'existing-data'
};
const errors=new WeakMap();
test.beforeEach(({page})=>{
  errors.set(page,[]);
  page.on('pageerror',e=>errors.get(page).push(e.message));
  page.setDefaultTimeout(7500);
});
test.afterEach(({page})=>expect(errors.get(page)).toEqual([]));

test('Pro · загрузка сохранённого профиля и изменение одного параметра',async({page})=>{
  await page.addInitScript(data=>{
    if (!sessionStorage.getItem('seeded')) {
      for (const [k,v] of Object.entries(data)) localStorage.setItem(k,v);
      sessionStorage.setItem('seeded','1');
    }
  },seed);
  await page.goto('/');
  const home=page.locator('#qm-board');
  for(const name of ['Дрифт','Внешняя дуга','VOID','HDZero','ACRO','Apex Run']) await expect(home).toContainText(name);
  await page.click('#qm-options-btn');
  await expect(page.locator('#qm-fov')).toHaveValue('114');
  await expect(page.locator('#qm-mode')).toHaveValue('acro');
  const snapshot=()=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(seed));
  expect(await snapshot()).toEqual(seed);
  await page.locator('#qm-tilt').focus();
  await page.keyboard.press('ArrowRight');
  await page.click('#qm-done');
  await page.reload();
  await page.click('#qm-options-btn');
  await expect(page.locator('#qm-tilt')).toHaveValue('32');
  const after = await snapshot();
  const old=JSON.parse(seed[settings]); old.camera.fpvTilt=32;
  expect(JSON.parse(after[settings])).toMatchObject(old);
  expect({...after,[settings]:seed[settings]}).toEqual(seed);
  await page.click('#pref-link-sound');
  await expect(page.locator('#qm-music-volume')).toHaveValue('36');
  await expect(page.locator('#qa-track')).toHaveValue('apex');
  await page.click('#qm-done');
  await page.click('#btn-start');
  await expect(page.locator('#qf-point')).toHaveValue('arc');
  await page.click('#qf-dialog .pro-tools [data-pro-go=settings]');
  await page.keyboard.press('Escape');
  await expect(page.locator('#qf-point')).toHaveValue('arc');
});

test('Pro · поиск, выбор трассы, ангар и возврат без запуска',async({page})=>{
  await page.goto('/');
  await page.keyboard.press('Control+KeyK');
  await expect(page.locator('#pro-search section button')).toHaveCount(113);
  await page.fill('#pro-search input','Лужники 200');
  await page.locator('#pro-search section button').first().click();
  await expect(page.locator('#qs-map')).toBeVisible();
  await expect(page.locator('#qs-map [data-mm="200"]')).toHaveAttribute('aria-pressed','true');
  await page.click('#qf-dialog .pro-tabs [data-pro-go=garage]');
  await page.click('[data-drone=pyro]');
  await page.click('#fleet-use');
  await expect(page.locator('#qf-dialog')).toHaveAttribute('data-tab','prep');
  await page.click('#qf-back');
  await expect(page.locator('#qm-board .heroName')).toContainText('PYRO');
  await page.click('#qm-board .pro-tools [data-pro-go=search]');
  await page.fill('#pro-search input','пайка');
  await page.locator('#pro-search section button').filter({hasText:/Пайка/i}).first().click();
  await expect(page.locator('#ws-shell')).toBeVisible();
  expect(await page.evaluate(()=>typeof window.__sim)).toBe('undefined');
});

test('Pro · Enter не обходит недоступный SITL, Esc возвращает в меню',async({page})=>{
  await page.route('**/__quadro_bf/status',r=>r.fulfill({status:503,body:'offline'}));
  await page.goto('/');
  await expect(page.locator('#qm-board .pro-dot')).toHaveAttribute('data-state','offline');
  await page.keyboard.press('Enter');
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','unavailable');
  await expect(page.locator('#qf-start')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#qf-dialog')).toBeHidden();
  expect(await page.evaluate(()=>typeof window.__sim)).toBe('undefined');
});

test('Pro · возврат локальной карты из редактора и однократное чтение',async({page})=>{
  const json=JSON.stringify(generate('flat','Тренировочная площадка'));
  await page.addInitScript(raw=>{
    if (location.search.includes('quadroMap=1')) sessionStorage.setItem('quadro.pro.editor.transfer.v1',raw);
  },json);
  await page.goto('/?quadroMap=1&keep=test');
  await expect(page.locator('#qf-name')).toHaveText('Тренировочная площадка');
  await expect(page.locator('#qf-source')).toHaveText('editor.quadro.json');
  expect(await page.evaluate(()=>[location.search,sessionStorage.getItem('quadro.pro.editor.transfer.v1')])).toEqual(['?keep=test',null]);
  await page.reload();
  await expect(page.locator('#qf-dialog')).toBeHidden();
});

test('Pro · настоящий обработчик preload сохраняет проверку isTrusted',async({page})=>{
  // Exercise the supplied preload with just the IPC endpoint replaced.
  const source=readFileSync('desktop-mac/app/exit-button.cjs','utf8');
  await page.addInitScript({content:'(()=>{window.sent=[];const require=()=>({ipcRenderer:{send:(...v)=>window.sent.push(v)}});'+source+'\n})();'});
  await page.goto('/');
  await expect(page.locator('#qm-board .pro-foot #qm-exit')).toBeVisible();
  await page.evaluate(()=>document.querySelector('#qm-exit').click());
  expect(await page.evaluate(()=>window.sent)).toEqual([]);
  await page.click('#qm-exit');
  expect(await page.evaluate(()=>window.sent)).toEqual([['quadro:confirm-quit','ru']]);
});

test('Pro · быстрый старт вызывает штатный SITL с выбранным дроном',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('fpvsim.settings.v1',JSON.stringify({quality:'low',audio:false}));
    localStorage.setItem('quadro.fleet.v1','pyro');
    localStorage.setItem('quadro.pro.flight.v1',JSON.stringify({map:'zabroshka',site:'yard',race:false}));
  });
  await page.goto('/');
  await page.click('#pro-quick');
  await waitForFc(page);
  expect(await page.evaluate(()=>window.__sim.world.doc.name)).toBe('Заброшка');
  expect(await page.evaluate(()=>[window.__sim.quad.spec.id, window.__sim.quad.sitl,window.__sim.quad.armed])).toEqual(['pyro',true,false]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
});

for (const map of ['savok','stock','sprint']) {
  test('Pro · прежний выбор '+map+' безопасно переходит на поле Лужников',async({page})=>{
    const old = JSON.stringify({map,site:'race:oval-200',race:true});
    await page.addInitScript(record=>localStorage.setItem('quadro.pro.flight.v1',record),old);
    await page.goto('/');
    await expect(page.locator('#qm-board [data-home-text=map]')).toHaveText('Лужники');
    await page.click('#btn-start');
    await expect(page.locator('#qf-luzhniki')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#qf-pad')).toHaveValue('field');
    expect(await page.evaluate(()=>localStorage.getItem('quadro.pro.flight.v1'))).toBe(old);
  });
}
