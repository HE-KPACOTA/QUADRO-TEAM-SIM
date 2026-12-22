// OFS v18 checks the original first-boot diff on EVERY launch, even after
// Configurator has changed the EEPROM. An imported quad keeps its PAL seed.
// The active HD settings are saved by the FC, on its own copy of the EEPROM.
import { lstat, mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { join, toNamespacedPath } from 'node:path';
import { videoProfile } from '../../src/betaflight/videoProfile.js';
import { modelId } from './contract.mjs';
import { firmware, osdLayout } from './profiles.mjs';
import { withSitl } from './sitl-client.mjs';

// Low 32 bits of OFS firmware_dir's FNV-1a 64 over the canonical TOML path.
// The model directory, the quad stem and the OFS slot together identify a pilot.
export function firmwareKey(dir, id) {
  const stem = 'quadro-' + id;
  let hash = 0x84222325;
  // Rust canonicalize() prefixes Windows paths with the extended path namespace.
  for (const byte of Buffer.from(toNamespacedPath(join(dir, 'quads', stem + '.toml')))) {
    hash = Math.imul(hash ^ byte, 0x1b3);
  }
  return stem + '-' + (hash >>> 0).toString(16).padStart(8, '0');
}

async function file(path) {
  const st = await lstat(path);
  if (!st.isFile() || st.size > 65536) throw Error('Некорректный файл профиля SITL ' + path);
  return readFile(path);
}
const normalize = diff => diff.toString().replaceAll('\r\n', '\n').trimEnd();

export async function videoStorage(data, id) {
  const base = join(await realpath(data), 'models', modelId(id));
  if (!videoProfile(id).hd) return { dir:base, palSeed:true };
  const dir = base + '-hd';
  const from = firmwareKey(base, id), to = firmwareKey(dir, id);
  if (from === to) throw Error('Совпали ключи профилей PAL и HD');
  const entries = await readdir(data, {withFileTypes:true});
  const slots = key => entries.filter(e => e.name.startsWith(key) && /^(?:-s[1-9][0-9]*)?$/.test(e.name.slice(key.length)))
    .map(e => {
      if (!e.isDirectory()) throw Error('Некорректный каталог SITL ' + e.name);
      return e.name.slice(key.length);
    });
  const targets = slots(to), sources = slots(from);
  const pal = normalize(firmware(id, false));
  const readSeed = async name => normalize(await file(join(data, name, 'betaflight.diff')));
  // A fresh HD installation keeps booting from HD even if a separate PAL
  // profile later appears after a downgrade. Never replace an existing slot.
  if (targets.length && await readSeed(to + targets[0]) !== pal) return { dir, palSeed:false };
  for (const slot of sources) {
    if (targets.includes(slot)) continue;
    if (await readSeed(from + slot) !== pal) throw Error('Неизвестный исходный профиль PAL для ' + id);
    const eeprom = await file(join(data, from + slot, 'eeprom.bin'));
    // EEPROM_SIZE in the pinned SITL target. Reject a partial copy.
    if (eeprom.length !== 32768) throw Error('Некорректный размер EEPROM для ' + id);
    const stage = await mkdtemp(join(data, '.hd-import-'));
    try {
      await writeFile(join(stage, 'eeprom.bin'), eeprom, { mode:0o600 });
      await writeFile(join(stage, 'betaflight.diff'), firmware(id, false), { mode:0o600 });
      // Atomic publish. The source pair remains intact for a rollback.
      await rename(stage, join(data, to + slot));
    } finally {
      await rm(stage, { recursive:true, force:true });
    }
  }
  return { dir, palSeed: !!(sources.length || targets.length) };
}

const OSD_CONFIG = 84, SET_OSD_CONFIG = 85, SET_OSD_CANVAS = 188, OSD_CANVAS = 189;

// Change only stock positions. A hidden element or a different profile mask
// counts as an edit. No PID, rates, alarm or other settings are re-sent.
export function hdPositions(id, cfg) {
  const count = cfg[7];
  if (cfg.length < 10 || count < 47 || cfg.length < 10 + count * 2 ||
      (cfg[0] & 0x60) !== 0x60 || cfg[1] !== 1) {
    throw Error('Ожидался активный MSP DisplayPort PAL для переноса в HD');
  }
  const layout = osdLayout(id);
  const position = item => cfg.readUInt16LE(10 + item.index * 2);
  // Configurator may have switched a previously HD quad to PAL. Detect
  // the collapsed factory layout as a group, never by one custom edge item.
  const cropped = layout.filter(item => item.clamped !== item.hd);
  const collapsed = cropped.every(item => position(item) === item.clamped);
  return layout.filter(item => position(item) === item.pal ||
    (collapsed && item.clamped !== item.hd && position(item) === item.clamped));
}

export async function ensureHd({ id, port, advance, state, video = videoProfile(id) }) {
  const { cols, rows } = video;
  const matches = data => data.length === 2 && data[0] === cols && data[1] === rows;
  const changed = await withSitl(port, advance, async (request, send) => {
    const canvas = await request(OSD_CANVAS);
    if (matches(canvas)) return null;
    if (canvas.length !== 2 || canvas[0] !== 30 || canvas[1] !== 16 ||
        state.running || state.motorCmd.length !== 4 || state.motorCmd.some(m => m !== 0)) {
      throw Error('Не удалось безопасно перенести настройки OSD в HD');
    }
    const items = hdPositions(id, await request(OSD_CONFIG));
    for (const { index, hd } of items) await request(SET_OSD_CONFIG, [index, hd & 255, hd >> 8]);
    // The pinned BF saves and reboots on PAL -> HD, before replying to 188.
    send(SET_OSD_CANVAS, [cols, rows]);
    for (let i=0; i<40; i++) {
      if ((await advance(.25)).fcRestarts === state.fcRestarts + 1) return items;
    }
    throw Error('Betaflight не подтвердил перезапуск после перехода в HD');
  });
  if (!changed) return false;
  await advance(1);
  await withSitl(port, advance, async request => {
    const canvas = await request(OSD_CANVAS);
    const cfg = await request(OSD_CONFIG);
    if (!matches(canvas) || cfg[1] !== 3 ||
        changed.some(({index, hd}) => cfg.readUInt16LE(10 + index * 2) !== hd)) {
      throw Error('Проверка HD OSD после перезапуска не прошла');
    }
  });
  return true;
}
