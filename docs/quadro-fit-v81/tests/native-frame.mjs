// Native client regression: the fixed hangar shell (#quadro-h8.h8-native)
// must not cover the frame studio header row (Импорт DXF, ← Мой борт).
// Covers direct entry to the frame studio without opening the print lab.
import { readFileSync as file } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const req = createRequire(resolve('package.json'))
let chromium
try { chromium = req('playwright').chromium } catch { chromium = req('@playwright/test').chromium }
import { build } from 'esbuild'

const html = file('quadro-hangar-v8.html', 'utf8')
const host = file('src/hangar/host.js', 'utf8')
const bundle = await build({ stdin: { contents: host, resolveDir: resolve('src/hangar'), loader: 'js' }, format: 'esm', bundle: true, write: false, outfile: 'host.js' })
const asset = ext => bundle.outputFiles.find(f => f.path.endsWith(ext)).text
const main = '<html><head><link rel="stylesheet" href="/host.css"></head><body><button id="vader-a">VADER-A</button><script type=module>import {openHangar,desktopReturn} from "./src/hangar/host.js";window.boot=await desktopReturn()||"init";for(const el of document.querySelectorAll("button"))el.onclick=()=>openHangar(el.id,null,null,{pilot:123})</script></body></html>'
const browser = await chromium.launch({ executablePath: process.env.FIT_BROWSER || undefined, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, userAgent: 'Mozilla/5.0 (Macintosh) Electron/34.0 Test' })
const errors = []
page.on('pageerror', err => { errors.push(err.message); console.log('pageerror', err.toString(), err.stack?.slice(0, 500)) })
page.on('console', m => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 300)) })
page.setDefaultTimeout(45000)
await page.route('http://localhost:5566/**', async route => {
  const path = new URL(route.request().url()).pathname
  if (path === '/src/hangar/desktop.js') return route.fulfill({ contentType: 'text/javascript', body: file('src/hangar/desktop.js', 'utf8') })
  if (path === '/src/hangar/host.js') return route.fulfill({ contentType: 'text/javascript', body: asset('.js') })
  if (path === '/host.css') return route.fulfill({ contentType: 'text/css', body: asset('.css') })
  await route.fulfill({ contentType: 'text/html', body: path === '/' ? main : html.replace('</head>', '<link rel="stylesheet" href="/host.css"></head>') })
})
const studio = () => page.evaluate(() => {
  const el = document.querySelector('#cutstudio')
  if (!el) return null
  const root = el.shadowRoot
  const shell = document.querySelector('#quadro-h8.h8-native')
  const btns = [...root.querySelectorAll('header button[data-a]')].map(b => {
    const r = b.getBoundingClientRect()
    return { a: b.dataset.a, text: b.textContent.trim().slice(0, 26), disabled: b.disabled, visible: r.width > 0 && r.height > 0, top: Math.round(r.top) }
  })
  return {
    hidden: el.hidden,
    studioTop: Math.round(el.getBoundingClientRect().top),
    shellBottom: shell ? Math.round(shell.getBoundingClientRect().bottom) : null,
    btns
  }
})
// elementFromPoint does not pierce these shadow roots in the headless
// shell, so clickability is proven with real (shadow-aware) mouse input.
try {
  await page.goto('http://localhost:5566/')
  await page.locator('#vader-a').click()
  await page.waitForURL(/quadro-hangar/)
  await page.waitForFunction(() => !!window.printReady && document.querySelector('#quadro-h8.h8-native span') && !document.querySelector('#quadro-h8.h8-native span').textContent.includes('Открываем'))
  // Direct entry: production -> Цех рам, without opening the print lab.
  await page.locator('#reliability [data-gr="dest:production"]').first().click()
  await page.locator('#reliability [data-gr="dest:frame"]').first().click()
  await page.waitForTimeout(500)
  let s = await studio()
  assert.ok(s, 'frame studio not open')
  assert.equal(s.hidden, false)
  assert.ok(s.studioTop >= s.shellBottom, 'studio header must start below the shell · ' + JSON.stringify({ studioTop: s.studioTop, shellBottom: s.shellBottom }))
  const byA = a => s.btns.find(b => b.a === a)
  const imp = byA('import'), back = byA('back')
  assert.ok(imp?.visible && !imp.disabled, 'Импорт DXF visible · ' + JSON.stringify(imp))
  assert.ok(back?.visible && !back.disabled, '← Мой борт visible · ' + JSON.stringify(back))
  // Import opens the DXF dialog with the file input. A Playwright click
  // fails with "intercepts pointer events" if the shell still covers it.
  await page.locator('#cutstudio button[data-a="import"]').first().click()
  await page.waitForTimeout(300)
  const dlg = await page.evaluate(() => {
    const d = document.querySelector('#cutstudio').shadowRoot.querySelector('dialog')
    return { open: d?.open, title: d?.textContent?.slice(0, 40), upload: !!d?.querySelector('#upload') }
  })
  assert.ok(dlg.open && dlg.upload, 'import dialog with file input · ' + JSON.stringify(dlg))
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  // Back returns to the board (reliability panel, diagnostics tab).
  await page.locator('#cutstudio button[data-a="back"]').first().click()
  await page.waitForTimeout(500)
  const after = await page.evaluate(() => ({
    hidden: document.querySelector('#cutstudio')?.hidden,
    relHidden: document.getElementById('reliability')?.hidden
  }))
  assert.deepEqual(after, { hidden: true, relHidden: false }, 'back leaves the frame studio · ' + JSON.stringify(after))
  // Reopen: the offset survives the roundtrip.
  await page.locator('#reliability [data-gr="dest:production"]').first().click()
  await page.locator('#reliability [data-gr="dest:frame"]').first().click()
  await page.waitForTimeout(400)
  s = await studio()
  assert.ok(s.studioTop >= s.shellBottom, 'offset after reopen')
  // The shell exit path stays usable from a non-busy state (studio closed).
  await page.locator('#cutstudio button[data-a="back"]').first().click()
  await page.waitForTimeout(300)
  await page.locator('#reliability [data-gr="dest:production"]').first().click()
  console.log('DBG before h-back:', await page.evaluate(() => ({
    ticket: sessionStorage.getItem('quadro.h8.ticket'),
    studioHidden: document.querySelector('#cutstudio')?.hidden,
    relHidden: document.getElementById('reliability')?.hidden
  })))
  await page.locator('#quadro-h8 .h-back').click()
  await page.waitForURL('http://localhost:5566/')
  await page.waitForTimeout(300)
  console.log('DBG after:', await page.evaluate(() => ({ boot: window.boot, route: sessionStorage.getItem('quadro.h8.route') })))
  assert.equal(await page.evaluate(() => window.boot)?.pilot, 123, 'shell return reaches the menu')
  assert.deepEqual(errors, [])
  console.log('PASS · native frame studio · offset under shell · import dialog · back to board · reopen · shell exit')
} catch (error) {
  console.log('failed', page.url(), error.message.slice(0, 300), JSON.stringify(await studio().catch(() => null), null, 1))
  await page.screenshot({ path: 'qa-artifacts/native-frame-fail.png' }).catch(() => {})
  throw error
} finally { await browser.close() }
