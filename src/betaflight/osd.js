import { transport } from './endpoint.js';
import { hangarVideo, lensRect } from './hangarLink.js';
import { videoProfile } from './videoProfile.js';
import { hdAtlas } from './hdFont.js';
import { DigitalReceiver, drawDigital, hdPatterns } from './videoReceiver.js';
import { FacadeEcho } from './echo.js';
import { VideoShadow } from './videoShadow.js';

// OFS v18 OsdFrame is a complete, committed MSP DisplayPort screen. The
// radio telemetry, Classic OSD and menus do not supply any of these cells.
const CELL_W = 12, CELL_H = 18, PAGE_H = 16 * CELL_H;
const COLORS = ['#fff', '#fff', '#ffb824', '#ff4545'];
const SYSTEM = ['', 'GVOLT', 'VVTX', 'BRATE', 'DLY', 'DIST', 'LQ', 'GDVR', 'VDVR', 'WARN', 'VTEMP', 'FAN'];
const clamp01 = n => Math.max(0, Math.min(1, n || 0));

export function displayCell(packed, timeS) {
  const ch = packed & 255;
  const sys = (packed >> 11) & 31;
  if ((!sys && ch === 32) || ((packed & 1024) && Math.floor(timeS * 2) % 2)) return null;
  const severity = (packed >> 8) & 3;
  return { ch, sys, severity, u: (ch % 16) * CELL_W,
    v: (ch >> 4) * CELL_H + (severity ? PAGE_H : 0) };
}

function sysText(sys, state, hd) {
  const lag = hd ? Math.round(1000 / 60) : state.video?.latencyMs, lq = state.radio?.lqPct;
  let value = '--';
  if (sys === 4 && Number.isFinite(lag)) value = lag + 'ms';
  if (sys === 6 && Number.isFinite(lq)) value = Math.round(lq) + '%';
  return (SYSTEM[sys] || 'SYS') + ' ' + value;
}

function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// Pre-tint only the white pixels of the bold face. Never read the game
// framebuffer back to JavaScript. The atlas is served by the local OFS bridge.
function tint(image, rgb) {
  const result = surface(image.width, image.height);
  const ctx = result.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.height);
  const color = parseInt(rgb.slice(1), 16);
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (pixels.data[i] < 128) continue;
    pixels.data[i] = color >> 16;
    pixels.data[i + 1] = (color >> 8) & 255;
    pixels.data[i + 2] = color & 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return result;
}

export function paintGrid(ctx, frame, state, atlas, hd = false) {
  const scale = hd ? 2 : 1;
  if (!frame?.present) return;
  const { rows, cols, cells } = frame;
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 ||
      rows > 64 || cols > 128 || cells?.length !== rows * cols) return;
  const w = ctx.canvas.width / cols, h = ctx.canvas.height / rows;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.font = Math.max(1, Math.floor(h * .74)) + 'px "QUADRO OSD", monospace';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, h / 10);
  ctx.strokeStyle = '#000';
  for (let i = 0; i < cells.length; i++) {
    const cell = displayCell(cells[i], state.timeS);
    if (!cell) continue;
    const { ch, sys, severity, u, v } = cell;
    const x = Math.round((i % cols) * w), y = Math.round(Math.floor(i / cols) * h);
    const image = atlas[severity];
    if (image && !sys) {
      ctx.drawImage(image, u * scale, v * scale, CELL_W * scale, CELL_H * scale, x, y,
        Math.round((i % cols + 1) * w) - x, Math.round((Math.floor(i / cols) + 1) * h) - y);
    } else {
      const text = sys ? sysText(sys, state, hd) : (ch >= 33 && ch <= 126 ? String.fromCharCode(ch) : '·');
      ctx.fillStyle = COLORS[severity];
      ctx.strokeText(text, x, y + h / 2, w * text.length);
      ctx.fillText(text, x, y + h / 2, w * text.length);
    }
  }
  ctx.restore();
}

