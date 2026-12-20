import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';
import { courses } from '../../src/savok/courses.js';
import { arenaCourses } from '../../src/luzhniki/arenaCourses.js';
import { parkCourses } from '../../src/luzhniki/parkCourses.js';

const venues = [
  {map:'luzhniki', select:'#qf-pad', normal:'field', tracks:[...arenaCourses,...parkCourses]},
  {map:'savok', select:'#qf-point', normal:'bash', tracks:courses},
];
const models = {75:'moth26',130:'pyro',200:'void',330:'vader'};
const drone = (page,id) => page.locator('#fleet [data-drone="'+id+'"]').click();

async function setup(page,width) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({width,height:width===375 ? 812 : 768});
  await page.addInitScript(() => localStorage.setItem('fpvsim.settings.v1',
    JSON.stringify({language:'ru',quality:'low',audio:false,mode:'angle'})));
  await page.goto('/');
  await page.locator('#btn-start').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','ready');
  return errors;
}

test('Подготовка к полёту · все 24 точки гонок и смена класса', async ({page},info) => {
  const errors = await setup(page,1366);
  const start = page.locator('#qf-start');
  for (const {map,select,normal,tracks} of venues) {
    await page.locator('#qf-'+map).click();
    const pad = page.locator(select);
    await expect(pad.locator('option[value^="race:"]')).toHaveCount(12);
    for (const {id,name,mm} of tracks) {
      await pad.selectOption('race:'+id);
      await expect(pad.locator('option:checked')).toHaveText('Точка гонки: '+name+' · '+mm+' мм');
      await expect(page.locator('#qf-name')).toHaveText(name);
      await expect(page.locator('#qf-preview')).toBeVisible();
      await expect(page.locator('#qf-city-image')).toBeHidden();
      await drone(page,mm===200 ? 'pyro' : 'void');
      await expect(start).toBeDisabled();
      await expect(page.locator('#qf-msg')).toContainText(models[mm].toUpperCase());
      await drone(page,models[mm]);
      await expect(start).toBeEnabled();
      await expect(pad).toHaveValue('race:'+id);
      await expect(page.locator('#qf-free')).toHaveAttribute('aria-pressed','true');
    }
    await pad.selectOption('race:'+tracks.find(t=>t.mm===200).id);
    await drone(page,'solovey');
    await expect(start).toBeDisabled();
    await drone(page,'type-r');
    await expect(start).toBeEnabled();
    for (const width of [375,1366]) {
      await page.setViewportSize({width,height:width===375 ? 812 : 768});
      await pad.scrollIntoViewIfNeeded();
      expect(await page.locator('#qf-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      await expect(pad).toBeInViewport({ratio:.99});
      await page.screenshot({path:info.outputPath(map+'-race-'+width+'.png')});
    }
    const open = page.locator('#qf-dialog .qf-race-count:visible');
    const chart = page.locator('#qs-map');
    const original = await pad.inputValue();
    await open.click();
    await chart.locator('[data-mm="75"]').click();
    await page.keyboard.press('Escape');
    await expect(chart).toBeHidden();
    await expect(pad).toHaveValue(original);
    await expect(page.locator('#qf-dialog')).toBeVisible();
    for (const [i,t] of tracks.entries()) {
      await open.click();
      await chart.locator('[data-mm="'+t.mm+'"]').click();
      const pins = chart.locator('.qs-plot button');
      await expect(pins).toHaveCount(3);
      const side = i%2 ? '.qs-list' : '.qs-plot';
      await chart.locator(side+' [data-site="'+t.id+'"]').click();
      await expect(chart).toBeHidden();
      await expect(pad).toHaveValue('race:'+t.id);
      await expect(page.locator('#qf-name')).toHaveText(t.name);
    }
    await pad.selectOption(normal);
    await expect(page.locator('#qf-city-image')).toBeVisible();
    await expect(page.locator('#qf-preview')).toBeHidden();
  }
  expect(errors).toEqual([]);
});

for (const {map,select,tracks} of venues) {
  const track = map==='savok' ? tracks.find(t=>t.id==='factory') : parkCourses.find(t=>t.mm===200);
  test(map+' · SITL у старта «'+track.name+'»', async ({page},info) => {
    test.setTimeout(240000);
    const errors = await setup(page,1100);
    await page.locator('#qf-'+map).click();
    await page.locator(select).selectOption('race:'+track.id);
    await drone(page,'void');
    await page.locator('#qf-start').click();
    await waitForFc(page);
    const badge = page.locator('#savok-trial');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveAttribute('data-mode','join');
    await expect(badge).toContainText(track.name);
    await expect(badge).toContainText('200 мм');
    const start = await page.evaluate(()=>{
      const {quad,timer,trials} = window.__sim;
      return {x:quad.pos.x,z:quad.pos.z,reset:quad.osdReset,crash:quad.crashed,
        timed:!!timer,ids:trials.tracks.map(t=>t.id).sort()};
    });
    expect(start.x).toBeCloseTo(track.spawn.x,2);
    expect(start.z).toBeCloseTo(track.spawn.z,2);
    expect(start).toMatchObject({crash:false,timed:false,ids:tracks.filter(t=>t.mm===200).map(t=>t.id).sort()});
    await page.screenshot({path:info.outputPath(map+'-race-join.png')});
    if (map==='luzhniki') {
      // Observe a visible countdown even on a renderer slower than the FC clock.
      await page.evaluate(()=>{
        const node = document.getElementById('raceCountdown');
        const watch = new MutationObserver(()=>{
          if (!node.hidden && node.getClientRects().length && /^[123]$/.test(node.textContent)) {
            window.sawRaceCountdown = true;
            watch.disconnect();
          }
        });
        watch.observe(node,{attributes:true,childList:true});
      });
      await page.keyboard.press('Space');
      await waitForFc(page,start.reset);
      await page.waitForFunction(()=>window.sawRaceCountdown);
      await expect(page.locator('#raceCountdown')).toBeHidden();
      const race = await page.evaluate(()=>{
        const {trials,timer,quad} = window.__sim;
        return {id:trials.active.id,index:timer.index,time:timer.elapsed,reset:quad.osdReset};
      });
      expect(race).toMatchObject({id:track.id,index:0});
      expect(race.time).toBeGreaterThan(0);
      await page.keyboard.press('r');
      await waitForFc(page,race.reset);
      expect(await page.evaluate(()=>window.__sim.trials.active.id)).toBe(track.id);
      await page.keyboard.press('x');
      await expect(badge).toHaveAttribute('data-mode','join');
      await expect(badge).toContainText(track.name);
      expect(await page.evaluate(()=>[window.__sim.timer,window.__sim.quad.battery.racing])).toEqual([null,false]);
    }
    expect(errors).toEqual([]);
  });
}

test('Лужники · метка внутри арены, приглашение и ARM на MOTH26', async ({page},info) => {
  test.setTimeout(220000);
  const errors = await setup(page,960);
  const clover = arenaCourses.find(t=>t.mm===75);
  await page.locator('#qf-luzhniki').click();
  await drone(page,'moth26');
  await page.locator('#qf-stadium .qf-race-count').click();
  const map = page.locator('#qs-map');
  await expect(map.locator('[data-mm="75"]')).toHaveAttribute('aria-pressed','true');
  await map.locator('.qs-plot button[data-site="'+clover.id+'"]').click();
  await expect(page.locator('#qf-pad')).toHaveValue('race:'+clover.id);
  await page.locator('#qf-start').click();
  await waitForFc(page);
  const badge = page.locator('#savok-trial');
  await expect(badge).toHaveAttribute('data-mode','join');
  await expect(badge).toContainText('Клевер');
  await expect(badge).toContainText('75 мм');
  await page.screenshot({path:info.outputPath('luzhniki-clover-join.png')});
  const reset = await page.evaluate(()=>window.__sim.quad.osdReset);
  await page.keyboard.press('Space');
  await waitForFc(page,reset);
  await page.waitForFunction(()=>window.__sim.timer?.elapsed>0);
  expect(await page.evaluate(()=>window.__sim.trials.active.id)).toBe(clover.id);
  await page.keyboard.press('KeyP');
  await page.waitForFunction(()=>window.__sim.quad.armed && window.__sim.quad.fc.motorCmd.every(m=>m>0));
  expect(errors).toEqual([]);
});
