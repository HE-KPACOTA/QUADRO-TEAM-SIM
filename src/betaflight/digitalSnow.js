// HDZero-style digital breakup for the 720p game camera. One sample on
// this scratch canvas is 2x2 output pixels. No readback of WebGL or OSD.
const W = 640, H = 360;
const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
function rgba(r,g,b,a) {
  return little ? r | g<<8 | b<<16 | a<<24 : r<<24 | g<<16 | b<<8 | a;
}
const ramp = (a,b,x) => Math.max(0, Math.min(1, (x-a)/(b-a)));
const gray = [6,21,45,63,80,89,101,110,121,136,140,151,162,183,203,231];
const colors = [
  [228,9,65], [9,172,140], [58,27,222], [147,137,6],
  [192,10,159], [4,144,177], [102,49,232], [161,158,24],
  [199,0,45], [29,171,127], [61,39,202], [163,165,12],
  [228,23,113], [3,199,187], [98,60,225], [193,83,27],
];
// Dark, light and desaturated chips mixed with short saturated chroma runs.
// Store packed samples once. The same renderer runs in the comparison tool.
function palette(alpha, vivid) {
  return Uint32Array.from([...gray.map(v => [v,v,Math.min(255,v+3)]), ...colors],
    ([r,g,b],i) => rgba(r,g,b,i<16 ? alpha : vivid));
}
const faint = palette(103,173), broken = palette(171,217), solid = palette(237,249);
const spark = palette(204,238);
const tooth = Uint32Array.from(colors.flatMap(rgb =>
  [.23,.40,.74,1].map(s => rgba(...rgb.map(v => Math.round(124+(v-124)*s)),255))));
const matte = rgba(126,120,128,220);

function hash(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export function hdPatterns() {
  const tile = document.createElement('canvas');
  tile.width = W;
  tile.height = H;
  const pen = tile.getContext('2d');
  const map = pen.createImageData(W,H);
  return { tile, pen, map, pixels:new Uint32Array(map.data.buffer) };
}

// When sync is marginal a fragment of the raster can repeat down the screen.
// Preserve each column's hue and phase across rows. The alternate grey teeth,
// gaps, dark tips and tiny outliers keep this distinct from solid TV bars.
function repeatRow(px, y, seed, epoch) {
  const start = y*W;
  let x = 0;
  while (x<W) {
    const code = hash(epoch + x);
    const end = Math.min(W, x + 5 + (code & 3));
    const r = hash(seed + x);
    const index = (code >>> 10) & 15;
    const c = tooth[index*4 + ((code>>>15)&3)];
    const shade = tooth[index*4 + ((code>>>15)&1)];
    const mid = 6 + ((code>>>5)&3);
    const light = solid[mid + ((r>>>12)&3)];
    const dark = solid[mid - ((r>>>8)&1)];
    const shift = (code >>> 22) & 1;
    const edge = (code >>> 19) & 1;
    const bright = ((y/3 + shift) & 1) === 0;
    for (let k=x; k<end; k++) {
      const i = start+k;
      const seam = k === x || k === end-1;
      px[i] = seam ? dark : bright ? c : light;
      px[i+W] = k === x+edge ? solid[r&3] : bright ? c : dark;
      px[i+2*W] = k === end-1 ? light : bright ? shade : c;
      if (k === x+1 && (r&7) < 3) px[i+W] = solid[15];
      if (k === end-2 && (r&63) < 14) px[i] = spark[(r>>>11)&31];
    }
    x = end;
  }
}

// tick is the presented camera frame, independent of display refresh rate.
// Fixed hashes per grid position keep damage changes local and deterministic.
export function rasterDigital(px, damage, tick) {
  const a = Math.min(1, Math.max(0, damage));
  px.fill(0);
  if (!(a > 0)) return;
  const seed = hash(tick+31);
  const epoch = hash(Math.floor(tick/8)+71);
  const band = .5 + .27*Math.sin(tick*.057 + .31);
  const direction = Math.sin(tick*.108+.76);
  const burst = .52 + .38*Math.sin(tick*.091);
  const severity = .034*a + 1.53*a**3.25;
  const dropout = ramp(.825,.992,a);
  const tear = .50 + .14*Math.sin(tick*.053);
  const tint = .065 + .21*a;
  const wash = ramp(.59,.89,a);
  const smooth = ramp(.61,.92,a);
  for (let y=0; y<H; y+=3) {
    const fy = (y+1)/H;
    const row = hash(seed+y);
    const fine = (row>>>16) / 65536;
    const seam = Math.abs(fy-tear) < .024 + .022*fine;
    if (dropout > 0 && (epoch & 8 ? fy : 1-fy) < dropout &&
        !(seam && (epoch&4))) {
      repeatRow(px,y,row,epoch);
      continue;
    }
    // A broad partial-frame failure plus thin packet rows. No round blobs.
    const side = fy < band ? 1-band : -band;
    const streak = Math.abs(fy-burst)<.035 ? 1.35 : 1;
    const envelope = Math.max(.19,1 + 1.34*direction*side);
    const prob = Math.min(1,severity * ((envelope*(.73+.54*fine)*streak)
      * (1-smooth) + smooth));
    // Break up the remaining view locally instead of applying a uniform
    // screen tint over legible regions. Keep part of the live raster at 0.7.
    if (wash > 0) {
      for (let x=0; x<W; x+=8) {
        if (hash(row-x-1) > wash*wash*4294967296) continue;
        const i = y*W+x;
        px.fill(matte,i,i+8);
        px.fill(matte,i+W,i+W+8);
        px.fill(matte,i+2*W,i+2*W+8);
      }
    }
    for (let x=0; x<W; x+=4) {
      const r = hash(row + x);
      if (r >= prob * 4294967296) continue;
      const mix = hash(r+147);
      const chroma = (mix & 255) < tint*256;
      const idx = (chroma ? 16 : 0) + ((mix>>>8)&15);
      const strength = ((mix>>>16)&255)/256;
      const ink = strength < .13 + .63*a*a ? solid : strength < .39+.55*a ? broken : faint;
      const color = ink[idx];
      // 8x6 luma units, often paired as horizontal coloured dashes.
      const width = chroma ? 7 + ((mix>>>13)&3) : 3 + ((mix>>>12)&1);
      const end = Math.min(W,x+width);
      const off = y*W;
      for (let k=x; k<end; k++) {
        const i = off+k;
        px[i] = color;
        px[i+W] = color;
        px[i+2*W] = !(mix&0x300000) && chroma ? ink[(mix>>>5)&15] : color;
      }
      // Frayed one- and two-sample boundaries. Never smear the source image.
      if ((mix>>>24) < 16+148*a) {
        const i = off+x;
        const alt = spark[(mix>>>4)&15];
        px[i+W] = alt;
        px[i+2] = spark[(r>>>9)&15];
        px[i+2*W+1] = r&256 ? alt : spark[(r>>>15)&31];
        if (mix&64) px[i+W+2] = solid[(r>>>12)&3];
      }
    }
  }
}

export function drawDigital(ctx, source, reception, tick, patterns) {
  const { width, height } = source;
  if (reception.lost) {
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0,0,width,height);
    return;
  }
  ctx.drawImage(source,0,0);
  const a = Math.min(1, reception.damage);
  if (!(a > 0)) return;
  const { tile, pen, map, pixels } = patterns;
  rasterDigital(pixels,a,tick);
  pen.putImageData(map,0,0);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.min(1, a*19);
  ctx.drawImage(tile,0,0,width,height);
  ctx.restore();
}