function scanTile() {
  const tile = surface(2, 2);
  const ctx = tile.getContext('2d');
  ctx.fillStyle = '#0000000a';
  ctx.fillRect(0, 0, 2, 1);
  return tile;
}

function grainTile() {
  const tile = surface(384, 256);
  const ctx = tile.getContext('2d');
  const noise = ctx.createImageData(tile.width, tile.height);
  let seed = 0x7d80b;
  for (let p = 0; p < noise.data.length; p += 4) {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    noise.data[p] = noise.data[p + 1] = noise.data[p + 2] = 48 + (seed >>> 25) * 1.2;
    noise.data[p + 3] = 255;
  }
  ctx.putImageData(noise, 0, 0);
  return tile;
}

// The picture and glyphs pass through the same receiver. An invalid field
// leaves the earlier image intact. Sync loss can still deliver rolling snow.
function transmit(ctx, source, video, k, grain, echo = 0, weave) {
  const { width: w, height: h } = source;
  const v = video?.present ? video : { sync:3, noise:1 };
  ctx.save();
  if (v.sync === 3) {
    const roll = Math.floor((k * .013 % 1) * h);
    ctx.drawImage(source, 0, -roll);
    if (roll) ctx.drawImage(source, 0, h - roll);
  } else {
    ctx.drawImage(source, 0, 0);
    if (v.sync === 2) {
      const row = Math.floor((k * .007 % 1) * h);
      for (let y = row; y < Math.min(h, row + h * .09); y += 3) {
        const shift = Math.floor(w * (.024 + .02 * Math.sin(y + k)));
        ctx.drawImage(source, 0, y, w, 3, shift, y, w, 3);
      }
    }
  }
  // The same ghost and line errors affect the broadcast glyphs and picture.
  const noise = clamp01((v.noise || 0) + echo * .11 + (v.sync === 3 ? .85 : 0));
  if (v.sync !== 3 && (echo > .015 || noise > .14)) {
    ctx.globalAlpha = Math.min(.38, echo * .29 + noise * .18);
    ctx.drawImage(source, Math.round(3 + 9 * echo + 4 * noise), 0);
    ctx.globalAlpha = 1;
  }
  if (v.sync !== 3 && (noise > .24 || echo > .32)) {
    const n = Math.ceil(5 * noise + 2 * echo);
    for (let i = 0; i < n; i++) {
      const row = Math.imul(k + i * 87, 0x9e3779b1) >>> 0;
      const y = Math.floor((row >>> 16) / 65536 * h);
      const slice = Math.min(h - y, 2 + (row & 15));
      const dx = Math.round(((row >>> 8 & 255) / 127 - 1) * (noise * 18 + echo * 4));
      ctx.drawImage(source, 0, y, w, slice, dx, y, w, slice);
    }
  }
  if (noise > 0) {
    ctx.translate(-((k * 73) % 384), -((k * 109) % 256));
    ctx.globalAlpha = v.sync === 3 ? Math.max(.84, noise) : noise * (.48 + .52 * noise);
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w + 384, h + 256);
  }
  ctx.restore();
  // A faint PAL line weave. Use one tiled draw for the entire field.
  if (weave && w > 240 && v.sync !== 3) {
    ctx.save();
    ctx.translate(0, -(k & 1));
    ctx.fillStyle = weave;
    ctx.fillRect(0, 0, w, h + 1);
    ctx.restore();
  }
  const count = Math.floor(480 * clamp01(v.sparkles));
  for (let i = 0; i < count; i++) {
    const hash = Math.imul((i + k * 499) ^ (i << 12), 0x9e3779b1) >>> 0;
    ctx.fillStyle = hash & 1 ? '#eee' : '#121212';
    ctx.fillRect((hash >>> 16) * w / 65536, (hash & 65535) * h / 65536, w * .007, Math.max(1, h / 440));
  }
}

