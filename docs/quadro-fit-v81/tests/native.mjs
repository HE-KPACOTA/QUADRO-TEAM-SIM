import {readFileSync as file} from 'node:fs'
import {createRequire} from 'node:module'
const req=createRequire(resolve('package.json'))
let chromium
try{chromium=req('playwright').chromium}catch{chromium=req('@playwright/test').chromium}
import {build} from 'esbuild'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const html=file('quadro-hangar-v8.html','utf8')
const host=file('src/hangar/host.js','utf8')
const bundle=await build({stdin:{contents:host,resolveDir:resolve('src/hangar'),loader:'js'},format:'esm',bundle:true,write:false,outfile:'host.js'})
const asset=ext=>bundle.outputFiles.find(f=>f.path.endsWith(ext)).text
const main='<html><head><link rel="stylesheet" href="/host.css"></head><body><button id="vader-a">VADER-A</button><button id="moth26">MOTH26</button><script type=module>import {openHangar,desktopReturn} from "./src/hangar/host.js";window.boot=await desktopReturn()||"init";for(const el of document.querySelectorAll("button"))el.onclick=()=>openHangar(el.id,null,null,{pilot:123})</script></body></html>'
const browser=await chromium.launch({executablePath:process.env.FIT_BROWSER||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const page=await browser.newPage({viewport:{width:1200,height:720},userAgent:'Mozilla/5.0 (Macintosh) Electron/34.0 Test'})
const errors=[]
page.on('pageerror',err=>{errors.push(err.message);console.log('pageerror',err.toString(),err.stack?.slice(0,600))})
page.on('console',msg=>{if(msg.type()==='error'||msg.text().startsWith('hiding'))console.log('log',msg.text().slice(0,450))})
page.setDefaultTimeout(45000)
await page.route('http://localhost:5566/**',async route=>{
 const path=new URL(route.request().url()).pathname
 if(path==='/src/hangar/desktop.js')return route.fulfill({contentType:'text/javascript',body:file('src/hangar/desktop.js','utf8')})
 if(path==='/src/hangar/host.js')return route.fulfill({contentType:'text/javascript',body:asset('.js')})
 if(path==='/host.css')return route.fulfill({contentType:'text/css',body:asset('.css')})
 await route.fulfill({contentType:'text/html',body:path==='/'?main:html.replace('</head>','<link rel="stylesheet" href="/host.css"></head>')})
})
const btn=a=>page.locator('#plastic [data-a="'+a+'"]').first()
const route=a=>page.locator('#reliability [data-gr="dest:'+a+'"]').first()
const esc=()=>page.keyboard.press('Escape')
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('quadro.print.07.v1')))
const status=()=>page.evaluate(()=>window.hangarSession.status())
const overview=async id=>{
 await page.waitForFunction(()=>window.boot)
 await page.locator('#'+id).click()
 await page.waitForURL(/quadro-hangar/)
 await page.waitForFunction(()=>!!window.printReady&&document.querySelector('#quadro-h8.h8-native span')&&!document.querySelector('#quadro-h8.h8-native span').textContent.includes('Открываем'))
 const s=await status();console.log('host ready',s)
 assert.equal(id,s.craft);assert(!s.busy)
 await route('production').click()
}
async function print() {
 await route('print').click()
 await btn('fitExit').waitFor({state:'visible'})
 assert((await status()).busy)
 let rect=await btn('fitExit').boundingBox(),outer=await page.locator('#quadro-h8').boundingBox()
 assert(rect.y>=outer.height)
}
async function toMenu() {
 await page.evaluate(()=>{window.addEventListener('pagehide',()=>console.log('hiding',sessionStorage.getItem('quadro.h8.print.transfer.81'),JSON.parse(localStorage.getItem('quadro.print.07.v1')).orders.k1?.progress))})
 await page.locator('.h-back').click()
 await page.waitForURL('http://localhost:5566/')
 await page.waitForFunction(()=>window.boot)
 assert.equal((await page.evaluate(()=>window.boot)).pilot,123)
}
async function returned(from='production'){
 await page.locator('#plastic').waitFor({state:'hidden'})
 assert(!(await status()).busy)
 assert.equal(await page.evaluate(()=>window.hangarSession.printOrigin()),from)
}
try{
 await page.goto('http://localhost:5566/')
 await overview('vader-a')
 await print()
 await btn('start').click()
 await btn('pause').waitFor({state:'visible'})
 const s1=await state()
 assert(s1.orders.k1&&!s1.orders.k1.paused)
 await esc()
 await returned()
 await page.waitForTimeout(1700)
 const s2=await state()
 assert(s2.orders.k1.progress>s1.orders.k1.progress)
 await print()
 await toMenu()
 await page.waitForTimeout(1400)
 const before=(await state()).orders.k1.progress
 await overview('moth26')
 const after=(await state()).orders.k1
 console.log('queue',before,after?.progress,after?.paused)
 assert(after&&!after.paused&&after.progress>before)
 await print()
 await btn('pause').click()
 const manual=(await state()).orders.k1
 assert(manual.paused)
 await toMenu()
 await overview('vader-a')
 assert.deepEqual((await state()).orders.k1,manual)
 await print()
 await btn('pause').click()
 await btn('boost').click()
 await esc()
 await returned()
 await page.waitForFunction(()=>!!JSON.parse(localStorage.getItem('quadro.print.07.v1')).receipts.k1)
 let done=await state()
 console.log('done',done.stock.length,done.receipts.k1)
 assert.equal(done.stock.length,1);assert.equal(done.receipts.k1,done.stock[0].id)
 await route('fit').click()
 await btn('fitExit').waitFor({state:'visible'})
 await page.locator('#plastic [data-fit="plus"]').click()
 await esc()
 await btn('fitStay').click()
 await btn('fitExit').click()
 await btn('fitSaveExit').click()
 await returned()
 assert(Object.keys((await state()).fitDrafts).length===1)
 await route('fit').click()
 await page.locator('#plastic [data-fit="forget"]').waitFor({state:'visible'})
 await page.locator('#plastic [data-fit="plus"]').click()
 await page.locator('.h-back').click()
 await btn('fitDropExit').click()
 await page.waitForURL('http://localhost:5566/')
 assert.equal(Object.keys((await state()).fitDrafts).length,0)
 assert.deepEqual(errors,[])
 console.log('Full native OK')
} catch(error){console.log('failed',page.url(),await page.evaluate(()=>[document.querySelector('#quadro-h8 span')?.textContent,document.querySelector('#plastic')?.shadowRoot?.querySelector('dialog[open]')?.innerText,document.querySelector('#plastic')?.shadowRoot?.querySelector('.page')?.innerText.slice(0,450)]));throw error}
finally{await browser.close()}
