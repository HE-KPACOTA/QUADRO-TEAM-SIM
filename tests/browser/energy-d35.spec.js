import { test, expect } from '@playwright/test';

test.use({
  viewport: { width: 1540, height: 1180 },
  locale: 'ru-RU',
  userAgent: 'Mozilla/5.0 (Macintosh) Chrome/145.0.0.0 Electron/41.0.0 Safari/537.36 QuadroDesktop/1.5.1',
});

const d35 = [{ k: 'bat', id: 'D35' }];
const go = (page, cmd) => page.locator('[data-gr="' + cmd + '"]:visible').first().click();
const energy = (page, cmd) => page.locator('[data-e="' + cmd + '"]:visible').first().click();

async function expectLabels(page, damaged, healthy) {
  const tile = id => page.locator('#energyMount [data-e="pick:' + id + '"]');
  await expect(tile(damaged)).toContainText('D35');
  await expect(tile(healthy)).not.toContainText('D35');
}

async function expectPack(page, id, issues = []) {
  await expect.poll(() => page.evaluate(() => {
    const session = window.hangarSession;
    if (!session?.status().ok) return session?.status().hint;
    const { energy, setup } = session.snapshot();
    return { id: energy.id, issues: setup.issues };
  })).toEqual({ id, issues });
}

async function mount(page, id, issues = []) {
  await energy(page, 'pick:' + id);
  await energy(page, 'mount');
  await expectPack(page, id, issues);
}

async function damage(page, id) {
  await page.evaluate(() => {
    window.flightContext.issue('bat', 'D35', 'Повышено сопротивление АКБ');
    window.flightContext.refresh();
  });
  await expectPack(page, id, d35);
}

async function openEnergy(page) {
  await page.locator('#fleet-hangar-pro').click();
  await page.waitForURL(/quadro-hangar/);
  await go(page, 'dest:energy');
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('quadro.intro.enabled.v1', '0');
    localStorage.setItem('fpvsim.settings.v1', JSON.stringify({ quality: 'low', audio: false, language: 'ru' }));
  });
  await page.goto('/');
  await page.locator('[data-pro-go=garage]:visible').first().click();
  await page.locator('#fleet [data-drone=pyro]').click();
  await openEnergy(page);
  await expectPack(page, 'QT-031');
  await damage(page, 'QT-031');
});

test('Energy Lab · D35 не попадает в вылет с другой АКБ и возвращается с исходной', async ({ page }) => {
  await expectLabels(page, 'QT-031', 'QT-033');
  await energy(page, 'detail');
  await expect(page.locator('#qmodal')).toContainText('D35 · Повышенное сопротивление АКБ');
  await energy(page, 'close');
  await mount(page, 'QT-033');
  await expectLabels(page, 'QT-031', 'QT-033');
  if (process.env.QUADRO_ENERGY_CAPTURE === '1') {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({path:'docs/desktop/energy/swap.jpg',quality:86,animations:'disabled'});
  }
  await energy(page, 'detail');
  await expect(page.locator('#qmodal')).not.toContainText('D35');
  await energy(page, 'close');
  await page.locator('#quadro-h8 .h-apply').click();
  await expect(page.locator('#fleet-builds')).toHaveValue('h8-pyro');
  const sent = await page.evaluate(() => JSON.parse(localStorage.getItem('quadro.hangar.8.history')).pyro.dispatch);
  expect(sent.energy.id).toBe('QT-033');
  expect(sent.setup.issues).toEqual([]);

  await openEnergy(page);
  await expectPack(page, 'QT-033');
  await expectLabels(page, 'QT-031', 'QT-033');
  await mount(page, 'QT-031', d35);
  await page.reload();
  await expectPack(page, 'QT-031', d35);
});

test('Energy Lab · снятие и ремонт АКБ не стирают D35 у другого экземпляра', async ({ page }) => {
  await energy(page, 'eject');
  await expect(page.locator('#quadro-h8 .h-apply')).toBeDisabled();
  await mount(page, 'QT-033');
  await damage(page, 'QT-033');
  await mount(page, 'QT-031', d35);
  for (const cmd of ['dest:check', 'dest:diagnostics', 'full']) await go(page, cmd);
  await expect(page.locator('[data-gr="fix"]:visible').first()).toContainText('Обслужить АКБ QT-031');
  await go(page, 'fix');
  await go(page, 'verify');
  await expectPack(page, 'QT-031');

  await go(page, 'dest:energy');
  await expectLabels(page, 'QT-033', 'QT-031');
  await mount(page, 'QT-033', d35);
  await mount(page, 'QT-031');
});

test('Energy Lab · станция снимает повреждённую АКБ и сохраняет её D35', async ({ page }) => {
  await energy(page, 'dock');
  await expect(page.locator('#quadro-h8 .h-apply')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('quadro.hangar.8.history')).pyro;
    return s.p.bat.defects;
  })).toEqual([]);
  await energy(page, 'release');
  await mount(page, 'QT-033');
  await expectLabels(page, 'QT-031', 'QT-033');
  await mount(page, 'QT-031', d35);
});
