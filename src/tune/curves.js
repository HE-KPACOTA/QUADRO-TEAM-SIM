// Inputs are calibrated, normalized stick values. Rates are degrees/second.
// Keep all consumers (physics, graph, bench and Max Vel) on this same path.
const bound = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export function rateDps(x, profile, axis) {
  const r = profile.rates[axis];
  const stick = bound(x, -1, 1);
  const a = Math.abs(stick);
  if (profile.type === 'actual') {
    const bend = a * (1 - r.actualExpo + r.actualExpo * a ** 4);
    return stick * (r.center + (r.max - r.center) * bend);
  }
  const rc = r.rcRate + Math.max(0, r.rcRate - 2) * 14.54;
  const expo = 1 - r.expo + r.expo * a ** 3;
  const degrees = 200 * rc * stick * expo / Math.max(.01, 1 - a * r.superRate);
  return bound(degrees, -1998, 1998);
}

// Classic Mid + Expo, continuous across the midpoint. Hover has its own
// vertical speed controller, whose neutral is always half stick.
export function throttleCurve(t, profile) {
  const mid = profile.throttleMid;
  const offset = bound(t, 0, 1) - mid;
  const fraction = offset / (offset < 0 ? mid : 1 - mid);
  return bound(mid + offset * (1 - profile.throttleExpo * (1 - fraction * fraction)), 0, 1);
}

export function attenuation(t, profile) {
  const over = (1000 * (t + 1) - profile.tpaBreakpoint) / (2000 - profile.tpaBreakpoint);
  return 1 - profile.tpa * bound(over, 0, 1);
}

export function levelShare(sticks, profile) {
  const travel = Math.max(Math.abs(sticks.roll), Math.abs(sticks.pitch));
  return bound(1 - 100 * travel / profile.horizonTransition, 0, 1);
}
