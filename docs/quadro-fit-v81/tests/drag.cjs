// Run from the game root. Test in an isolated offline origin with no player data.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const req=require('node:module').createRequire(path.resolve('package.json'))
let chromium
try{chromium=req('playwright').chromium}catch{chromium=req('@playwright/test').chromium}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.FIT_BROWSER||undefined,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
 const errors=[]
 const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:.85,reducedMotion:'reduce'})
 p.on('pageerror',e=>{errors.push(e.message);console.error(String(e.stack).slice(0,480))})
 p.setDefaultTimeout(45000)
 const loc=selector=>p.locator('#plastic '+selector).first()
 const a=k=>loc('[data-a="'+k+'"]'),f=k=>loc('[data-fit="'+k+'"]')
 const run=async (...keys)=>{for(const k of keys)await console.log(k),await (k[0]==='!'?f(k.slice(1)):a(k)).click()}
 const ready=async(tab='print')=>p.evaluate(async tab=>{await window.printReady;window.printLab(tab,'bench-vader')},tab)
 const html=fs.readFileSync('quadro-hangar-v8.html','utf8').replace('<script type="module" src="./src/hangar/desktop.js"></script>','')
 const wait=async(n=250)=>p.waitForTimeout(n)
 const pose=async()=>{await wait(); const ids=await p.locator('#plastic [data-k^="pos."]').evaluateAll(els=>Object.fromEntries(els.map(el=>[el.dataset.k.substr(4),+el.value])))
 console.log('fields',ids,'readout',await loc('.fitReadout').innerText());return ids}
 const xy=async()=>{const cv=loc('#stage canvas');let {x,y,width:w,height:h}=await cv.boundingBox();console.log(await cv.getAttribute('data-fit-mode'),x,y,w,h);return [x+w*.5,y+h*.5]}
 const drag=async([x,y],dx,dy,key,esc)=>{if(key)await p.keyboard.down(key);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:5});if(esc)await p.keyboard.press('Escape');await p.mouse.up();if(key)await p.keyboard.up(key)}
 try{
 await p.route('**/*',r=>r.request().url()==='http://127.0.0.1/fit-test'?r.fulfill({contentType:'text/html',body:html}):r.abort())
 await p.goto('http://127.0.0.1/fit-test');await ready()
 await run('select:FcamMOD50','start','boost','storage','wear','focus')
 const original=await pose();await drag(await xy(),21,0);const moved=await pose()
 assert.notEqual(moved.x,original.x);assert.equal(moved.z,original.z)
 await run('!undo');assert.deepEqual(await pose(),original)
 await run('focus');await wait();await drag(await xy(),0,-21,'Shift');const raised=await pose()
 assert.notEqual(raised.z,original.z);assert.equal(raised.x,original.x);assert.equal(raised.y,original.y)
 await run('!undo');assert.deepEqual(await pose(),original)
 for(const ax of ['z','y','x']){
   await run('focus','!axis:'+ax);await wait();
   let [x,y]=await loc('[data-fit-ring]').evaluate(el=>{let q=el.getPointAtLength(el.getTotalLength()*.12).matrixTransform(el.getScreenCTM());return [q.x,q.y]})
   console.log('ring hit',x,y)
   await drag([x,y],27,9);const spin=await pose();assert.notEqual(spin['r'+ax],original['r'+ax])
   await run('!undo');assert.deepEqual(await pose(),original);await run('!redo');assert.deepEqual(await pose(),spin);await run('!undo');assert.deepEqual(await pose(),original)
 }
 await run('focus');await wait();await drag(await xy(),23,0,undefined,true);assert.deepEqual(await pose(),original)
 assert.deepEqual(errors,[]); console.log('PASS')
 }finally{await b.close()}
})()
