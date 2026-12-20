// Run on the local Vite server. This test exercises the editor side of the
// handoff without starting a flight or depending on the SITL bridge.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {parseMap} from '../src/model.js'

const browser=await chromium.launch({executablePath:process.env.FPV_CHROMIUM_PATH||undefined})
const editor=new URL(process.argv[2]||'http://127.0.0.1:5173/map-editor/index.html')
const menu=new URL('../',editor)
const flight=new URL('../?quadroMap=1',editor)
const draftKey='quadro.editor.v1.draft',transferKey='quadro.pro.editor.transfer.v1'
try{
  const page=await browser.newPage({viewport:{width:1024,height:768}})
  page.setDefaultTimeout(45000)
  const click=selector=>page.locator(selector).click()
  const visit=async section=>{
    editor.searchParams.set('section',section)
    await page.goto(editor.href)
    await page.locator('#toFlight:enabled').waitFor()
  }
  // Inspect the exact payload before the menu consumes it.
  for(const url of [menu,flight]){
    await page.route(url.href,route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  }
  await visit('race')
  assert.ok(await page.locator('[data-tab=race].active').isVisible())
  await page.locator('#title').fill('Лужники · круг 2')
  await click('#toFlight')
  await page.waitForURL(flight.href)
  const raw=await page.evaluate(key=>sessionStorage.getItem(key),transferKey)
  assert.equal(parseMap(raw).name,'Лужники · круг 2')
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftKey),raw)

  await page.evaluate(key=>sessionStorage.removeItem(key),transferKey)
  await visit('files')
  assert.equal(await page.locator('#title').inputValue(),'Лужники · круг 2')
  await click('#returnGame')
  await page.waitForURL(menu.href)
  assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),transferKey),null)

  await visit('terrain')
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}})
  await page.locator('#title').fill('Новый черновик')
  await click('#mainMenu')
  await click('#discardDlg button[data-close]')
  assert.equal(await page.locator('#title').inputValue(),'Новый черновик')
  await click('#toFlight')
  await click('#discardDraft')
  await page.locator('#toast').waitFor()
  assert.equal(page.url(),editor.href)
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),draftKey),raw)
  console.log('PASS editor links, draft, map transfer and storage failure handling')
}finally{
  await browser.close()
}
