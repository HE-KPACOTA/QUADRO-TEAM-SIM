// OSD samples use the simulator's clocks. Pausing never advances a timer.
// Input units are metres, metres per second, degrees, seconds and volts.
const DEG = 180 / Math.PI;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Quad's body frame is +X right, +Y up, -Z forward. Resolve yaw, pitch,
// then roll. Display heading clockwise from -Z, bank right positive, nose up positive.
function attitude({x, y, z, w}) {
  const pitchSin = clamp(2 * (w * x - y * z), -1, 1);
  const vertical = Math.abs(pitchSin) > .9999999;
  const heading = vertical
    ? Math.atan2(2 * (x * z - w * y), 1 - 2 * (y * y + z * z))
    : Math.atan2(-2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  return {
    pitch: Math.asin(pitchSin) * DEG,
    roll: vertical ? 0 : -Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)) * DEG,
    heading: (heading * DEG + 360) % 360,
  };
}

// Supply one mutable track per drone. Call once per frame, even when text
// redraws more slowly. Home follows a new launch point after a reset.
export function sample(quad, input, camMode, track) {
  const {pos: {x,y,z}, flightTime: flight, time: session, armed, speed} = quad;
  if (track.flight === undefined || flight < track.flight || session < track.session ||
      track.generation !== quad.osdReset || (!flight && !armed && !quad.crashed)) {
    Object.assign(track, {
      x, y, z, startX: x, startZ: z, distance: 0, maxSpeed: 0,
      flight: 0, armed: false, armStart: 0, generation: quad.osdReset,
    });
  }
  if (armed && !track.armed) track.armStart = track.flight;
  if (flight > track.flight) {
    track.distance += Math.hypot(x - track.x, y - track.y, z - track.z);
    track.maxSpeed = Math.max(track.maxSpeed, speed);
  }
  Object.assign(track, {x,y,z,flight,session,armed});

  // Legacy replay samples can lack a Battery. In live flight, the
  // hardware model owns both the cell count and the remaining charge.
  const unloaded = 16.8 - (flight / 240) * 2.2;
  return {
    mode: quad.mode, camera: camMode, state: quad.crashed ? 'CRASH' : armed ? 'ARMED' : 'DISARMED',
    session, flight, armed: flight - track.armStart,
    speed, alt: Math.max(0, quad.altitude), vario: quad.vel.y,
    distance: track.distance, home: Math.hypot(x - track.startX, z - track.startZ),
    maxSpeed: track.maxSpeed, ...attitude(quad.quat),
    cells: quad.battery?.cells ?? 4,
    voltage: quad.battery?.voltage ?? Math.max(13.6, unloaded - quad.motor * .9),
    battery: quad.battery?.fraction ?? clamp((unloaded - 13.6) / 3.2, 0, 1),
    powerWarning: batteryWarning(quad.battery),
    throttle: clamp(input.sticks.throttle, 0, 1),
    warning: input.warn || '',
    device: input.gamepad?.connected ? input.gamepad.name || 'USB' : '',
  };
}

// A single still for the layout editor. Never used to supply flight data.
export const example = Object.freeze({
  mode: 'acro', camera: 'fpv', state: 'ARMED',
  flight: 84.36, armed: 62.14, session: 162.8,
  speed: 86 / 3.6, alt: 12.4, vario: 2.3, distance: 1248, home: 185,
  maxSpeed: 118 / 3.6, roll: -10, pitch: -18, heading: 74,
  voltage: 15.6, battery: .76, throttle: .57, warning: '', device: 'TX16S',
});

const locale = {
  ru: { weak:'АКБ · ТЯГА СНИЖЕНА', empty:'АКБ РАЗРЯЖЕНА (R)', kmh:'км/ч', m:'м', ms:'м/с', volt:'В', key:'КЛАВИАТУРА',
    gas:'СБРОСЬ ГАЗ', reset:'СБРОС (R)', crash:'АВАРИЯ (R)', low:'НИЗКОЕ НАПРЯЖЕНИЕ',
    altitude:'ВЫСОТА', velocity:'СКОРОСТЬ', timer:'ТАЙМЕР' },
  be: { weak:'АКБ · ЦЯГА ЗНІЖАНА', empty:'АКБ РАЗРАДЖАНА (R)', kmh:'км/г', m:'м', ms:'м/с', volt:'В', key:'КЛАВІЯТУРА',
    gas:'ЗМЕНШЫ ГАЗ', reset:'СКІД (R)', crash:'АВАРЫЯ (R)', low:'НІЗКАЕ НАПРУЖАННЕ',
    altitude:'ВЫШЫНЯ', velocity:'ХУТКАСЦЬ', timer:'ТАЙМЕР' },
  en: { weak:'LOW BATTERY · REDUCED THRUST', empty:'BATTERY EMPTY (R)', kmh:'km/h', m:'m', ms:'m/s', volt:'V', key:'KEYBOARD',
    gas:'THROTTLE HIGH', reset:'RESET (R)', crash:'CRASH (R)', low:'LOW VOLTAGE',
    altitude:'ALTITUDE', velocity:'SPEED', timer:'TIMER' },
};
export function batteryWarning(battery) {
  return battery?.empty ? 'empty' : battery?.power < 1 ? 'weak' : '';
}

