import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Also runnable with --config=tests/browser, without a build or SITL host.
if (process.env.FPV_CHROMIUM_PATH) test.use({launchOptions:{executablePath:process.env.FPV_CHROMIUM_PATH}});

test('HDZero · плавная плотность цифровых помех и воспроизводимый кадр', async ({page}) => {
  const code = await readFile(new URL('../../src/betaflight/digitalSnow.js', import.meta.url), 'utf8');
  const result = await page.evaluate(async script => {
    const url = URL.createObjectURL(new Blob([script], {type:'text/javascript'}));
    const { hdPatterns, drawDigital } = await import(url);
    URL.revokeObjectURL(url);
    const source = document.createElement('canvas');
    const w = source.width = 1280, h = source.height = 720;
    const scene = source.getContext('2d');
    scene.fillStyle = '#808080';
    scene.fillRect(0, 0, w, h);
    const ctx = source.cloneNode().getContext('2d', { willReadFrequently:true });
    const patterns = hdPatterns(ctx);
    function frame(damage, tick, lost = false) {
      drawDigital(ctx, source, {damage, lost}, tick, patterns);
      return new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
    }
    const clean = frame(0, 7);
    const density = pixels => {
      let count = 0;
      for (let i = 0; i < pixels.length; i++) if (pixels[i] !== clean[i]) count++;
      return count / pixels.length;
    };
    const coverage = Array.from({length:11}, (_, i) =>
      (density(frame(i / 10, 7)) + density(frame(i / 10, 8)) + density(frame(i / 10, 9))) / 3);
    const a = frame(.9, 7), b = frame(.9, 8), c = frame(.9, 7);
    const lost = frame(1, 10, true);
    const mid = frame(.49,7);
    const counts = {dark:0,bright:0,red:0,green:0,blue:0,solid:0,across:0,down:0,total:0};
    const pixels = new Uint8ClampedArray(mid.buffer);
    for(let i=0; i<mid.length-12*w; i++) {
      if(mid[i]===clean[i])continue;
      const r=pixels[4*i],g=pixels[4*i+1],b=pixels[4*i+2];
      counts.total++;
      if(Math.max(r,g,b)<90)counts.dark++;
      if(Math.min(r,g,b)>210)counts.bright++;
      if(r-Math.max(g,b)>60)counts.red++;
      if(g-r>55 && g>=b)counts.green++;
      if(b-Math.max(g,r)>60)counts.blue++;
      if(mid[i]===mid[i+2] && mid[i]===mid[i+w*2])counts.solid++;
      if(mid[i]===mid[i+6])counts.across++;
      if(mid[i]===mid[i+w*6])counts.down++;
    }
    // A strong repeating column pattern has a 12 px vertical period,
    // a damaged horizontal packet stream does not.
    const repeated = image => {
      let n=0;
      for(let i=0;i<image.length-12*w;i++)if(image[i]===image[i+12*w])n++;
      return n/(image.length-12*w);
    };
    const bands=frame(.52, 7);
    const top=density(bands.subarray(0,w*210)), bottom=density(bands.subarray(w*510));
    return {
      counts, top, bottom, zipper:repeated(frame(1,7)), packets:repeated(frame(.8,7)),
      coverage, identical:a.every((p,i) => p === c[i]), moving:a.some((p,i) => p !== b[i]),
      blank:lost[0] !== clean[0] && lost.every(p => p === lost[0]),
    };
  }, code);
  const {coverage} = result;
  console.log('HDZero · changed pixels (%)', coverage.map(c => (100*c).toFixed(2)).join(' '));
  expect(coverage[0]).toBe(0);
  expect(coverage[1]).toBeLessThan(.01);
  expect(coverage[5]).toBeGreaterThan(.13);
  expect(coverage[5]).toBeLessThan(.30);
  expect(coverage[8]).toBeGreaterThan(.60);
  expect(coverage[10]).toBeGreaterThan(.95);
  for (let i=1;i<coverage.length;i++) {
    // At sync collapse, repeated columns replace an already corrupted frame.
    if(i<=9)expect(coverage[i]).toBeGreaterThan(coverage[i-1]);
    expect(Math.abs(coverage[i]-coverage[i-1])).toBeLessThan(.36);
  }
  const m=result.counts;
  for(const name of ['red','green','blue']) expect(m[name]/m.total).toBeGreaterThan(.01);
  expect(m.dark).toBeGreaterThan(m.bright*2);
  expect(m.solid/m.total).toBeGreaterThan(.27);
  expect(m.across).toBeGreaterThan(2*m.down);
  expect(result.top).toBeGreaterThan(1.7*result.bottom);
  expect(result.zipper).toBeGreaterThan(.24);
  expect(result.zipper).toBeGreaterThan(result.packets*3);
  expect(result).toMatchObject({identical:true, moving:true, blank:true});
});
