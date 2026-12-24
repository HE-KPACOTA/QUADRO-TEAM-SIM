// All gains are simulator parameters. Both rate curves are kept in every
// profile, so switching the curve type does not discard the other settings.
export const axes = ['roll', 'pitch', 'yaw'];
export const limits = {
  p: [0, 200, 1], i: [0, 200, 1], dMin: [0, 200, 1], dMax: [0, 200, 1], ff: [0, 500, 1],
  rcRate: [.01, 2.55, .01], superRate: [0, .99, .01], expo: [0, 1, .01],
  center: [0, 1000, 1], max: [10, 1998, 1], actualExpo: [0, 1, .01],
  angleStrength: [0, 200, 1], angleLimit: [1, 85, 1],
  horizonStrength: [0, 200, 1], horizonTransition: [1, 100, 1],
  ffTransition: [0, 1, .01], tpa: [0, .95, .01], tpaBreakpoint: [1000, 1990, 1],
  antiGravity: [1, 10, .01], antiThreshold: [0, 1000, 1],
  throttleMid: [.05, .95, .01], throttleExpo: [0, 1, .01],
};

const controls = {
  angleStrength: 50, angleLimit: 55, horizonStrength: 50, horizonTransition: 100,
  ffTransition: 0, tpa: .2, tpaBreakpoint: 1650, antiGravity: 3.5,
  antiThreshold: 350, throttleMid: .5, throttleExpo: 0,
};
const presets = [
  { name: 'Classic', type: 'betaflight', center: 130, max: 540, yawMax: 470, actualExpo: .35 },
  { name: 'Smooth', type: 'actual', center: 80, max: 420, yawMax: 360, actualExpo: .55 },
  { name: 'Sport', type: 'actual', center: 180, max: 850, yawMax: 700, actualExpo: .28 },
];

function number(key, value, fallback) {
  if (!Number.isFinite(value)) return fallback;
  const [min, max, step] = limits[key];
  const scale = 1 / step;
  return Math.round(Math.max(min, Math.min(max, value)) * scale) / scale;
}

function fields(defaults, source) {
  const result = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    result[key] = number(key, source?.[key], fallback);
  }
  return result;
}

export function makeProfile(index = 0, legacyRates) {
  const preset = presets[Number.isInteger(index) ? index : 0] ?? presets[0];
  const { name, type, center, max, yawMax, actualExpo } = preset;
  const pid = {}, rates = {};
  for (const axis of axes) {
    const yaw = axis === 'yaw';
    pid[axis] = { p: yaw ? 100 : 60, i: 45, dMin: yaw ? 0 : 25, dMax: yaw ? 0 : 35, ff: 90 };
    const bf = fields({ rcRate: .7, superRate: yaw ? .7 : .74, expo: .1 },
      preset === presets[0] ? legacyRates?.[axis] : undefined);
    rates[axis] = { ...bf, center, max: yaw ? yawMax : max, actualExpo };
  }
  return { name, type, pid, rates, ...controls };
}

// Build a fresh tree from known fields for both reads and saves. No shared
// nested references between editor drafts, active flights or stored profiles.
export function normalize(bank, legacyRates) {
  const active = Number.isInteger(bank?.active) && bank.active >= 0 && bank.active < presets.length
    ? bank.active : 0;
  const profiles = presets.map((_, index) => {
    const profile = makeProfile(index, legacyRates);
    const source = Array.isArray(bank?.profiles) && bank.profiles[index];
    if (!source || typeof source !== 'object') return profile;
    if (typeof source.name === 'string') {
      const clean = source.name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
      profile.name = [...clean].slice(0, 24).join('').trim() || profile.name;
    }
    if (source.type === 'actual' || source.type === 'betaflight') profile.type = source.type;
    Object.assign(profile, fields(controls, source));
    for (const axis of axes) {
      const gains = fields(profile.pid[axis], source.pid?.[axis]);
      gains.dMin = Math.min(gains.dMin, gains.dMax);
      profile.pid[axis] = gains;
      const rates = fields(profile.rates[axis], source.rates?.[axis]);
      rates.center = Math.min(rates.center, rates.max);
      profile.rates[axis] = rates;
    }
    return profile;
  });
  return { active, profiles };
}

const prefix = 'quadro.tune.v1.';
const temporary = new Map();

export function loadBank(droneId, legacyRates) {
  const key = prefix + droneId;
  let saved = temporary.get(key);
  // A failed write must win over the older disk copy for this session.
  if (!saved) {
    try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* Missing access or invalid JSON. */ }
  }
  return normalize(saved, legacyRates);
}

export function saveBank(droneId, bank) {
  const key = prefix + droneId;
  const snapshot = normalize(bank);
  try {
    localStorage.setItem(key, JSON.stringify(snapshot));
    temporary.delete(key);
    return true;
  } catch {
    temporary.set(key, snapshot);
    return false;
  }
}
