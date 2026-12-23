import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

test('Лужники · приглашение, привязка класса, отсчёт, пауза, ARM и возврат в полёт', async ({page},info) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({width:980,height:600});
  await page.addInitScript(() => localStorage.setItem('fpvsim.settings.v1',
    JSON.stringify({language:'ru',quality:'low',audio:false,mode:'angle'})));
  await page.goto('/');
  const q = id => page.locator('#'+id);
  await q('btn-start').click();
  await q('qf-luzhniki').click();
  await q('qf-pad').selectOption('field');
  await page.locator('#fleet [data-drone=solovey]').click();
  await expect(q('qf-msg')).toContainText('без гоночного класса');
  await page.locator('#fleet [data-drone=void]').click();
  await expect(q('qf-msg')).toContainText('пробел');
  await q('qf-pad').selectOption('race:luz-main-200');
  await expect(q('qf-controller')).toHaveAttribute('data-state','ready');
  await q('qf-start').click();
  await waitForFc(page);
  const badge = q('savok-trial');
  await expect(badge).toHaveAttribute('data-mode','join',{timeout:85000});
  await expect(badge).toContainText('Тройной каскад');
  await expect(badge).toContainText('200 мм');
  await expect(q('raceHud')).toBeHidden();
  expect(await page.evaluate(() => window.__sim.trials.tracks.map(track=>track.mm))).toEqual([200,200,200]);
  await page.screenshot({path:info.outputPath('luz-join.png')});
  await page.keyboard.press('Escape');
  await expect(q('menu')).toBeVisible();
  expect(await page.evaluate(()=>window.__sim.timer)).toBeNull();
  await page.keyboard.press('Escape');
  await expect(badge).toBeVisible();
  await page.keyboard.press('Shift+Space');
  expect(await page.evaluate(()=>window.__sim.timer)).toBeNull();
  // Capture the visible countdown in the browser so that slow test drivers
  // cannot miss it between separate key and locator calls.
  const watchCounter = () => page.evaluate(() => {
    window.visibleCountdown = false;
    const node = document.getElementById('raceCountdown');
    const watch = new MutationObserver(() => {
      if (!node.hidden && node.getClientRects().length && /^[123]$/.test(node.textContent)) {
        window.visibleCountdown = true;
        watch.disconnect();
      }
    });
    watch.observe(node, {attributes:true, childList:true});
  });
  const sawCounter = () => page.waitForFunction(()=>window.visibleCountdown);
  const initialReset = await page.evaluate(()=>window.__sim.quad.osdReset);
  await watchCounter();
  // Send an early P on the same event turn as the accepted Space. On slow
  // software renderers even one Playwright round trip can outlast 3 seconds.
  await page.evaluate(() => {
    window.addEventListener('keydown', event => {
      if (event.code !== 'Space' || !window.__sim.timer?.counting) return;
      for (const type of ['keydown', 'keyup']) {
        window.dispatchEvent(new KeyboardEvent(type, {code:'KeyP', key:'p'}));
      }
      window.earlyArmSent = window.__sim.input.keyboard.edges.arm;
    }, {once:true});
  });
  await page.keyboard.press('Space');
  expect(await page.evaluate(()=>window.earlyArmSent)).toBe(true);
  await waitForFc(page,initialReset);
  await sawCounter();
  await expect(q('raceCountdown')).toBeHidden();
  expect(await page.evaluate(()=>{
    const {quad,timer,trials}=window.__sim;
    return [trials.active.mm,timer.index,quad.battery.racing,quad.armed,quad.fc.motorCmd];
  })).toEqual([200,0,true,false,[0,0,0,0]]);
  await page.screenshot({path:info.outputPath('luz-first-gate.png')});
  await page.keyboard.press('p');
  await page.waitForFunction(()=>window.__sim.quad.armed && window.__sim.quad.fc.motorCmd.every(m=>m>0));
  // Race time follows the FC clock. Consumption is based on the simulated
  // current and telemetry, including any disarmed draw during the countdown.
  const sample = () => page.evaluate(()=>{
    const {quad,timer}=window.__sim;
    const {fraction,usedMah,capacityMah}=quad.battery;
    return {seconds:quad.fc.timeS,elapsed:timer.elapsed,fraction,usedMah,capacityMah};
  });
  const a = await sample();
  await page.waitForFunction(t=>window.__sim.quad.fc.timeS>t+.25,a.seconds);
  const b = await sample();
  expect(a.capacityMah).toBe(1400);
  expect(a.fraction).toBeGreaterThan(.95);
  expect(b.elapsed-a.elapsed).toBeCloseTo(b.seconds-a.seconds,6);
  expect(b.usedMah).toBeGreaterThan(a.usedMah);
  expect(b.fraction).toBeLessThan(a.fraction);
  expect(b.fraction).toBeCloseTo(1-b.usedMah/b.capacityMah,8);
  await page.keyboard.press('Escape');
  await expect(q('menu')).toBeVisible();
  const reading = () => page.evaluate(()=>[window.__sim.timer.elapsed,window.__sim.quad.battery.fraction]);
  // Queued SITL samples can be applied long after the pause request under
  // load; the clock is frozen only once the FC reports running=false.
  await page.waitForFunction(()=>{
    const {quad}=window.__sim;
    return quad.fc&&quad.fc.running===false;
  },undefined,{timeout:30000});
  const freeze = await reading();
  const screen = q('bf-osd');
  await expect(screen).toHaveAttribute('data-video','hdzero');
  await expect(screen).toHaveAttribute('width','1280');
  await screen.evaluate(el => { window.pausedHdFrame = el.toDataURL(); });
  await page.waitForTimeout(300);
  expect(await reading()).toEqual(freeze);
  expect(await screen.evaluate(el => window.pausedHdFrame === el.toDataURL())).toBe(true);
  await page.keyboard.press('Escape');
  await watchCounter();
  const reset = await page.evaluate(()=>window.__sim.quad.osdReset);
  await page.keyboard.press('r');
  await waitForFc(page,reset);
  await sawCounter();
  await page.keyboard.press('x');
  await expect(q('raceHud')).toBeHidden();
  await expect(q('raceCountdown')).toBeHidden();
  await expect(q('guides')).toBeHidden();
  await expect(badge).toHaveAttribute('data-mode','join');
  expect(await page.evaluate(()=>[window.__sim.timer,window.__sim.quad.battery.racing,window.__sim.quad.armed]))
    .toEqual([null,false,false]);
  await page.keyboard.press('g');
  await page.keyboard.press('g');
  await expect(badge).toHaveAttribute('data-mode','nav');
  await expect(badge).toContainText('Фактория');
  await page.keyboard.press('Space');
  expect(await page.evaluate(()=>window.__sim.timer)).toBeNull();
  await page.keyboard.press('g');
  await page.keyboard.press('g');
  await expect(badge).toHaveAttribute('data-mode','join');
  expect(errors).toEqual([]);
});
