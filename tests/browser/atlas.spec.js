import { test, expect } from '@playwright/test';
import { waitForFc } from './waitForFc.js';
import { atlasPads } from '../../src/atlas/entry.js';
import { generate, sprint } from '../../map-editor/src/model.js';

const maps=['zabroshka','drift'];
test('Атлас · три карты, девять стартов, языки и одноимённый файл',async ({page},info)=>{
  await page.goto('/');
  const field = id => page.locator('#qf-'+id);
  for (const [locale,name,width] of [['ru','Заброшка',1366],['be','Закінуты завод',375],['en','Abandoned Mill',350]]) {
    await page.setViewportSize({width,height:800});
    await page.locator('#qm-options-btn').click();
    await page.locator('#qm-language-'+locale).check();
    await page.locator('#qm-done').click();
    await page.locator('#btn-start').click();
    await expect(page.locator('.qf-picks > button')).toHaveCount(3);
    await expect(page.locator('#qf-savok,#qf-sprint,#qf-stock')).toHaveCount(0);
    const load=map=>field('file').setInputFiles({name:'local.quadro.json',
      mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});
    await load(sprint('Локальный спринт'));
    await field('race').click();
    await expect(field('race')).toHaveAttribute('aria-pressed','true');
    for (const type of maps) {
      await field(type).click();
      if(type==='zabroshka') await expect(field('name')).toHaveText(name);
      await expect(field('point')).toBeVisible();
      await expect(field('race')).toBeDisabled();
      await expect(field('free')).toHaveAttribute('aria-pressed','true');
      await expect(field('controller')).toHaveAttribute('data-state','ready');
      await expect(field('start')).toBeEnabled();
      await expect(field('point').locator('option')).toHaveCount(type==='drift'?4:5);
      const posters=new Set();
      for(const p of atlasPads(type)) {
        await field('point').selectOption(p.id);
        await expect(field('spot')).toHaveText(p.labels[['ru','be','en'].indexOf(locale)]);
        posters.add(await field('city-image').evaluate(async img=>{await img.decode(); return img.src;}));
      }
      expect(posters.size).toBeGreaterThanOrEqual(4);
      expect(await field('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
      if (locale==='ru') await page.screenshot({path:info.outputPath(type+'-menu.png')});
    }
    await load(generate('flat','Заброшка'));
    await expect(field('source')).toHaveText('local.quadro.json');
    await expect(field('point')).toBeHidden();
    await expect(field('preview')).toBeVisible();
    await field('back').click();
  }
});

for (const type of maps) for(const pad of atlasPads(type)) {
  test('Атлас · SITL · '+type+' / '+pad.id,async ({page}, info)=>{
    test.setTimeout(215000);
    const errors=[];
    page.on('pageerror',error=>errors.push(String(error)));
    page.on('console',m=>{ if(/Shader Error|VALIDATE_STATUS|WebGL context lost/i.test(m.text())) errors.push(m.text()); });
    await page.setViewportSize({width:512,height:300});
    await page.addInitScript(()=>localStorage.setItem('fpvsim.settings.v1',
      JSON.stringify({language:'ru',quality:'low',audio:false,mode:'angle'})));
    await page.goto('/');
    await page.locator('#btn-start').click();
    await page.locator('#qf-'+type).click();
    await page.locator('#qf-point').selectOption(pad.id);
    await page.locator('#fleet [data-drone=pyro]').click();
    await expect(page.locator('#qf-controller')).toHaveAttribute('data-state','ready');
    await page.locator('#qf-start').click();
    await waitForFc(page);
    const data=await page.evaluate(()=>{
      const {world,quad,timer,model}=window.__sim;
      return {id:world.venue,pad:world.point,x:quad.pos.x,y:quad.pos.y,z:quad.pos.z,crash:quad.crashed,
        count:world.colliders.length,timed:!!timer,model:model.id,cells:quad.fc.batteryCellVoltages.length,
        valid:world.colliders.every(b=>Object.values(b).every(Number.isFinite)&&b.hx>0&&b.hy>0&&b.hz>0)};
    });
    expect(data).toMatchObject({id:type,pad:pad.id,crash:false,timed:false,valid:true,model:'pyro',cells:3});
    expect(data.x).toBeCloseTo(pad.x,1);
    expect(data.z).toBeCloseTo(pad.z,1);
    expect(data.y).toBeGreaterThan(pad.ground-.04);
    expect(data.y).toBeLessThan(pad.ground+.3);
    expect(data.count).toBeGreaterThan(1000);
    expect(data.count*12).toBeLessThan(400000);
    await expect(page.locator('#raceHud')).toBeHidden();
    await expect(page.locator('#bf-osd')).toBeVisible();
    if(['yard','pit'].includes(pad.id)) {
      // A software renderer may still be compiling a shader after the
      // first FC tick. Arm only after consecutive live input frames.
      await page.waitForFunction(()=>{
        const q=window.__sim.quad, now=performance.now();
        if(!q.fc) throw new Error(document.querySelector('#bf-status').textContent);
        const prev=window.__atlasWarm;
        const stable=prev && now-prev.at<1000 && q.time>prev.time && q.fc.radio?.linkUp;
        window.__atlasWarm={at:now,time:q.time,n:stable?prev.n+1:0};
        return window.__atlasWarm.n>=3;
      },null,{timeout:60000,polling:100});
      await page.keyboard.press('p');
      await page.waitForFunction(()=>{
        const fc=window.__sim.quad.fc;
        if(!fc) throw new Error(document.querySelector('#bf-status').textContent);
        return fc.motorCmd.length===4 && fc.motorCmd.every(m=>m>0);
      });
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>!window.__sim.quad.fc.running);
      const t=await page.evaluate(()=>window.__sim.quad.time);
      await page.waitForTimeout(300);
      expect(await page.evaluate(()=>window.__sim.quad.time)).toBe(t);
    }
    await page.screenshot({path:info.outputPath(type+'-'+pad.id+'.png')});
    expect(errors).toEqual([]);
  });
}
