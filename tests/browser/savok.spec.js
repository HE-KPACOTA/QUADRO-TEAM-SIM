import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';
import { generate } from '../../map-editor/src/model.js';
import { collideSphere } from '../../src/physics/collision.js';
import { pads } from '../../src/savok/plan.js';

test('Савок · смена трассы, локальная карта с тем же именем и три языка', async ({page},info) => {
  await page.goto('/');
  const field = id => page.locator('#qf-'+id);
  for (const [locale,name,width] of [['ru','Савок',1366],['be','Савок',375],['en','Savok',350]]) {
    await page.setViewportSize({width,height:800});
    await page.locator('#qm-options-btn').click();
    await page.locator('#qm-language-'+locale).check();
    await page.locator('#qm-done').click();
    await page.locator('#btn-start').click();
    await field('sprint').click();
    await field('race').click();
    await expect(field('race')).toHaveAttribute('aria-pressed','true');
    await field('savok').click();
    await expect(field('point')).toBeVisible();
    await expect(field('name')).toHaveText(name);
    await expect(field('race')).toBeDisabled();
    await expect(field('free')).toHaveAttribute('aria-pressed','true');
    await expect(field('controller')).toHaveAttribute('data-state','ready');
    await expect(field('start')).toBeEnabled();
    if (locale==='ru') await expect(field('msg')).toContainText('только для свободного полёта');
    const posters = new Set();
    for(const p of pads) {
      await field('point').selectOption(p.id);
      posters.add(await field('city-image').evaluate(async img=>{await img.decode(); return img.src;}));
    }
    expect(posters.size).toBe(9);
    await field('point').selectOption('bash');
    expect(await field('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath('savok-'+locale+'.png')});
    await field('stock').click();
    await expect(field('city')).toBeHidden();
    await field('savok').click();
    await field('file').setInputFiles({
      name:'other.quadro.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(generate('flat','Савок'))),
    });
    await expect(field('source')).toHaveText('other.quadro.json');
    await expect(field('preview')).toBeVisible();
    await expect(field('city-image')).toBeHidden();
    await field('sprint').click();
    await expect(field('race')).toBeEnabled();
    await field('back').click();
    expect(await page.evaluate(()=>typeof window.__sim)).toBe('undefined');
  }
});

for(const pad of pads) test('Савок · свободный полёт со старта '+pad.id,async ({page}, info)=>{
  test.setTimeout(210000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  page.on('response',r=>{if (r.status()>=400) errors.push(r.url());});
  await page.setViewportSize({width:720,height:420});
  await page.addInitScript(()=>localStorage.setItem('fpvsim.settings.v1',
    JSON.stringify({language:'ru',quality:'low',audio:false,mode:'angle'})));
  await page.goto('/');
  await page.locator('#btn-start').click();
  await page.locator('#qf-savok').click();
  await page.locator('#qf-point').selectOption(pad.id);
  await page.locator('#fleet [data-drone="pyro"]').click();
  await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','ready');
  await expect(page.locator('#qf-fc')).toHaveText('Betaflight SITL');
  await page.locator('#qf-start').click();
  await waitForFc(page);
  const data = await page.evaluate(()=>{
    const {world,quad,timer,model}=window.__sim;
    const {trees,buildings,cars}=world.scenery;
    const hits=world.colliders.filter(b=>{
      const dx=world.spawn.x-b.x,dz=world.spawn.z-b.z;
      return Math.abs(dx*b.c-dz*b.s)<b.hx+.16 && Math.abs(dx*b.s+dz*b.c)<b.hz+.16
        && b.y+b.hy>world.spawn.ground+.001 && b.y-b.hy<30;
    });
    return {hits:hits.length,name:world.doc.name,x:quad.pos.x,z:quad.pos.z,crash:quad.crashed,
      timed:!!timer,id:model.id,profile:quad.spec.id,
      cells:quad.fc.batteryCellVoltages.length,capacity:quad.battery.capacityMah,
      tall:trees.filter(t=>t.h>18).length,blocks:buildings.length,cars:cars.length,
      valid:world.colliders.every(b=>Object.values(b).every(Number.isFinite)&&b.hx>0&&b.hy>0&&b.hz>0)};
  });
  expect(data).toMatchObject({hits:0,name:'Савок',crash:false,timed:false,valid:true,
    id:'pyro',profile:'pyro',cells:3,capacity:550});
  expect(data.x).toBeCloseTo(pad.x,2);
  expect(data.z).toBeCloseTo(pad.z,2);
  expect(data.tall).toBeGreaterThan(20);
  expect(data.blocks).toBeGreaterThan(100);
  expect(data.cars).toBeGreaterThan(60);
  await expect(page.locator('#raceHud')).toBeHidden();
  await expect(page.locator('#raceCountdown')).toBeHidden();
  await page.screenshot({path:info.outputPath('savok-'+pad.id+'.png')});
  if (pad.id==='court') {
    // Use the simulator's actual collision routine on the live scene's boxes.
    const boxes=await page.evaluate(()=>window.__sim.world.colliders);
    const ground={getHeight:()=>0};
    const hit=(x,y,z)=>collideSphere({x,y,z},.16,ground,boxes).length>0;
    for(const p of [[-23,.8,123],[-46.9,.55,129.91],[-45.95,1.3,130.9],[-48.9,1.24,136.8],
      [-38.25,1.4,129.5],[-14.55,.65,126.29],[-6.66,1.5,106],[-27,17.95,156]]) {
      expect(hit(...p),p.join(' ')).toBe(true);
    }
    const blocked=[];
    function trace(x,y,z,X,Z) {
      const n=Math.ceil(Math.hypot(X-x,Z-z)/.15);
      for(let i=0;i<=n;i++) {
        const a=x+(X-x)*i/n,b=z+(Z-z)*i/n;
        if(hit(a,y,b))blocked.push([a,y,b]);
      }
    }
    trace(-8,1.66,123,-43,123);
    trace(-21,.3,123,-25,123);
    for(const x of [-44.5,-43,-41.5])trace(x,.68,123,x,246);
    trace(-50.9,.64,136.8,-48.9,136.8);
    trace(-48.9,.64,136.8,-48.9,139.75);
    expect(blocked).toEqual([]);
  }
  if (pad.id==='north') {
    const boxes=await page.evaluate(()=>window.__sim.world.colliders);
    const hit=(x,y,z)=>collideSphere({x,y,z},.16,{getHeight:()=>0},boxes).length;
    for(const x of [-85,-82,-79])for(let z=-1094;z<=-1051;z+=.5) {
      expect(hit(x,2,z)).toBe(0);
      expect(hit(x,5.25,z)).toBe(0);
    }
    expect(hit(-82,5.57,-1071+4)).toBeGreaterThan(0);
    expect(hit(-68,2,-1071)).toBeGreaterThan(0);
  }
  if (pad.id==='bash') {
    await page.keyboard.press('KeyP');
    await page.waitForFunction(()=>{
      const {quad}=window.__sim;
      return quad.armed && quad.fc.motorCmd.every(m=>m>0);
    });
    await page.keyboard.down('KeyW');
    // Focus loss in the test environment clears held keys (safety behavior);
    // verify the input actually registered before waiting for the takeoff.
    await page.waitForFunction(()=>window.__sim.input.keyboard.throttle>.05,undefined,{timeout:10000});
    await page.waitForFunction(()=>window.__sim.quad.pos.y>1.3,undefined,{timeout:60000});
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyC');
    await expect.poll(()=>page.evaluate(()=>window.__sim.rig.mode)).toBe('chase');
    await page.keyboard.press('Escape');
    await expect(page.locator('#menu')).toBeVisible();
    // Read the final paused SITL state before recording the time, even on a slow GPU.
    await page.waitForFunction(() => window.__sim.quad.fc?.running === false, null, {timeout:10000});
    const paused=await page.evaluate(()=>window.__sim.quad.time);
    await page.locator('#set-quality').selectOption('medium');
    expect(await page.evaluate(()=>window.__sim.quad.time)).toBe(paused);
    await page.locator('#btn-resume').click();
  }
  const reset=await page.evaluate(()=>window.__sim.quad.osdReset);
  await page.keyboard.press('KeyR');
  await waitForFc(page,reset);
  const after=await page.evaluate(()=>{
    const {quad}=window.__sim;
    return {x:quad.pos.x,z:quad.pos.z,crashed:quad.crashed,armed:quad.armed,motors:quad.fc.motorCmd};
  });
  expect(after.x).toBeCloseTo(pad.x,2);
  expect(after.z).toBeCloseTo(pad.z,2);
  expect(after).toMatchObject({crashed:false,armed:false,motors:[0,0,0,0]});
  expect(errors).toEqual([]);
});
