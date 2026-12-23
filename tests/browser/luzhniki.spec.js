import { sprint } from '../../map-editor/src/model.js';
import { test, expect } from '@playwright/test';

test('Лужники · выбор старта, взлёт и возврат на балкон', async ({page},info) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({width:960,height:600});
  await page.addInitScript(() => {
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({language:'ru',quality:'low',audio:false}));
  });
  const button = k => page.locator('#qf-'+k);
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('#qf-file').setInputFiles({
    name:'sprint.quadro.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(sprint('Спринт'))),
  });
  await button('race').click();
  await button('luzhniki').click();
  await expect(button('race')).toBeDisabled();
  await expect(button('free')).toHaveAttribute('aria-pressed','true');
  await expect(button('name')).toHaveText('Лужники');
  await expect(button('point')).toBeHidden();
  const posters = new Set();
  for (const id of ['field','corner','plaza','balcony']) {
    await button('pad').selectOption(id);
    posters.add(await button('city-image').evaluate(async img=>{
      await img.decode();
      return img.currentSrc;
    }));
  }
  expect(posters.size).toBe(4);
  await button('drift').click();
  await expect(button('pad')).toBeHidden();
  await expect(button('point')).toBeVisible();
  await button('luzhniki').click();
  await expect(button('pad')).toHaveValue('balcony');
  await page.locator('#fleet [data-drone=void]').click();
  await page.screenshot({path:info.outputPath('luzhniki-menu.png')});
  await button('start').click();
  const state = () => page.evaluate(() => {
    const s = window.__sim;
    return s && {name:s.world.doc.name, z:s.quad.pos.z, y:s.quad.pos.y,
      armed:s.quad.armed, crashed:s.quad.crashed, time:s.quad.time};
  });
  await expect.poll(async ()=>(await state())?.time,{timeout:65000}).toBeGreaterThan(.1);
  const start = await state();
  expect(start.name).toBe('Лужники');
  expect(start.z).toBeCloseTo(66.5,1);
  expect(start.y).toBeGreaterThan(15.6);
  expect(start.crashed).toBe(false);
  await page.screenshot({path:info.outputPath('luzhniki-fpv.png')});
  await page.keyboard.press('KeyP');
  await expect.poll(async ()=>(await state()).armed).toBe(true);
  await page.keyboard.down('KeyW');
  try {
    // Focus loss in the test environment clears held keys (safety behavior);
    // verify the input actually registered before waiting for the takeoff.
    await page.waitForFunction(()=>window.__sim.input.keyboard.throttle>.05,undefined,{timeout:10000});
    await expect.poll(async ()=>(await state()).y,{timeout:35000}).toBeGreaterThan(start.y+.25);
  } finally { await page.keyboard.up('KeyW'); }
  await page.keyboard.press('KeyR');
  await expect.poll(async ()=>(await state()).y).toBeCloseTo(start.y,1);
  expect((await state()).armed).toBe(false);
  expect(errors).toEqual([]);
});
