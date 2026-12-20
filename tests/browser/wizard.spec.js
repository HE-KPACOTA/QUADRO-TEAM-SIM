import { test, expect } from '@playwright/test';

test('Пульт до полёта · выбор USB, авто, мастер, калибровка и потеря связи', async ({ page }) => {
  await page.addInitScript(() => {
    window.firstPad = { id: 'Xbox', index: 0, connected: true, mapping: 'standard',
      axes: [0,0,0,0], buttons: [] };
    window.tx = { id: 'TX16S', index: 2, connected: true, mapping: '',
      axes: [0,0,-1,0,-1,-1,0,0], buttons: [{ pressed: false }] };
    Object.defineProperty(navigator,'getGamepads',{ value: () => [window.firstPad,null,window.tx] });
  });
  await page.goto('/');
  test.skip(!await page.locator('#qm-controls-btn').count(), 'В исходном симуляторе настройки доступны только через паузу');
  const q = id => page.locator('#rc-' + id);
  const move = (i,v) => page.evaluate(([i,v]) => { window.tx.axes[i]=v; }, [i,v]);
  await page.locator('#qm-controls-btn').click();
  await page.locator('#qm-open-controller').click();
  await q('device').selectOption('1');
  await expect(q('device').locator('option:checked')).toContainText('TX16S');
  await page.locator('#rc-axis-reset').locator('xpath=../..').locator('button').click();
  await page.evaluate(() => { window.tx.buttons[0].pressed = true; });
  await expect(q('axis-reset')).toHaveValue('b0');
  await page.evaluate(() => { window.tx.buttons[0].pressed = false; });
  await q('wizard').click();
  await q('next').click();
  for (const [i,axis,value] of [[1,2,1],[2,1,.95],[3,0,-.96],[4,3,.94]]) {
    await expect(q('helper-title')).toContainText(i+'/4');
    await move(axis,value);
  }
  await expect(q('helper')).toBeHidden();
  await expect(q('axis-roll')).toHaveValue('a1');
  await expect(q('axis-pitch')).toHaveValue('a0');
  await expect(q('inv-pitch')).toBeChecked();
  const all = value => page.evaluate(v => window.tx.axes.fill(v, 0, 4), value);
  await all(0);
  await q('calibrate').click();
  await q('next').click();
  await expect(q('next')).toBeDisabled();
  await all(-.80);
  await expect(q('signal-roll')).toHaveText('-80');
  await all(.76);
  await expect(q('next')).toBeEnabled();
  await q('next').click();
  await expect(q('signal-roll')).toHaveText('100');
  await page.evaluate(() => {window.tx.connected = false;});
  await expect(q('save')).toBeDisabled();
  await page.evaluate(() => {window.tx.connected = true;});
  await expect(q('save')).toBeEnabled();
  await q('mode').selectOption('1');
  await q('mode').press('Enter');
  await expect(q('dialog')).toBeHidden();
  await expect(page.locator('#qm-device')).toContainText('TX16S');
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
  await page.locator('#qm-open-controller').click();
  await expect(q('mode')).toHaveValue('1');
  await expect(q('signal-roll')).toHaveText('100');
  await q('defaults').click();
  await expect(q('axis-roll')).toHaveValue('a0');
  await q('back').click();
  await page.locator('#qm-open-controller').click();
  await expect(q('axis-roll')).toHaveValue('a1');
});
