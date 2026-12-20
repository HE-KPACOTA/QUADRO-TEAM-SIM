// Use a clean, temporary browser context with the project's local Vite server.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const url = process.argv[2] || 'http://127.0.0.1:5173/map-editor/index.html';
const browser = await chromium.launch({ executablePath: process.env.FPV_CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  page.setDefaultTimeout(75000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const q = s => page.locator(s);
  const key = name => page.keyboard.press(name);
  const pilot = q('#flying .qosd-layer [data-field="pilot"]');
  const old = q('#reticle:visible, #alt:visible, #speed:visible');
  async function leave() {
    await key('Escape');
    await q('#flying').waitFor({ state: 'hidden' });
    assert.equal(await q('#qosd-flight, #flying.qosd-replaced').count(), 0);
  }
  await page.goto(url);
  await q('#load').waitFor({ state: 'hidden' });
  await q('#files').click();
  const race = await q('[data-new=sprint]').count() !== 0;
  await q(race ? '[data-new=sprint]' : '[data-new=flat]').click();
  await q('#fly').click();
  await q('#flying').waitFor();
  assert.equal(await old.count(), 3);
  assert.equal(await pilot.count(), 0);
  await leave();

  // Use the second profile to catch an accidental hard-coded race preset.
  await page.evaluate(() => localStorage.setItem('quadro.osd.v1', JSON.stringify({
    version: 1, active: 1, profiles: [{}, { pilot: 'TRACK-OSD', units: 'imperial' }, { enabled: false }],
  })));
  for (const button of race ? ['#raceGo', '#fly'] : ['#fly']) {
    if (button === '#raceGo') {
      // Capture the first displayed frame, before expensive layout checks.
      await page.evaluate(() => {
        const counter = document.getElementById('raceCountdown');
        const capture = new MutationObserver(() => {
          if (counter.hidden || !counter.textContent) return;
          window.openingClock = [counter.textContent, document.getElementById('raceTime').textContent];
          capture.disconnect();
        });
        capture.observe(counter, {childList:true, attributes:true});
      });
    }
    await q(button).click();
    await pilot.waitFor();
    assert.equal(await pilot.textContent(), 'TRACK-OSD');
    assert.equal(await old.count(), 0);
    const center = await q('#qosd-flight [data-field="cross"]').evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return Math.hypot(x + width / 2 - innerWidth / 2, y + height / 2 - innerHeight / 2);
    });
    assert.ok(center < 1, 'OSD crosshair shifted by ' + center + ' px');
    assert.match(await q('#qosd-flight [data-field="speed"]').textContent(), /mph/);
    if (button === '#raceGo') {
      await q('#raceHud[data-next=start]').waitFor();
      assert.deepEqual(await page.evaluate(() => window.openingClock), ['3', '00:00.000']);
      await q('#raceCountdown').waitFor({ state: 'hidden' });
      assert.notEqual(await q('#raceTime').textContent(), '00:00.000');
    } else assert.ok(await q('#raceHud').isHidden());
    const meter = '#qosd-flight [data-field="throttle"]';
    await key('f');
    await page.keyboard.down('w');
    await page.waitForFunction(s => parseInt(document.querySelector(s).textContent, 10) > 0, meter);
    await page.keyboard.up('w');
    await q('#restart').click();
    await page.waitForFunction(s => document.querySelector(s).textContent === '0%', meter);
    await leave();
  }

  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('quadro.osd.v1'));
    p.active = 2;
    localStorage.setItem('quadro.osd.v1', JSON.stringify(p));
  });
  await q(race ? '#raceGo' : '#fly').click();
  await q('#flying').waitFor();
  assert.equal(await old.count(), 0);
  assert.equal(await pilot.count(), 0);
  if (race) await q('#raceHud[data-next=start]').waitFor();
  await leave();
  assert.deepEqual(errors, []);
  console.log('PASS · map OSD, original indicators, profile, crosshair, telemetry, reset, cleanup, OSD off' +
    (race ? ', race timer' : ''));
} finally {
  await browser.close();
}
