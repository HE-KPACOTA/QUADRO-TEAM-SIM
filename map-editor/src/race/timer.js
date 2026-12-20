// Inputs are world-space metres, seconds and orthonormal gate axes.
// A gate's normal points in the allowed direction of travel.
const EPS = 1e-8
const REARM = .001 // metres away from the plane after a touch
const dot = (v, x, y, z) => v[0] * x + v[1] * y + v[2] * z

function plane(step) {
  const { center, normal: n, right: r, w, h, bottom } = step
  const up = [r[1]*n[2]-r[2]*n[1], r[2]*n[0]-r[0]*n[2], r[0]*n[1]-r[1]*n[0]]
  return { center, n, r, up, halfW: w / 2, halfH: h / 2, bottom, side: 0 }
}

function signed(g, p) {
  return dot(g.n, p.x - g.center[0], p.y - g.center[1], p.z - g.center[2])
}

// Test the intersection itself, even when both sampled positions are far away.
// Keep the body clear of the frame. An open top has only a world-Y lower bound.
function crossing(g, a, b, d0, d1, radius) {
  const t = Math.min(1, Math.max(0, d0 / (d0 - d1)))
  const x = a.x + (b.x - a.x) * t - g.center[0]
  const y = a.y + (b.y - a.y) * t - g.center[1]
  const z = a.z + (b.z - a.z) * t - g.center[2]
  const width = g.halfW - Math.abs(dot(g.r, x, y, z))
  const height = g.halfH === Infinity
    ? y + g.center[1] - (g.bottom ?? -Infinity)
    : g.halfH - Math.abs(dot(g.up, x, y, z))
  return { t, forward: d1 > d0, inside: Math.min(width, height) >= radius - EPS }
}

export class RaceTimer {
  constructor(steps, radius = .16, { countdown = 0 } = {}) {
    this.steps = steps
    this.radius = radius
    this._planes = steps.map(plane)
    // Without a countdown, retain the original flying-start time trial.
    this._delay = Math.max(0, countdown)
    this.reset()
  }

  get counting() { return this._remaining > 0 }

  get countdown() {
    if (this.counting) return Math.max(1, Math.ceil(this._remaining - EPS))
    if (this._delay && this.elapsed < .5 && this.index < this.steps.length) return 0
    return null
  }

  reset(position) {
    this.index = 0
    this.elapsed = 0
    this._remaining = this._delay
    this.splits = []
    this.message = ''
    this._ttl = 0
    this._previous = null
    if (position) this._seed(position)
  }

  _seed(p) {
    // The simulator mutates the same Vector3 on every physics step.
    this._previous = { x: p.x, y: p.y, z: p.z }
    for (const g of this._planes) {
      const d = signed(g, p)
      g.side = Math.abs(d) <= EPS ? 0 : Math.sign(d)
    }
  }

  sample(position, dt) {
    if (this.index === this._planes.length) return
    if (!Number.isFinite(dt) || dt < 0) return
    if (this.counting) {
      // Physics is locked until zero. Reseeding prevents a teleport during
      // the countdown from awarding a gate. Keep any time beyond zero.
      this._seed(position)
      this._remaining -= dt
      if (this._remaining > EPS) return
      this.elapsed = Math.max(0, -this._remaining)
      this._remaining = 0
      this._ttl = 1.5 - this.elapsed
      this.message = this._ttl > 0 ? 'start' : ''
      return
    }
    if (!this._previous) return this._seed(position)
    this._ttl -= dt
    if (this._ttl <= 0) this.message = ''

    const a = this._previous
    const hits = []
    for (let i = this.index; i < this._planes.length; i++) {
      const g = this._planes[i]
      const d1 = signed(g, position)
      if (g.side && g.side * d1 <= EPS) {
        const d0 = signed(g, a)
        if (d0 * g.side > EPS) {
          const hit = crossing(g, a, position, d0, d1, this.radius)
          hits.push({ ...hit, i })
        }
        g.side = 0
      }
      if (Math.abs(d1) >= REARM) g.side = Math.sign(d1)
    }
    a.x = position.x
    a.y = position.y
    a.z = position.z

    // Process a long step in physical order. Coincident gates cannot give two
    // credits at the same instant, including a shared start/finish plane.
    hits.sort((a, b) => a.t - b.t)
    const previousTime = this.elapsed
    let start = 0
    for (let k = 0; k < hits.length;) {
      const first = hits[k]
      let expected, other = false
      do {
        const hit = hits[k++]
        if (hit.i === this.index) expected = hit
        else if (hit.inside) other = true
      } while (k < hits.length && hits[k].t - first.t < EPS)
      if (expected?.inside && expected.forward) {
        if (!this._delay && this.index === 0) start = expected.t
        this.elapsed = previousTime + dt * (expected.t - start)
        this.splits.push(this.elapsed)
        this.index++
        this.message = !this._delay && this.index === 1 ? 'start' : 'passed'
        if (this.index === this._planes.length) {
          this.message = 'finish'
          return
        }
      } else if (expected?.inside) this.message = 'reverse'
      else if (other) this.message = 'order'
      else if (expected) this.message = 'miss'
      else continue
      this._ttl = 1.5
    }
    if (this._delay || this.index > 0) this.elapsed = previousTime + dt * (1 - start)
  }
}
