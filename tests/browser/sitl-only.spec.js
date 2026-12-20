import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

test('SITL · обрыв связи при ARM останавливает сеанс и оставляет доступ в главное меню', async ({page}) => {
  let disconnect;
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Relay the actual FC data both ways until the pilot arms the selected model.
  await page.routeWebSocket('**/__quadro_bf/flight', client => {
    const server = client.connectToServer();
    disconnect = () => Promise.all([client.close({code:4001}),server.close({code:4001})]);
  });
  await page.setViewportSize({width:720,height:420});
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('#qf-sprint').click();
  await page.locator('[data-drone="void"]').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','ready');
  await page.locator('#qf-start').click();
  await waitForFc(page);
  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => window.__sim.quad.armed && window.__sim.quad.fc.motorCmd.every(m => m > 0));
  await disconnect();
  await expect(page.locator('#bf-status[role="alert"]')).toContainText('Сеанс прерван');
  const frozen = await page.evaluate(() => window.__sim.quad.time);
  for (const key of ['KeyP','KeyW','KeyR','KeyB']) await page.keyboard.press(key);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => {
    const q = window.__sim.quad;
    return [q.time,q.armed,q.motor,q.vel.length(),q.fc,q.sitl];
  })).toEqual([frozen,false,0,0,null,true]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#qf-home')).toBeVisible();
  await page.locator('#qf-home').click();
  await expect(page.locator('#btn-start')).toBeVisible();
  expect(errors).toEqual([]);
});

test('SITL · пауза дольше пяти секунд допустима, зависание потока полёта останавливает сеанс', async ({page}) => {
  let stall;
  await page.routeWebSocket('**/__quadro_bf/flight', client => {
    const server = client.connectToServer();
    // Drop flight samples only. Keep the WebSocket and the OSD stream alive.
    stall = () => server.onMessage(message => {
      if (JSON.parse(message).type !== 'state') client.send(message);
    });
  });
  await page.setViewportSize({width:720,height:420});
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('#qf-sprint').click();
  await page.locator('[data-drone="void"]').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','ready');
  await page.locator('#qf-start').click();
  await waitForFc(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeVisible();
  await page.waitForFunction(() => window.__sim.quad.fc?.running === false, null, {timeout:10000});
  const pausedTime = await page.evaluate(() => window.__sim.quad.time);
  await page.waitForTimeout(5500);
  expect(await page.evaluate(() => window.__sim.quad.time)).toBe(pausedTime);
  await page.keyboard.press('Escape');
  await page.waitForFunction(t => window.__sim.quad.time > t+.25,pausedTime);
  stall();
  await expect(page.locator('#bf-status[role="alert"]')).toContainText('Нет новых данных от SITL');
  expect(await page.evaluate(() => window.__sim.quad.fc)).toBeNull();
});
