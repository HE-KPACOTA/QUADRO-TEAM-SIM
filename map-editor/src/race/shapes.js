// Geometry in the kit's local GLB coordinates, in metres. +Y is up. A normal
// points in the direction of travel. right × normal is the in-plane up axis.
// Width, height, side fabric and lintel height are measured edge to edge.
const OPEN = [1.524, 1.524, .3048, .3048]
const CHAMP = [2.1336, 1.8288, .4572, .6096]
const MEGA = [3.6576, 3.6576, .6096, .6096]
const MICRO = [1.2192, 1.016, .1524, .1524]
const WHOOP = [.635, .635, .0762, .0762]
const UTT19 = [.4826, .4826, .0762, .0762]
const SIDES = [-1, 1]

function geometry(type) {
  const slots = [], solids = []
  function box(x, y, z, width, height, depth) {
    solids.push({ x, y, z, hx: width / 2, hy: height / 2, hz: depth / 2, yaw: 0 })
  }

  // Local panels are axis-aligned even on the two perpendicular faces of #16.
  function upright([w, h, side, cap], {
    count = 1, tower = false, topless = false,
    x = 0, z = 0, normal = [0, 0, -1], right = [1, 0, 0]
  } = {}) {
    const outer = w + 2 * side
    function panel(across, y, width, height) {
      const px = x + right[0] * across + (right[2] ? .01 : 0)
      const pz = z + right[2] * across - (right[0] ? .01 : 0)
      if (right[0]) box(px, y, pz, width, height, .05)
      else box(px, y, pz, .05, height, width)
    }
    if (tower) {
      for (const sign of SIDES) panel(sign * (outer / 2 - .0077), h / 2, .04, h)
      panel(0, h + cap / 2, outer, cap)
    }
    for (let i = 0; i < count; i++) {
      const bottom = (i + Number(tower)) * (h + cap)
      const y = bottom + h / 2
      const slot = { center: [x, y, z], normal: [...normal], right: [...right], w, h }
      for (const sign of SIDES) panel(sign * (w + side) / 2, y, side, h)
      if (topless && i === count - 1) {
        slot.h = Infinity
        slot.bottom = bottom
      } else {
        panel(0, bottom + h + cap / 2, outer, cap)
      }
      slots.push(slot)
    }
  }

  function overhead(dive) {
    // Measured rail heights 3.6576 and 4.572 over 3.048 along the fabric.
    const sin = dive ? .3 : 0
    const cos = Math.sqrt(1 - sin * sin)
    const y = dive ? 4.1148 : 4.572
    const [w, h, side, cap] = CHAMP
    const edge = h / 2 + cap
    slots.push({
      center: [0, y, 0], right: [1, 0, 0], w, h,
      normal: dive ? [0, -cos, sin] : [0, 1, 0]
    })
    // The host collision API supports yaw only. Split sloping panels into
    // 15.24 cm strips, without spanning any part of the central opening.
    function strip(x, t, width, length) {
      const n = dive ? Math.round(length / .1524) : 1
      const step = length / n
      for (let i = 0; i < n; i++) {
        const u = t + (i + .5 - n / 2) * step
        box(x, y + sin * u, cos * u, width, .05 + sin * step, cos * step)
      }
    }
    for (const sign of SIDES) {
      strip(sign * (w + side) / 2, 0, side, h)
      strip(0, sign * (h + cap) / 2, w + 2 * side, cap)
      const railY = y + sign * edge * sin
      const railZ = sign * edge * cos
      const postX = dive && sign > 0 ? 2.1336 : 1.524
      for (const s of SIDES) box(s * postX, railY / 2, railZ, .04, railY, .04)
      if (postX > edge) box(0, railY, railZ, 2 * postX, .04, .04)
    }
  }

  function feather(poleX, z, sign) {
    box(poleX, .3048, z, .036, .6096, .036)
    box(poleX + sign * .374915, 2.5908, z, .74983, 3.9624, .094)
  }
  function flags(x) {
    for (const sign of SIDES) feather(sign * x, -.4572, sign)
  }
  function flag(x, bottom, height = 1.524, poleX = x - .1524) {
    if (bottom && poleX != null) box(poleX, bottom / 2, -.01, .025, bottom, .025)
    box(x, bottom + height / 2, -.01, .3048, height, .05)
  }
  function hurdle(x = 0, scale = 1) {
    box(x, .762 * scale, x ? -.0237 : -.01, 3.048 * scale, 1.524 * scale, .05)
  }

  switch (type) {
    case '01-open-gate':
    case '07-open-timing': upright(OPEN); break
    case '02-open-double': upright(OPEN, { count: 2 }); break
    case '03-open-ladder': upright(OPEN, { count: 3 }); break
    case '04-open-tower': upright(OPEN, { tower: true }); break
    case '05-open-flag-right': upright(OPEN); flag(.9144, 1.8288, 1.524, null); break
    case '06-open-flag-left': upright(OPEN); flag(-.9144, 1.8288, 1.524, null); break
    case '08-champ-gate':
    case '17-champ-timing': upright(CHAMP); break
    case '09-champ-tower': upright(CHAMP, { tower: true }); break
    case '10-champ-double': upright(CHAMP, { count: 2 }); break
    case '11-champ-ladder': upright(CHAMP, { count: 3 }); break
    case '12-champ-topless': upright(CHAMP, { count: 3, topless: true }); break
    case '13-champ-dive': overhead(true); break
    case '14-champ-launch': overhead(false); break
    case '15-champ-split-s': upright(CHAMP); flags(1.9812); break
    case '16-champ-offset90':
      // Enter from +X at the tower, then turn and leave through the low face.
      upright(CHAMP, { tower: true, x: 1.524, normal: [-1, 0, 0], right: [0, 0, -1] })
      upright(CHAMP, { z: 1.524, normal: [0, 0, 1], right: [-1, 0, 0] })
      break
    case '18-hurdle-flags': hurdle(); flags(1.9812); break
    case '19-super-hurdle-flags': hurdle(0, 2); flags(3.5052); break
    case '20-h-hurdle-right': hurdle(); flag(1.3716, 1.524, 1.524, null); break
    case '21-h-hurdle-left': hurdle(); flag(-1.3716, 1.524, 1.524, null); break
    case '22-hurdle': hurdle(); break
    case '23-super-hurdle': hurdle(0, 2); break
    case '24-feather-flag': feather(-.374915, 0, 1); break
    case '25-square-flag': flag(0, .1524, 2.4384); break
    case '26-gq-flag': flag(0, .9144); break
    case '27-flag-extension': flag(0, 0); break
    case '28-whoop-class': upright([.762, .762, .0762, .0762]); break
    case '29-whoop-gate':
    case '30-whoop-timing': upright(WHOOP); break
    case '31-micro-wide':
    case '33-micro-timing': upright(MICRO); break
    case '32-micro-tall': upright([1.016, 1.2192, .1524, .1524]); break
    case '34-mega-gate':
    case '35-mega-timing': upright(MEGA); break
    case '36-mega-utt9':
      for (const sign of SIDES) feather(sign * 1.84364, 0, sign)
      box(0, 3.694176, 0, 3.6576, .073152, .03)
      slots.push({ center: [0, 1.8288, 0], normal: [0, 0, -1], right: [1, 0, 0], w: 3.6576, h: 3.6576 })
      break
    case '37-utt-19':
    case '38-utt-19-timing': upright(UTT19); break
    case '39-gq-flag-right': upright(OPEN); flag(1.8288, .9144); break
    case '40-gq-flag-left': upright(OPEN); flag(-1.8288, .9144, 1.524, -1.6764); break
    case '41-gq-combo-right': upright(OPEN); flag(-1.8288, .9144, 1.524, -1.6764); hurdle(2.5908); break
    case '42-gq-combo-left': upright(OPEN); flag(1.8288, .9144); hurdle(-2.5908); break
  }
  return { slots, solids }
}

// Return fresh mutable objects so callers may transform them to world space.
export function openings(type) { return geometry(type).slots }
export function boxes(type) { return geometry(type).solids }
