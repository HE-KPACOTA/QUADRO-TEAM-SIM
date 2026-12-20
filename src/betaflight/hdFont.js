// QUADRO HD. Two 16x16 pages of 24x36 cells, in Betaflight DisplayPort order.
// Optional user font: https://github.com/hd-zero/hdzero-osd-font-library/tree/main/BTFL
// No remote requests or dependency on machine-installed fonts.
const W = 384, H = 1152, CW = 24, CH = 36;
const xOf = n => (n & 15) * CW;
const yOf = n => (n >> 4) * CH;

// Windows BITMAPINFOHEADER, BI_RGB. Normalise both the dense sheet and the
// sheet with a 6-pixel border round the grid and 6 pixels between cells.
export function decodeBtfl(bytes) {
  function check(valid) {
    if (!valid) throw new Error('Expected BTFL BMP v3 24-bit RGB, 384×1152 or 486×1350');
  }
  check(bytes instanceof Uint8Array && bytes.length >= 54 && bytes.length <= 2048000);
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = i => d.getUint16(i, true), u32 = i => d.getUint32(i, true);
  const width = u32(18), signedH = d.getInt32(22, true), height = Math.abs(signedH);
  const start = u32(10), stride = (width * 3 + 3) & ~3;
  const gap = width === W ? 0 : 6;
  check(u16(0) === 0x4d42 && u32(14) === 40 && u16(26) === 1 && u16(28) === 24 && u32(30) === 0);
  check(width === W + gap * 17 && height === H + gap * 33);
  check(start >= 54 && start + stride * height <= bytes.length);
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let glyph = 0; glyph < 512; glyph++) {
    const x = xOf(glyph), y = yOf(glyph);
    const sx = x + ((glyph & 15) + 1) * gap, sy = y + ((glyph >> 4) + 1) * gap;
    let visible = false;
    for (let v = 0; v < CH; v++) {
      let p = start + (signedH < 0 ? sy + v : height - 1 - sy - v) * stride + sx * 3;
      let i = ((y + v) * W + x) * 4;
      for (let u = 0; u < CW; u++, p += 3, i += 4) {
        const b = bytes[p], g = bytes[p + 1], r = bytes[p + 2];
        if (r === 127 && g === 127 && b === 127) continue;
        visible = true;
        rgba[i] = r;
        rgba[i + 1] = g;
        rgba[i + 2] = b;
        rgba[i + 3] = 255;
      }
    }
    // Some fonts include a blank second page. Keep warnings legible.
    if (glyph >= 256 && !visible) {
      for (let v = 0; v < CH; v++) {
        const dst = ((y + v) * W + x) * 4, src = dst - W * H * 2;
        rgba.copyWithin(dst, src, src + CW * 4);
      }
    }
  }
  return rgba;
}

// A compact single-stroke race face. Coordinates are local to the 12x18
// cap box inside each HD cell. The two weights keep their own dark outline.
const strokes = {
  0:'M3 0H9L12 3V15L9 18H3L0 15V3ZM4 12L8 6',
  1:'M1 4L6 0V18M1 18H11',
  2:'M0 3L3 0H9L12 3V7L0 16V18H12',
  3:'M0 2L2 0H9L12 3V6L9 9H5M9 9L12 12V15L9 18H2L0 16',
  4:'M9 18V0H8L0 11V12H12',
  5:'M12 0H0V8H9L12 11V15L9 18H2L0 16',
  6:'M11 1L9 0H4L0 5V15L3 18H9L12 15V11L9 8H1',
  7:'M0 2V0H12V2L4 18',
  8:'M3 0H9L12 3V6L9 9H3L0 6V3ZM3 9L0 12V15L3 18H9L12 15V12L9 9',
  9:'M1 17L3 18H8L12 13V3L9 0H3L0 3V7L3 10H11',
  A:'M0 18V13L5 0H7L12 13V18M1 12H11',
  B:'M0 0H9L12 3V6L9 9H0M9 9L12 12V15L9 18H0V0',
  C:'M12 3L9 0H3L0 3V15L3 18H9L12 15',
  D:'M0 0H8L12 4V14L8 18H0Z',
  E:'M12 0H0V18H12M0 9H9', F:'M12 0H0V18M0 9H9',
  G:'M12 3L9 0H3L0 3V15L3 18H10L12 16V10H7',
  H:'M0 0V18M12 0V18M0 9H12', I:'M1 0H11M6 0V18M1 18H11',
  J:'M5 0H12V15L9 18H3L0 15V13', K:'M0 0V18M12 0L0 12M5 7L12 18',
  L:'M0 0V18H12', M:'M0 18V0L6 10L12 0V18', N:'M0 18V0L12 18V0',
  O:'M3 0H9L12 3V15L9 18H3L0 15V3Z', P:'M0 18V0H9L12 3V7L9 10H0',
  Q:'M3 0H9L12 3V15L9 18H3L0 15V3ZM7 13L13 19',
  R:'M0 18V0H9L12 3V7L9 10H0M6 10L12 18',
  S:'M12 2L10 0H3L0 3V6L3 9H9L12 12V15L9 18H2L0 16',
  T:'M0 0H12M6 0V18', U:'M0 0V15L3 18H9L12 15V0',
  V:'M0 0V3L5 18H7L12 3V0', W:'M0 0V18L6 10L12 18V0',
  X:'M0 0L12 18M12 0L0 18', Y:'M0 0L6 9L12 0M6 9V18',
  Z:'M0 0H12V2L0 16V18H12',
  '.':'M6 17V18', ':':'M6 5V6M6 15V16', ';':'M6 5V6M6 15L4 19',
  ',':'M6 16L4 20', '!':'M6 0V11M6 17V18', '?':'M0 3L3 0H9L12 3V6L6 11V12M6 17V18',
  '-':'M0 10H12', '+':'M0 10H12M6 4V16', '=':'M0 6H12M0 13H12',
  '/':'M0 18L12 0', '_':'M0 18H12', '(':'M9 0L4 5V13L9 18', ')':'M3 0L8 5V13L3 18',
  '[':'M10 0H3V18H10', ']':'M2 0H9V18H2', '<':'M10 0L1 9L10 18', '>':'M2 0L11 9L2 18',
};

