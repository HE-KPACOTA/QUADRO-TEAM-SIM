import { millPads } from './millPads.js';
import { driftPads } from './driftPads.js';

const token = Symbol('QUADRO free-flight venue');
const titles = Object.freeze({ zabroshka:'Заброшка', drift:'Дрифт' });
const label = {
  yard:['Двор · Синяя галерея','Двор · Сіняя галерэя','Yard · Blue gallery'],
  hall:['Главный цех','Галоўны цэх','Main workshop'],
  basement:['Подвал · Насосная','Склеп · Помпавая','Basement · Pump room'],
  roof:['Крыша котельной','Дах кацельні','Boiler house roof'],
  tower:['Верхняя площадка башни','Верхняя пляцоўка вежы','Tower top'],
  pit:['Пит-лейн · Боксы','Піт-лэйн · Боксы','Pit lane · Garages'],
  arc:['Внешняя дуга','Вонкавая дуга','Outer bend'],
  esses:['Перекладка · Трибуна','Перакладка · Трыбуна','Transition · Grandstand'],
  tire:['Шпилька · Жёлтая шина','Шпілька · Жоўтая шына','Hairpin · Yellow tyre'],
};
const localize = pads => Object.freeze(pads.map(p => Object.freeze({
  ...p, labels:Object.freeze(label[p.id]),
})));
const pads = { zabroshka:localize(millPads), drift:localize(driftPads) };
export function atlasPads(type) {
  return Object.hasOwn(pads,type) ? pads[type] : [];
}
export function atlasChoice(type,site = atlasPads(type)[0]?.id) {
  if (!atlasPads(type).some(p => p.id === site)) throw new RangeError('Bad atlas launch site');
  return Object.freeze({ [token]:true, type, name:titles[type], point:site });
}
export const isAtlas = doc => doc?.[token] === true;
export function atlasSpawn(doc) {
  if (!isAtlas(doc)) throw new TypeError('Expected a built-in free-flight map');
  const {x,z,ground,yaw} = atlasPads(doc.type).find(p => p.id === doc.point);
  return {x,z,ground,yaw};
}
