// Canonical Gamepad API indices are zero-based; only the UI numbers them from 1.
export const sticks = ['throttle', 'roll', 'pitch', 'yaw'];
export const channels = [...sticks, 'reset', 'restart', 'point', 'mode', 'arm', 'camera'];
const limit = n => Math.max(-1, Math.min(1, n));
export const presetName = pad => pad.mapping === 'standard' ? 'gamepadStandard' : 'gamepadRC';
export const deviceKey = pad => JSON.stringify([pad.id, pad.mapping || '', pad.axes.length, pad.buttons.length]);

export function scanPads() {
  try {
    const pads = Array.from(navigator.getGamepads?.() || []);
    return { pads: pads.filter(p => p?.connected && p.axes.length >= 4), blocked: false };
  } catch {
    return { pads: [], blocked: true };
  }
}

export function findPad(pads, choice) {
  if (!choice?.key) return pads[0];
  const matches = pads.filter(p => deviceKey(p) === choice.key);
  return matches.find(p => p.index === choice.index) ?? matches[0];
}

export function binding(p, key) {
  if (Number.isInteger(p[key + 'Axis'])) return 'a' + p[key + 'Axis'];
  if (Number.isInteger(p[key + 'Button'])) return 'b' + p[key + 'Button'];
  return '';
}

function set(p, key, value) {
  delete p[key + 'Axis'];
  delete p[key + 'Button'];
  if (value) p[key + (value[0] === 'a' ? 'Axis' : 'Button')] = Number(value.slice(1));
}

// Swapping two sticks is convenient. Never reassign a switch to an unrelated
// action silently (especially the motor switch). Return the affected row.
export function assign(p, key, value) {
  if (!channels.includes(key) || (value && !/^[ab]\d+$/.test(value))) return;
  if (sticks.includes(key) && !value.startsWith('a')) return;
  const old = binding(p, key);
  if (value === old) return;
  const other = value && channels.find(k => k !== key && binding(p, k) === value);
  if (other) {
    if (sticks.includes(other) && !sticks.includes(key)) return { busy: other };
    set(p, other, sticks.includes(other) ? old : '');
  }
  set(p, key, value);
  return other ? { changed: other } : {};
}

export function available(pad, code) {
  if (!code) return false;
  const index = Number(code.slice(1));
  return index >= 0 && index < (code[0] === 'a' ? pad.axes.length : pad.buttons.length);
}

export function profile(input, pad) {
  const saved = input.controllers?.profiles?.[deviceKey(pad)];
  if (saved && sticks.every(k => Number.isInteger(saved[k+'Axis']) &&
      available(pad, binding(saved, k))) && Number.isFinite(saved.deadband)) return saved;
  return input[presetName(pad)];
}

export function draftFor(input, pad, factory = false) {
  const source = factory ? input.defaults[presetName(pad)] : profile(input, pad);
  const draft = structuredClone(source);
  draft.stickMode ??= 2;
  draft.calibration ??= {};
  for (const key of channels) {
    if (!available(pad, binding(draft, key))) set(draft, key, '');
  }
  return draft;
}

export function commitProfile(input, pad, draft, save) {
  const key = deviceKey(pad);
  const controllers = {
    selected: { key, index: pad.index },
    profiles: { ...input.controllers?.profiles, [key]: structuredClone(draft) },
  };
  if (!save({ controllers })) return false;
  input.controllers = controllers;
  return true;
}

export function rawSignal(pad, code) {
  if (!available(pad, code)) return null;
  const i = Number(code.slice(1));
  return code[0] === 'a' ? limit(pad.axes[i]) : (pad.buttons[i]?.pressed ? 1 : -1);
}

// The monitor, wizard preview and actual game use this same transformation.
export function signal(pad, p, key) {
  const code = binding(p, key);
  let v = rawSignal(pad, code);
  if (v === null) return null;
  const stick = sticks.includes(key);
  const c = stick && p.calibration?.[code];
  if (c && c.min < c.center && c.center < c.max) {
    v = limit((v - c.center) / (v < c.center ? c.center - c.min : c.max - c.center));
  }
  if (p[key+'Invert']) v = -v;
  if (!stick) return v;
  if (key === 'throttle' && !p.springThrottle) return v;
  const db = Math.max(0, Math.min(.95, p.deadband || 0));
  const result = Math.abs(v) <= db ? 0 : (v - Math.sign(v) * db) / (1 - db);
  return key === 'throttle' ? Math.max(0, result) : result;
}

export function controls(pad, p) {
  const t = signal(pad, p, 'throttle');
  return {
    roll: signal(pad, p, 'roll') ?? 0,
    pitch: signal(pad, p, 'pitch') ?? 0,
    yaw: signal(pad, p, 'yaw') ?? 0,
    throttle: t === null ? 0 : p.springThrottle ? t : (t + 1) / 2,
  };
}

export function detect(pad, start, buttons, excluded = []) {
  const diffs = Array.from(pad.axes, (v, i) => ({ code: 'a' + i, delta: v - start.axes[i] }));
  if (buttons) pad.buttons.forEach((b, i) => {
    if (b.pressed && !start.buttons[i]) diffs.push({ code: 'b' + i, delta: 2 });
  });
  const [first, next] = diffs.filter(d => !excluded.includes(d.code))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  if (first && Math.abs(first.delta) >= .42 &&
      (!next || Math.abs(first.delta) > Math.abs(next.delta) + .16)) return first;
  return null;
}

export function positions(v, mode) {
  const swapX = mode === 3 || mode === 4;
  const swapY = mode === 1 || mode === 3;
  const t = v.throttle * 2 - 1;
  return [
    [swapX ? v.roll : v.yaw, swapY ? v.pitch : t],
    [swapX ? v.yaw : v.roll, swapY ? t : v.pitch],
  ];
}