// A fixed-size queue of PAL fields. Reuse 2D surfaces instead of reading
// pixels or recording video. The 16 MP budget includes the output screen.
export function palFormat(width, height, latencyMs) {
  const delay = Math.min(50, Math.max(0, Math.floor((Number(latencyMs) || 0) / 20)));
  const scale = Math.min(1, Math.sqrt(16e6 / ((delay + 2) * width * height)));
  return { delay, w: Math.max(1, Math.floor(width * scale)), h: Math.max(1, Math.floor(height * scale)) };
}

export class FirmwareOsd {
  constructor(droneId, colliders, installedHd, hangar) {
    this.hangar = hangar;
    this.profile = videoProfile(droneId, installedHd);
    this.facades = new FacadeEcho(colliders);
    this.digital = this.profile.hd ? new DigitalReceiver() : null;
    this.shadow = this.digital ? new VideoShadow(colliders) : null;
    this.screen = surface(1, 1);
    this.screen.id = 'bf-osd';
    this.screen.dataset.video = this.profile.id;
    this.screen.setAttribute('aria-hidden', 'true');
    this.screen.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none';
    this.classic = document.createElement('style');
    this.classic.textContent = '#hud,#qosd-flight{display:none!important}';
    document.body.append(this.classic, this.screen);
    this.ctx = this.screen.getContext('2d', { alpha: false });
    if (this.profile.hd) this.patterns = hdPatterns(this.ctx);
    else {
      this.grain = this.ctx.createPattern(grainTile(), 'repeat');
      this.weave = this.ctx.createPattern(scanTile(), 'repeat');
    }
    this.atlas = [];
    this.image = new Image();
    this.image.onload = () => {
      const image = this.image;
      if (image.width === 16 * CELL_W && image.height === 2 * PAGE_H) {
        const face = this.profile.hd ? hdAtlas(image) : image;
        this.atlas = [face, face, tint(face, COLORS[2]), tint(face, COLORS[3])];
        this.screen.dataset.font = face.dataset.font || 'OFS PAL';
      }
    };
    if (transport) this.image.src = transport.font;
    this.reset();
  }

  sample(state, pos, status) {
    // Process RF samples at their own cadence, even on a slow rendering host.
    this.status = status;
    const feed = hangarVideo(state, this.hangar, status);
    this.feed = feed;
    const ray = feed.clean ? {fadeDb:0,echo:0} : this.facades.sample(pos, state.vtx?.freqMhz);
    if (!this.digital) { this.link = ray; return; }
    const shadow = !feed.clean && (this.shadow?.between(this.facades.pilot, pos) ?? false);
    this.link = this.digital.sample(feed.video, state.timeS, ray.fadeDb, shadow);
  }

  receive(frame) {
    if (!Number.isFinite(frame?.timeS)) return;
    if (this.profile && frame.present) {
      if (frame.cols !== this.profile.cols || frame.rows !== this.profile.rows ||
          frame.cells?.length !== frame.cols * frame.rows) {
        this.frames = [];
        this.screen.dataset.grid = 'mismatch';
        return;
      }
      this.screen.dataset.grid = frame.cols + 'x' + frame.rows;
    }
    this.frames.push(frame);
    // StreamOsd transmits on change only. A long-lived screen stays valid
    // until the FC explicitly releases it (present=false).
    if (this.frames.length > 72) this.frames.shift();
  }

  reset(spawn) {
    if (spawn) this.facades.reset(spawn);
    this.digital?.reset();
    this.link = this.feed = null;
    if (this.screen.dataset) delete this.screen.dataset.grid;
    this.frames = [];
    this._clear();
  }

  _clear() {
    this.screen.hidden = true;
    this.screen.style.filter = 'none';
    if (this.screen.dataset) delete this.screen.dataset.signal;
    this.screen.width = this.screen.height = 1;
    this.last = -1;
    this.free = [];
    this.pending = [];
  }

