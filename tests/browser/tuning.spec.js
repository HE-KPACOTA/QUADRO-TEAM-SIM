import { sprint } from '../../map-editor/src/model.js';
import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';

const endpoint = '**/__quadro_bf/status';
const bank = drone => 'quadro.tune.v1.' + drone;

async function ready(page) {
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#qf-start')).toBeEnabled();
}

test('PID · старые локальные банки не подменяют настройки FC и остаются нетронутыми', async ({ page }) => {
  const keys = [bank('pyro'), bank('void')];
  const profiles = [83, 39].map(p => JSON.stringify({ active:0, profiles:[{ pid:{roll:{p}} }] }));
  await page.goto('/');
  await page.evaluate(({ keys, profiles }) => {
    keys.forEach((key, index) => localStorage.setItem(key, profiles[index]));
  }, { keys, profiles });
  await page.reload();
  await page.locator('#btn-start').click();
  await page.locator('#qf-file').setInputFiles({
    name:'sprint.quadro.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(sprint('Спринт'))),
  });
  await page.locator('#qf-race').click();
  for (const id of ['pyro','void','type-r','solovey','vader','moth26']) {
    await page.locator('#fleet [data-drone="' + id + '"]').click();
    await ready(page);
    await expect(page.locator('#qf-fc')).toHaveText('Betaflight SITL');
    await expect(page.locator('#qf-status')).toContainText(/CH5.*CH6.*Acro/);
    await expect(page.locator('#qf-status')).not.toContainText(/Configurator|\bB\b/);
    await expect(page.locator('select#qf-fc, #qt-open, #qt-dialog')).toHaveCount(0);
    await expect(page.locator('#qf-race')).toHaveAttribute('aria-pressed', 'true');
  }
  await page.locator('#qf-back').click();
  await page.reload();
  expect(await page.evaluate(ids => ids.map(id => localStorage.getItem(id)), keys)).toEqual(profiles);
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
});

test('SITL · ошибка сервера, некорректный ответ и занятость блокируют запуск до успешного повтора', async ({ page }) => {
  await page.goto('/');
  const results = [
    { status:503, json:{ready:false} },
    { json:{ready:true} },
    { json:{ready:true, busy:true} },
  ];
  await page.route(endpoint, route => results.length ? route.fulfill(results.shift()) : route.continue());
  await page.locator('#btn-start').click();
  for (const state of ['unavailable','unavailable','busy']) {
    await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', state);
    await expect(page.locator('#qf-start')).toBeDisabled();
    await expect(page.locator('#qf-status')).toContainText(state === 'busy' ? 'занят' : 'bf:setup');
    await page.locator('#qf-retry').click();
  }
  await ready(page);
  await expect(page.locator('#qf-retry')).toBeHidden();
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
});

test('SITL · проверка сервера при запуске ловит занятую сессию и сохраняет карту и дрон', async ({ page }) => {
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('[data-drone="void"]').click();
  await page.locator('#qf-drift').click();
  await expect(page.locator('#qf-drift')).toHaveAttribute('aria-pressed','true');
  await ready(page);
  await page.route(endpoint, route => route.fulfill({ json:{ready:true, busy:true} }), { times:1 });
  await page.locator('#qf-start').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state', 'busy');
  await expect(page.locator('#qf-start')).toBeDisabled();
  await expect(page.locator('#qf-dialog')).toBeVisible();
  expect(await page.evaluate(() => typeof window.__sim)).toBe('undefined');
  await page.locator('#qf-retry').click();
  await ready(page);
  await expect(page.locator('#qf-drift')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-drone="void"]')).toHaveAttribute('aria-pressed','true');
});

