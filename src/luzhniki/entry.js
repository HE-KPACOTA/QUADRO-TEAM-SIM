// Built-in scenes cannot be selected by a name/field in an imported JSON map.
const token = Symbol('luzhniki');

export const pads = Object.freeze({
  field: Object.freeze({ x:-40, z:0, ground:0, yaw:-90 }),
  corner: Object.freeze({ x:48, z:28, ground:0, yaw:59 }),
  balcony: Object.freeze({ x:0, z:66.5, ground:15.6, yaw:0 }),
  plaza: Object.freeze({ x:0, z:173, ground:0, yaw:0 }),
});

export function getPad(point) {
  if (typeof point !== 'string' || !Object.hasOwn(pads, point)) throw new RangeError('Bad launch site');
  return { ...pads[point] };
}

export function stadiumChoice(point) {
  getPad(point);
  return Object.freeze({ [token]:true, point });
}

export const isStadium = doc => doc?.[token] === true;

export function stadiumPoint(doc,race) {
  if (!isStadium(doc) || race) throw new Error('Free flight only');
  return doc.point;
}