function builtin(ctx, image) {
  // Retain every other OFS icon in its native slot, including horizon tiles.
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, W, H);
  for (let page = 0; page < 2; page++) {
    const pen = page ? 4 : 3;
    function glyph(code, commands, stroke = pen) {
      const n = code + page * 256;
      const path = new Path2D(commands);
      ctx.save();
      ctx.translate(xOf(n), yOf(n));
      ctx.clearRect(0, 0, CW, CH);
      ctx.translate(6, 9);
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.lineWidth = stroke + 3.5;
      ctx.strokeStyle = '#080b10';
      ctx.stroke(path);
      ctx.lineWidth = stroke;
      ctx.strokeStyle = 'white';
      ctx.stroke(path);
      ctx.restore();
    }
    for (const [ch, path] of Object.entries(strokes)) glyph(ch.charCodeAt(0), path);
    glyph(6, 'M1 5L6 17L11 5', pen - .5); // V
    glyph(7, 'M-3 7V0H5V7M1 0V7M8 7L10 -1H12L15 7M9 4H14M3 10V20M3 14H9V20', 2); // mAh
    glyph(12, 'M0 17V8H10L12 10V17M6 8V17', pen - .5); // m
    glyph(123, 'M-1 -3V4H4M7 -3H13V4H7ZM11 2L14 5M-1 20V18M4 20V15M9 20V12M14 20V9', pen - .75); // LQ
    glyph(127, 'M6 12V0M0 6L6 0L12 6M-1 18H13'); // altitude
    for (let n = 0; n < 7; n++) {
      let battery = 'M-1 -1H13V21H-1ZM4 -4H8';
      for (let i = n; i < 6; i++) battery += 'M2 ' + (2 + 3.2 * i) + 'H10';
      glyph(144 + n, battery, pen - .5);
    }
    glyph(154, 'M1 17L5 5H7L11 17M3 13H9', pen - .5); // A
    glyph(155, 'M5 -1H7M6 1A9 9 0 1 1 5.99 1ZM6 5V10L10 12', pen - .5);
  }
}

function custom() {
  // Vite includes the optional asset in both dev and production. Plain Node
  // (standalone decoder and tests) doesn't transform import.meta.glob.
  if (!import.meta.env) return;
  const files = import.meta.glob('./BTFL_000.bmp', { eager: true, query: '?url&inline', import: 'default' });
  const url = files['./BTFL_000.bmp'];
  if (!url) return;
  if (url.length > 2800000 || !url.startsWith('data:') || !url.includes(';base64,')) {
    throw new Error('Invalid inline BTFL resource');
  }
  const raw = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return decodeBtfl(bytes);
}

export function hdAtlas(image) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  try {
    const pixels = custom();
    if (pixels) {
      ctx.putImageData(new ImageData(pixels, W, H), 0, 0);
      canvas.dataset.font = 'BTFL_000';
      return canvas;
    }
  } catch (e) {
    console.warn('[QUADRO] BTFL_000.bmp — using built-in HD font:', e.message);
  }
  builtin(ctx, image);
  canvas.dataset.font = 'QUADRO HD';
  return canvas;
}
