import { RateLoop } from './loop.js';
import { rateDps, throttleCurve } from './curves.js';

// An isolated rate loop, with exactly the same gains, filters and tick as
// the game. This is a repeatable step response, not recorded telemetry.
export function stepResponse(profile, axis, stickThrottle) {
  const pid = new RateLoop(), points = [];
  let velocity = 0;
  const dt = 1 / 240, angle = Math.PI / 180;
  const demand = rateDps(.6, profile, axis);
  const power = Math.max(.04, throttleCurve(stickThrottle, profile));
  for (let k = 0; k <= 144; k++) {
    const on = k >= 12 && k < 84;
    const goal = on ? demand : 0;
    pid.begin(dt, on ? power : .18, profile);
    velocity = pid.axis(axis, dt, goal * angle, velocity, on ? .6 : 0, profile, false);
    points.push({ goal, response: velocity / angle });
  }
  return points;
}

export function paintBench(svg, profile, axis, throttle, t) {
  const data = stepResponse(profile, axis, throttle);
  const values = data.map(d => d.response);
  const target = data[12].goal;
  const peak = Math.max(...values);
  const hi = Math.max(50, Math.ceil(Math.max(peak, target) / 50) * 50);
  const lo = Math.min(-hi * .15, Math.min(...values));
  const y = v => (12 + (hi - v) * 147 / (hi - lo)).toFixed(2);
  const x = n => (40 + 337 * n / 144).toFixed(2);
  const line = key => data.map((sample, n) => (n ? 'L' : 'M') + x(n) + ',' + y(sample[key])).join('');
  const grid = [];
  for (let i = 0; i <= 6; i++) {
    const xx = x(i * 24);
    grid.push(`<path d="M${xx} 12V159"/><text x="${xx}" y="178" text-anchor="middle">${i * 100}</text>`);
  }
  for (let i = 0; i <= 4; i++) {
    const v = hi * i / 4;
    grid.push(`<path d="M40 ${y(v)}H377"/><text x="32" y="${+y(v)+4}" text-anchor="end">${Math.round(v)}</text>`);
  }
  svg.innerHTML = `<g stroke="#dfe4eb">${grid.join('')}</g>
    <path d="${line('goal')}" fill="none" stroke="#6b778a" stroke-dasharray="6 4" stroke-width="2"/>
    <path d="${line('response')}" fill="none" stroke="#e00420" stroke-linejoin="round" stroke-width="2.6"/>`;
  const hint = t('targetRate') + ' ' + Math.round(target) + ' · ' + t('peak') + ' ' + Math.round(peak) + ' ' + t('unit');
  svg.setAttribute('aria-label', hint);
  return hint;
}
