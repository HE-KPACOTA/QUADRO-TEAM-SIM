import { RaceTimer } from '../../map-editor/src/race/timer.js';

// Distances are 3-D. Flying over a circuit at rooftop height is not an entry.
const range = new Map([[75, 12], [130, 16], [200, 21], [330, 25]]);

function gateDistance2({ x, y, z }, { center }) {
  return (x - center[0]) ** 2 + (y - center[1]) ** 2 + (z - center[2]) ** 2;
}

export function approach(tracks, mm, pos) {
  if (!range.has(mm)) return null;
  let d2 = range.get(mm) ** 2;
  let nearest = null;
  for (const track of tracks) {
    if (track.mm !== mm) continue;
    const { x, z, ground } = track.spawn;
    let distance = (pos.x-x)**2 + (pos.y-ground)**2 + (pos.z-z)**2;
    for (const gate of track.steps) distance = Math.min(distance, gateDistance2(pos, gate));
    if (distance <= d2) {
      nearest = track;
      d2 = distance;
    }
  }
  return nearest;
}

export function recordKey(track) {
  const venue = track.venue==='luzhniki' ? 'luzhniki' : 'savok';
  return 'quadro.' + venue + (track.sitl ? '.sitl' : '') + '.tt.v1.' + track.mm + '.' + track.id;
}

export function bestTime(track) {
  try {
    const n = Number(localStorage.getItem(recordKey(track)));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch { return null; }
}

export function stamp(s) {
  const ms = Math.round(s * 1000);
  const two = n => String(n).padStart(2, '0');
  return two(Math.floor(ms / 60000)) + ':' + two(Math.floor(ms / 1000) % 60) +
    '.' + String(ms % 1000).padStart(3, '0');
}

export class Trials {
  constructor(tracks, spec) {
    this.mm = spec.mm;
    this.radius = spec.radius;
    this.tracks = tracks.filter(t => t.mm === this.mm && range.has(t.mm));
    this.active = this.timer = this.target = null;
    this.result = null;
  }

  invitation(quad) {
    if (this.active || quad.crashed || quad.battery.empty) return null;
    const nearest = approach(this.tracks, this.mm, quad.pos);
    return this.target && this.target !== nearest ? null : nearest;
  }

  cycle() {
    if (this.active) return;
    this.target = this.tracks[this.tracks.indexOf(this.target) + 1] ?? null;
  }

  // Never start from a cached prompt or an ID supplied by an outside map.
  join(quad) {
    const track = this.invitation(quad);
    if (!track || track.mm !== this.mm) return false;
    this.active = track;
    this.timer = new RaceTimer(track.steps, this.radius, { countdown:3 });
    this.target = this.result = null;
    return true;
  }

  leave() {
    this.active?.highlight(null);
    this.active = this.timer = this.result = null;
  }

  update() {
    if (!this.active) return;
    const { index, steps, elapsed } = this.timer;
    this.active.highlight(index);
    if (this.result || index !== steps.length) return;
    const previous = bestTime(this.active);
    const improved = !previous || elapsed < previous;
    this.result = { elapsed, best:improved ? elapsed : previous, improved, saved:true };
    if (improved) {
      try { localStorage.setItem(recordKey(this.active), String(elapsed)); }
      catch { this.result.saved = false; }
    }
  }
}