test('SITL · перед полётом доступны команды ARM и режима на трёх языках при ширине 370 пикселей', async ({ page }) => {
  await page.setViewportSize({ width:370, height:720 });
  await page.goto('/');
  for (const [lang, word] of [['ru','Готов к полёту'], ['be','Гатовы да палёту'], ['en','Ready']]) {
    await page.locator('#qm-options-btn').click();
    await page.locator('#qm-language-' + lang).check();
    await page.locator('#qm-done').click();
    await page.locator('#btn-start').click();
    await ready(page);
    await expect(page.locator('#qf-status')).toContainText(word);
    await expect(page.locator('#qf-status')).toContainText(/CH5.*CH6.*Acro/);
    await expect(page.locator('#qf-status')).not.toContainText(/Configurator|\bB\b/);
    expect(await page.locator('#qf-dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.locator('#qf-start').click({ trial:true });
    await page.locator('#qf-back').click();
  }
});

test('SITL · B не вызывает настройку в полёте, пауза блокирует клавиши и сохраняет состояние FC', async ({ page }) => {
  test.setTimeout(190_000);
  const attempts = [];
  page.on('websocket', socket => {
    if (socket.url().endsWith('/__quadro_bf/bench')) attempts.push('bench');
    if (socket.url().endsWith('/__quadro_bf/flight')) socket.on('framesent', ({payload}) => {
      if (JSON.parse(payload).type === 'config') attempts.push('config');
    });
  });
  await page.setViewportSize({ width:760, height:480 });
  await page.addInitScript(() => localStorage.setItem('fpvsim.settings.v1',
    JSON.stringify({ quality:'low', mode:'acro', audio:false })));
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('[data-drone="void"]').click();
  await page.locator('#qf-drift').click();
  await expect(page.locator('#qf-drift')).toHaveAttribute('aria-pressed', 'true');
  await ready(page);
  await page.locator('#qf-start').click();
  await waitForFc(page);
  const banner = page.locator('#bf-status');
  const read = () => page.evaluate(() => {
    const { quad:q, rig } = window.__sim;
    return { time:q.time, reset:q.osdReset, mode:q.mode, armed:q.armed, camera:rig.mode };
  });
  const initial = await read();
  expect(initial).toMatchObject({ mode:'acro', armed:false, camera:'fpv' });
  await page.keyboard.press('KeyB');
  await expect(banner).toContainText(/CH5/);
  await expect(banner).not.toContainText(/ws:\/\/|tcp:\/\/|Configurator/);
  await waitForFc(page);
  await expect.poll(async () => (await read()).time).toBeGreaterThan(initial.time);
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('#qt-pause, #qt-dialog')).toHaveCount(0);
  await expect(page.locator('#menu')).toContainText('Betaflight SITL');
  for (const id of ['set-rcrate','set-super','set-expo']) {
    await expect(page.locator('#' + id)).toBeHidden();
  }
  expect(await page.locator('#set-mode option').evaluateAll(nodes => nodes.map(n => n.value).sort()))
    .toEqual(['acro','angle']);
  // Queued SITL samples can be applied long after the pause request under
  // load; the clock is frozen only once the FC reports running=false.
  await page.waitForFunction(() => {
    const { quad } = window.__sim;
    return quad.fc && quad.fc.running === false;
  }, undefined, { timeout: 30_000 });
  const frozen = await read();
  for (const key of ['KeyB','KeyP','KeyM','KeyC']) await page.keyboard.press(key);
  await page.waitForTimeout(500);
  expect(await read()).toEqual(frozen);
  await expect(banner).not.toContainText(/ws:\/\/|tcp:\/\/|Configurator/);
  expect(attempts).toEqual([]);
  await page.locator('#btn-resume').click();
  await expect.poll(async () => (await read()).time).toBeGreaterThan(frozen.time);
  expect(await read()).toMatchObject({ reset:initial.reset, mode:'acro', armed:false, camera:'fpv' });
});

test('Режимы SITL · старые Hover и Horizon не попадают в управляющие каналы', async ({ page }) => {
  await page.goto('/');
  for (const mode of ['hover', 'horizon']) {
    await page.evaluate(mode => localStorage.setItem('fpvsim.settings.v1', JSON.stringify({mode})), mode);
    await page.reload();
    await page.locator('#qm-options-btn').click();
    const field = page.locator('#qm-mode');
    expect(await field.locator('option').evaluateAll(nodes => nodes.map(n => n.value).sort()))
      .toEqual(['acro','angle']);
    await expect(field).toHaveValue('angle');
    await field.selectOption('acro');
    await page.locator('#qm-done').click();
    expect(await page.evaluate(() => JSON.parse(localStorage['fpvsim.settings.v1']).mode)).toBe('acro');
  }
});