  update({ state, fpv, paused, canvas }) {
    if (!fpv || !Number.isFinite(state?.timeS) || state.timeS < 0 || !canvas?.width || !canvas.height) {
      if (!this.screen.hidden) this._clear();
      return;
    }
    if (paused) return;
    const feed = this.feed ?? hangarVideo(state, this.hangar, this.status);
    const video = feed.video;
    const hd = this.profile?.hd === true;
    // Keep the original camera projection. These are sample grids displayed
    // over the same viewport, not a crop or a change to the pilot's FOV.
    const { w, h, delay } = hd ? { w:1280, h:720, delay:1 } :
      palFormat(Math.min(720, canvas.width), Math.min(576, canvas.height), video?.present ? video.latencyMs : 0);
    const k = Math.floor(state.timeS * (this.profile?.hz ?? 50) + 1e-8);
    if (k < this.last) this.reset();
    if (this.delay !== delay || this.screen.width !== w || this.screen.height !== h) {
      this._clear();
      this.delay = delay;
      this.screen.width = w;
      this.screen.height = h;
    }
    const shape = this.hangar?.optics?.shape;
    const area = [0,1,2].includes(shape) ? lensRect(canvas.width, canvas.height, shape) : null;
    if (area && (this.inputWidth !== canvas.width || this.inputHeight !== canvas.height)) {
      this.inputWidth = canvas.width;
      this.inputHeight = canvas.height;
      Object.assign(this.screen.style, {
        left:100 * area.x / canvas.width + '%', top:100 * area.y / canvas.height + '%',
        width:100 * area.w / canvas.width + '%', height:100 * area.h / canvas.height + '%',
      });
    }
    if (k === this.last) return;
    this.last = k;
    this.screen.hidden = false;
    if (hd || !video?.present || video.sync === 3 || video.fieldValid !== false) {
      const source = this.free.pop() || surface(w, h);
      const capture = source.getContext('2d', { alpha:false });
      capture.imageSmoothingEnabled = true;
      if (feed.cameraOff) {
        capture.fillStyle = '#090b10';
        capture.fillRect(0,0,w,h);
      } else if (area) capture.drawImage(canvas, area.x, area.y, area.w, area.h, 0, 0, w, h);
      else capture.drawImage(canvas, 0, 0, w, h);
      this.pending.push({ source, state, k, reception:this.link, feed });
    }

    let due;
    while (this.pending.length && this.pending[0].k <= k - delay) {
      if (due) this.free.push(due.source);
      due = this.pending.shift();
    }
    if (!due) return;
    const frame = due.feed.osdOff ? null : this.frames.findLast(f => f.timeS <= due.state.timeS + 1e-8);
    const link = due.feed.video;
    let signal;
    if (hd) {
      // An absent or damaged PAL field is not a digital frame-drop request.
      // Use physical video SNR and a fixed one-sample playout delay.
      const rf = due.reception ?? this.digital.sample(link, due.state.timeS);
      drawDigital(this.ctx, due.source, rf, due.k, this.patterns);
      if (!rf.lost) paintGrid(this.ctx, frame, due.state, this.atlas, true);
      signal = rf.lost ? 'lost' : rf.damage > .02 ? 'degraded' : 'clear';
    } else {
      paintGrid(due.source.getContext('2d'), frame, due.state, this.atlas);
      transmit(this.ctx, due.source, link, due.k, this.grain, due.reception?.echo, this.weave);
      const color = link?.present ? clamp01(link.chroma ?? 1) : 1;
      const filter = color === 1 ? 'none' : 'saturate(' + color + ')';
      if (this.screen.style.filter !== filter) this.screen.style.filter = filter;
      signal = !link?.present || link.sync === 3 ? 'lost' : link?.noise > .08 ? 'degraded' : 'clear';
    }
    if (this.screen.dataset && this.screen.dataset.signal !== signal) this.screen.dataset.signal = signal;
    this.free.push(due.source);
  }

  destroy() {
    this.reset();
    this.image.onload = null;
    this.classic.remove();
    this.screen.remove();
  }
}
