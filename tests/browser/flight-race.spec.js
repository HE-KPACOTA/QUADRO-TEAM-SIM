import { sprint } from '../../map-editor/src/model.js';
import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';
import { generate, obj } from '../../map-editor/src/model.js';
import { assign } from '../../map-editor/src/race/course.js';

// Capture the restart presentation independently of Playwright round trips.
// By the time the new controller is running, the next digit may be visible.
async function restartRace(page) {
  const previous = await page.evaluate(() => {
    const n = window.__sim.quad.osdReset;
    const counter = document.getElementById('raceCountdown');
    window.restartHud = null;
    const observer = new MutationObserver(() => {
      if (window.__sim.quad.osdReset <= n || counter.hidden || !counter.getClientRects().length) return;
      window.restartHud = [counter.textContent, document.getElementById('raceTime').textContent,
        document.getElementById('raceHud').dataset.next];
      observer.disconnect();
    });
    observer.observe(counter, {childList:true, attributes:true});
    return n;
  });
  await page.keyboard.press('r');
  await waitForFc(page,previous);
  await expect.poll(()=>page.evaluate(()=>window.restartHud)).toEqual(['3','00:00.000','start']);
  expect(await page.evaluate(()=>window.__sim.quad.armed)).toBe(false);
}

test('Гонка на карте из файла · отсчёт, пауза, старт, КП, финиш и перезапуск', async ({page}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({width:860,height:540});
  await page.addInitScript(() => {
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({quality:'low'}));
    localStorage.setItem('quadro.editor.v1.draft','unchanged');
  });
  const doc = generate('flat','Вертикальный спринт');
  for (const [i, role] of ['start','cp','finish'].entries()) {
    const gate = obj('14-champ-launch',0,0,{y:i*4});
    doc.list.push(gate);
    assign(doc,gate,0,role);
  }
  const q = s=>page.locator(s);
  const upload = map => q('#qf-file').setInputFiles({
    name:'race.quadro.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map)),
  });
  await page.goto('/');
  await q('#btn-start').click();
  await expect(q('#qf-controller')).toHaveAttribute('data-state','ready');
  await upload({...doc,water:1});
  await expect(q('#qf-race')).toBeEnabled();
  await q('#qf-start').click();
  await expect(q('#qf-msg')).toContainText('под водой');
  await expect(q('#qf-start')).toBeDisabled();
  await upload(doc);
  await q('#qf-race').click();
  await page.evaluate(() => {
    const counter = document.getElementById('raceCountdown');
    window.digits = [];
    new MutationObserver(() => {
      if (!counter.hidden) window.digits.push([counter.textContent,document.getElementById('raceTime').textContent]);
    }).observe(counter, {childList:true});
  });
  await q('#qf-start').click();
  await waitForFc(page);
  await expect(q('#raceCountdown')).toBeVisible();
  expect(await page.evaluate(()=>window.__sim.timer.counting)).toBe(true);
  await page.keyboard.press('f');
  await expect(q('#raceCountdown')).toBeHidden();
  expect(await page.evaluate(()=>window.__sim.quad.armed)).toBe(false);
  const digits=await page.evaluate(()=>window.digits);
  expect(digits.map(([digit])=>digit)).toEqual(['3','2','1','0']);
  expect(digits[1][1]).toBe('00:00.000');
  await expect(q('#raceHud')).toHaveAttribute('data-next','start');
  await expect(q('#raceTime')).not.toHaveText('00:00.000');
  await page.keyboard.press('Escape');
  await expect(q('#menu')).toBeVisible();
  const elapsed = () => page.evaluate(()=>window.__sim.timer.elapsed);
  // Queued SITL samples can be applied long after the pause request under
  // load; the clock is frozen only once the FC reports running=false.
  await page.waitForFunction(()=>{
    const {quad}=window.__sim;
    return quad.fc&&quad.fc.running===false;
  },undefined,{timeout:30000});
  const paused = await elapsed();
  await page.waitForTimeout(500);
  expect(await elapsed()).toBe(paused);
  await page.keyboard.press('Escape');
  await expect.poll(elapsed).toBeGreaterThan(paused);
  await page.keyboard.press('f');
  await page.waitForFunction(()=>window.__sim.quad.armed && window.__sim.quad.fc.motorCmd.every(m=>m>0));
  await page.keyboard.down('w');
  await expect(q('#raceHud')).toHaveAttribute('data-next','done',{timeout:45000});
  await page.keyboard.up('w');
  const end = await elapsed();
  const splits = await page.evaluate(()=>window.__sim.timer.splits);
  expect(splits).toHaveLength(3);
  expect(splits[0]).toBeGreaterThan(paused);
  expect(splits[1]).toBeGreaterThan(splits[0]);
  expect(splits[2]).toBeGreaterThan(splits[1]);
  expect(splits[2]).toBe(end);
  await page.waitForTimeout(400);
  expect(await elapsed()).toBe(end);
  await restartRace(page);
  expect(await page.evaluate(()=>localStorage.getItem('quadro.editor.v1.draft'))).toBe('unchanged');
  await page.keyboard.press('Escape');
  await q('#qf-home').click();
  await expect(q('#btn-start')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Спринт · расстояние и сторона входа считаются от дрона в FPV, Chase и LOS', async ({page}) => {
  await page.setViewportSize({width:840,height:510});
  await page.addInitScript(() => {
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({quality:'low'}));
    const fill = CanvasRenderingContext2D.prototype.fillText;
    window.gateHints = {};
    CanvasRenderingContext2D.prototype.fillText = function(text,...args) {
      if (this.canvas.id==='guides' && window.__sim) {
        window.gateHints[window.__sim.rig.mode]=text;
      }
      return fill.call(this,text,...args);
    };
  });
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('#qf-file').setInputFiles({
    name:'sprint.quadro.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(sprint('Спринт'))),
  });
  await page.locator('#qf-race').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','ready');
  await page.locator('#qf-start').click();
  await waitForFc(page);
  await expect(page.locator('#raceCountdown')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeVisible();
  const remaining = () => page.evaluate(()=>[window.__sim.timer.countdown,window.__sim.quad.time]);
  // Queued SITL samples can be applied long after the pause request under
  // load; the clock is frozen only once the FC reports running=false.
  await page.waitForFunction(()=>{
    const {quad}=window.__sim;
    return quad.fc&&quad.fc.running===false;
  },undefined,{timeout:30000});
  const frozen = await remaining();
  expect(frozen[0]).toBeGreaterThan(0);
  await page.waitForTimeout(1150);
  expect(await remaining()).toEqual(frozen);
  await page.keyboard.press('Escape');
  for (const mode of ['fpv','chase','los']) {
    if (mode!=='fpv') await page.keyboard.press('c');
    await expect.poll(()=>page.evaluate(k=>window.gateHints[k],mode)).toMatch(/^СТАРТ\s+·\s+7 м$/);
  }
  await page.keyboard.press('Escape');
  await page.locator('#set-language-en').check();
  await restartRace(page);
  await expect(page.locator('#raceTarget')).toHaveText('Start');
});