export function powerAlert(battery, lang) {
  const key = batteryWarning(battery);
  return key ? (locale[lang] || locale.ru)[key] : '';
}

export function percentage(fraction) {
  return (fraction > 0 ? Math.max(1, Math.round(fraction * 100)) : 0) + '%';
}

const pad = n => String(n).padStart(2, '0');

function clock(time, precision, separator) {
  const digits = precision === 1 || precision === 2 ? precision : 0;
  const factor = 10 ** digits;
  const ticks = Math.floor(time * factor + 1e-7);
  const seconds = Math.floor(ticks / factor);
  return pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60) +
    (digits ? separator + String(ticks % factor).padStart(digits, '0') : '');
}

export function readings(s, p, lang = 'ru') {
  const t = locale[lang] || locale.ru;
  const decimal = lang === 'en' ? '.' : ',';
  const fixed = (n, places) => n.toFixed(places).replace('.', decimal).replace(/^-0([.,]0+)?$/, '0$1');
  const cells = s.cells ?? 4;
  const imperial = p.units === 'imperial';
  const rate = value => Math.round(value * (imperial ? 3600 / 1609.344 : 3.6)) + ' ' + (imperial ? 'mph' : t.kmh);
  const length = (n, places = 0) => fixed(imperial ? n / .3048 : n, places) + ' ' + (imperial ? 'ft' : t.m);
  const values = {
    pilot: p.pilot || '', mode: s.mode.toUpperCase(), state: s.state,
    speed: rate(s.speed), maxSpeed: rate(s.maxSpeed), alt: length(s.alt, 1),
    vario: fixed(imperial ? s.vario / .3048 : s.vario, 1) + ' ' + (imperial ? 'ft/s' : t.ms),
    distance: length(s.distance), home: length(s.home),
    voltage: fixed(s.voltage, 1) + ' ' + t.volt, cell: fixed(s.voltage / cells, 2) + ' ' + t.volt,
    battery: percentage(s.battery), throttle: Math.round(s.throttle * 100) + '%',
    pitch: Math.round(s.pitch) + '°', roll: Math.round(s.roll) + '°',
    heading: String(Math.round(s.heading) % 360).padStart(3, '0') + '°',
    camera: s.camera.toUpperCase(),
    device: s.device ? s.device.split(' (')[0].trim().slice(0, 18) : t.key,
    warning: '',
  };
  const alarms = new Set();
  function alert(message, ...ids) {
    if (!values.warning) values.warning = message;
    alarms.add('warning');
    for (const id of ids) alarms.add(id);
  }

  // Highest-priority message wins. All triggered readings are marked independently.
  if (s.state === 'CRASH') alert(t.crash, 'state');
  if (s.powerWarning === 'empty') alert(t.empty, 'voltage', 'cell', 'battery');
  if (s.warning === 'THROTTLE HIGH') alert(t.gas, 'throttle');
  else if (s.warning === 'RESET FIRST (R)') alert(t.reset, 'state');
  else if (s.warning) alert(s.warning);
  const limits = p.limits || {};
  if (s.powerWarning === 'weak') alert(t.weak, 'voltage', 'cell', 'battery');
  // Existing threshold values are expressed for a 4S pack. Normalize the
  // limit per cell to avoid a permanent warning on the 1S and 3S models.
  if (limits.voltage > 0 && s.voltage <= limits.voltage * cells / 4) alert(t.low, 'voltage', 'cell', 'battery');
  if (limits.alt > 0 && s.alt >= limits.alt) alert(t.altitude, 'alt');
  if (limits.speed > 0 && s.speed * 3.6 >= limits.speed) alert(t.velocity, 'speed');
  for (let i = 0; i < 2; i++) {
    const timer = p.timers?.[i] || {};
    const seconds = timer.source === 'armed' ? s.armed : timer.source === 'session' ? s.session : s.flight;
    const id = 'timer' + (i + 1);
    values[id] = clock(seconds, timer.prec, decimal);
    if (timer.alarm > 0 && seconds + 1e-9 >= timer.alarm) alert(t.timer + ' ' + (i + 1), id);
  }
  return {values, alarms, roll: s.roll, pitch: s.pitch};
}
