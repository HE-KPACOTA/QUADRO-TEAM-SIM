import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayCell, paintGrid, palFormat, FirmwareOsd } from '../../src/betaflight/osd.js';

test('OFS DisplayPort glyph pages, symbol 0, blink and system markers', () => {
  assert.deepEqual(displayCell(0, 0), { ch: 0, sys: 0, severity: 0, u: 0, v: 0 });
  assert.equal(displayCell(32, 0), null);
  assert.deepEqual(displayCell(0x3ff, 0), { ch: 255, sys: 0, severity: 3, u: 180, v: 558 });
  assert.equal(displayCell(32 | 6 << 11, 0).sys, 6);
  assert.equal(displayCell(1024 | 65, .49).ch, 65);
  assert.equal(displayCell(1024 | 65, .5), null);
  assert.equal(displayCell(1024 | 65, 1).ch, 65);
});

test('draws whole frames only and keeps glyphs in their original grid positions', () => {
  const draws = [];
  const ctx = {
    canvas: { width: 900, height: 640 }, save() {}, restore() {},
    drawImage(...args) { draws.push(args); }, strokeText() {},
    fillText(...args) { draws.push(args); },
  };
  const frame = { cols: 30, rows: 16, present: true, cells: Array(480).fill(32) };
  frame.cells[479] = 0x141;
  frame.cells[31] |= 6 << 11;
  const state = { timeS: 0, radio: { lqPct: 98.6 } };
  paintGrid(ctx, { ...frame, present: false }, state, []);
  paintGrid(ctx, { ...frame, rows: 15 }, state, []);
  assert.deepEqual(draws, []);
  paintGrid(ctx, frame, state, ['normal', 'bold']);
  assert.deepEqual(draws, [
    ['LQ 99%', 30, 60, 180],
    ['bold', 12, 360, 12, 18, 870, 600, 30, 40],
  ]);
});

test('PAL latency is quantized down to 20 ms fields with bounded raster memory', () => {
  assert.deepEqual(palFormat(1280, 800, 59), { delay: 2, w: 1280, h: 800 });
  const { w, h, delay } = palFormat(5120, 2880, 5000);
  assert.equal(delay, 50);
  assert.ok(w * h * (delay + 2) <= 16e6);
});

test('image and OSD stay together during delays, drops, pause, release and reload', () => {
  const osd = Object.create(FirmwareOsd.prototype);
  const pictures = [];
  osd.ctx = { save() {}, restore() {}, drawImage(s) { pictures.push(s.value); } };
  osd.screen = { style: {}, width: 2, height: 1 };
  osd.delay = 2;
  osd.last = -1;
  osd.atlas = [];
  osd.frames = [];
  osd.pending = [];
  osd.free = Array.from({ length: 3 }, () => {
    const source = { width: 2, height: 1 };
    const ctx = {
      canvas: source, save() {}, restore() {}, strokeText() {},
      drawImage(canvas) { source.value = canvas.value; },
      fillText(text) { source.value += text; },
    };
    source.getContext = () => ctx;
    return source;
  });
  const draw = (k, fieldValid = true, paused = false) => osd.update({
    state: { timeS: k / 50, video: { present: true, latencyMs: 40, fieldValid } },
    canvas: { width: 2, height: 1, value: String(k) }, fpv: true, paused,
  });
  osd.receive({ timeS: 0, cols: 1, rows: 1, present: true, cells: [65] });
  draw(0);
  draw(1, false);
  assert.deepEqual(pictures, []);
  osd.receive({ timeS: .04, cols: 1, rows: 1, present: true, cells: [66] });
  draw(2);
  draw(3);
  assert.deepEqual(pictures, ['0A']);
  osd.receive({ timeS: .08, present: false });
  draw(4, true, true);
  assert.deepEqual(pictures, ['0A']);
  draw(4);
  draw(5);
  draw(6);
  assert.deepEqual(pictures, ['0A', '2B', '3B', '4']);
  osd.update({ fpv: false });
  assert.equal(osd.screen.hidden, true);
  assert.equal(osd.pending.length, 0);
  osd.reset();
  assert.equal(osd.frames.length, 0);
});
