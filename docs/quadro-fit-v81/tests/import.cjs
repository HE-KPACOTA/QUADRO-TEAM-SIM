// Run from the game root. Test in an isolated offline origin with no player data.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const req=require('node:module').createRequire(path.resolve('package.json'))
let chromium
try{chromium=req('playwright').chromium}catch{chromium=req('@playwright/test').chromium}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.FIT_BROWSER||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const errors=[]
 const p=await b.newPage({viewport:{width:1280,height:800},deviceScaleFactor:.85,reducedMotion:'reduce'})
 p.on('pageerror',e=>{errors.push(e.message);console.error(String(e.stack).slice(0,480))})
 p.setDefaultTimeout(45000)
 const loc=selector=>p.locator('#plastic '+selector).first()
 const a=k=>loc('[data-a="'+k+'"]'),f=k=>loc('[data-fit="'+k+'"]')
 const run=async (...keys)=>{for(const k of keys)await (k[0]==='!'?f(k.slice(1)):a(k)).click()}
 const snap=async name=>{if(process.env.FIT_SHOTS)await p.screenshot({path:path.join(process.env.FIT_SHOTS,name+'.jpg'),quality:88})}
 const info=()=>p.evaluate(()=>window.__fitSmoke())
 const ready=async(tab='print')=>p.evaluate(async tab=>{await window.printReady;window.printLab(tab,'bench-vader')},tab)
 const print=async id=>run('select:'+id,'start','boost','storage','wear')
 const html=fs.readFileSync('quadro-hangar-v8.html','utf8').replace('<script type="module" src="./src/hangar/desktop.js"></script>','')
 .replace('window.printSummary=_t;', 'window.__fitSmoke=()=>({id:oQ,pose:hA&&W9(hA),device:hA?.accessory,stock:PB.stock.map(v=>[v.id,v.model,v.frame,v.attachment]),demo:Os().length,dirty:fitApp.dirty(),selection:fitApp.state().mode});window.printSummary=_t;')
 await p.route('**/*',r=>r.request().url()==='http://127.0.0.1/fit-test'?r.fulfill({contentType:'text/html',body:html}):r.abort())
 try{
  await p.goto('http://127.0.0.1/fit-test');await ready()
  // Import the same triangles as a fresh user STL. No preset or special ID.
  const triangles=await p.evaluate(()=>Array.from(window.printGeometry('fit_post_305_v81')))
  const faces=triangles.length/9
  const buffer=Buffer.alloc(84+50*faces)
  buffer.writeUInt32LE(faces,80)
  for(let i=0;i<faces;i++)for(let j=0;j<9;j++)buffer.writeFloatLE(triangles[9*i+j],84+i*50+12+j*4)
  await run('add')
  await loc('#stl').setInputFiles({name:'Twin 305.stl',mimeType:'model/stl',buffer})
  await run('load')
  await loc('dialog').waitFor({state:'hidden'})
  await run('start','boost','storage','wear')
  assert.notEqual((await info()).stock[0][1],'fit_post_305_v81')
  assert.ok((await loc('.fitSmall').innerText()).includes('30,5'))
  await run('!marks')
  await loc('[data-mark="Bx"]').fill('12')
  await loc('[data-mark="remember"]').uncheck()
  await run('!points')
  assert.ok(await a('mount').isDisabled())
  await run('!undo','!snap','!snap','!snap','!snap','!check')
  assert.ok(await a('mount').isEnabled(),await loc('.fitHelp').innerText())
  await run('mount')
  assert.equal((await info()).stock[0][2],'bench-vader')
  await run('transfer','publish:kit')
  await p.locator('[data-act=hangar]').first().waitFor({state:'visible'})
  assert.deepEqual(errors,[])
  console.log('PASS · Imported binary STL → detect → edit centres → mismatch → undo → install → workshop')
 }catch(e){
   await snap('fail').catch(()=>{})
   console.log(await info().catch(()=>({})),(await p.evaluate(()=>document.querySelector('#plastic')?.shadowRoot?.textContent?.slice(-460))).slice(-460));throw e
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})

