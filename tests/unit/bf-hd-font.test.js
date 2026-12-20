import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBtfl } from '../../src/betaflight/hdFont.js';

function bmp(gap, topDown = false) {
  const width = 384 + 17 * gap, height = 1152 + 33 * gap;
  const stride = (width * 3 + 3) & ~3;
  const bytes = Buffer.alloc(54 + stride * height);
  bytes.fill(127, 54);
  bytes.write('BM');
  bytes.writeUInt32LE(bytes.length, 2);
  bytes.writeUInt32LE(54, 10);
  bytes.writeUInt32LE(40, 14);
  bytes.writeInt32LE(width, 18);
  bytes.writeInt32LE(topDown ? -height : height, 22);
  bytes.writeUInt16LE(1, 26);
  bytes.writeUInt16LE(24, 28);
  function paint(glyph, u, v, bgr) {
    const x = gap + (glyph % 16) * (24 + gap) + u;
    const y = gap + Math.floor(glyph / 16) * (36 + gap) + v;
    bytes.set(bgr, 54 + (topDown ? y : height - 1 - y) * stride + x * 3);
  }
  return { bytes, paint };
}

test('BTFL BMP rows, BGR channels, exact transparency, gaps and severity page', () => {
  for (const [gap, topDown] of [[0, false], [6, false], [6, true]]) {
    const { bytes, paint } = bmp(gap, topDown);
    paint(0, 0, 0, [0, 0, 0]);
    paint(65, 6, 9, [127, 127, 126]);
    paint(255, 23, 35, [29, 48, 221]);
    paint(511, 23, 35, [10, 20, 30]);
    const rgba = decodeBtfl(bytes);
    assert.equal(rgba.length, 384 * 1152 * 4);
    const at = (x, y) => Array.from(rgba.subarray((y * 384 + x) * 4, (y * 384 + x + 1) * 4));
    assert.deepEqual(at(0, 0), [0, 0, 0, 255]);
    assert.deepEqual(at(1, 0), [0, 0, 0, 0]);
    assert.deepEqual(at(30, 153), [126, 127, 127, 255]);
    assert.deepEqual(at(30, 729), [126, 127, 127, 255]);
    assert.deepEqual(at(383, 575), [221, 48, 29, 255]);
    assert.deepEqual(at(383, 1151), [30, 20, 10, 255]);
  }
});

test('reject malformed, truncated or compressed custom HD fonts', () => {
  const { bytes } = bmp(6);
  assert.throws(() => decodeBtfl(bytes.subarray(0, 50)));
  assert.throws(() => decodeBtfl(bytes.subarray(0, -1)));
  for (const index of [0, 10, 14, 18, 22, 26, 28, 30]) {
    const bad = Buffer.from(bytes);
    bad[index] ^= 1;
    assert.throws(() => decodeBtfl(bad), /BTFL/);
  }
});
