// Fixed courses, in the same local metres as plan.js. One physical GLB may
// serve two different checkpoints, e.g. the high return through the ladder.
// Row: x, z, editor part number, zero-based opening, scale, lift (m). First/last rows
// always get the class timing gate. Drafting a turn on the angular bisector
// keeps both the entry and the exit on the correct side of the timing plane.
import { parts } from '../../map-editor/src/race/parts.js';

const kits = { 75:[30,29], 130:[33,31], 200:[17,8], 330:[35,34] };
const types = new Map(parts.map(p => [Number(p.type.slice(0,2)), p.type]));

function direction([a,b], [x,z]) {
  const d = Math.hypot(x-a,z-b);
  return [(x-a)/d,(z-b)/d];
}
const heading = ([x,z]) => Math.atan2(-x,-z)*180/Math.PI;

export function layout(mm, id, name, pad, place, floor, start, rows) {
  const [timing, gate] = kits[mm];
  const list = [];
  const refs = rows.map(([x,z,n=gate,slot=0,k=1,lift=0], i) => {
    const incoming = direction(i ? rows[i-1] : start, rows[i]);
    const outgoing = i+1 < rows.length ? direction(rows[i], rows[i+1]) : incoming;
    const axis = [incoming[0]+outgoing[0], incoming[1]+outgoing[1]];
    const yaw = heading(axis);
    const existing = list.find(o => o.x===x && o.z===z);
    if (existing) {
      return {id:existing.id, slot, reverse:Math.cos((yaw-existing.yaw)*Math.PI/180)<0};
    }
    const type = types.get(i===0 || i===rows.length-1 ? timing : n);
    const obj = {id:id+'-'+i, x, z, y:floor(x,z)+lift, yaw, type, k};
    list.push(obj);
    return {id:obj.id, slot, reverse:false};
  });
  const race = {start:refs[0], points:refs.slice(1,-1), finish:refs.at(-1)};
  const spawn = {x:start[0], z:start[1], yaw:heading(direction(start, rows[0])), ground:floor(...start)};
  return {id,name,mm,pad,place,spawn,stadium:pad==='oval',doc:{name,size:3000,list,race}};
}

const ground = () => 0;
const turf = () => .03;
const oval = ['oval','Стадион · от центра поля на север',turf,[56,-83]];

export const courses = [
  layout(75, 'oval-75', 'Восьмёрка', ...oval, [
    [56,-88],[56,-94,28],[52,-99],[45,-99,28],[42,-94],[46,-88],
    [54,-85,28],[62,-82],[68,-77,28],[67,-71],[61,-67],[54,-71,28],
    [51,-77],[58,-81,28],[65,-87],[68,-94],[65,-100],[59,-103],
  ]),
  layout(130, 'oval-130', 'Косая змейка', ...oval, [
    [56,-89],[56,-99,32],[50,-108],[56,-117,32],[69,-117],[74,-105,32],
    [68,-93],[75,-82,32],[78,-68],[68,-55],[59,-64,32],[47,-56],
    [36,-61,32],[34,-75],[40,-87],[49,-82,32],[52,-73],
  ]),
  // Low outbound through the ladder, ascending west bank, south chicane,
  // then the same ladder from the opposite side, two storeys higher.
  layout(200, 'oval-200', 'Тройная лестница', ...oval, [
    [56,-91],[56,-106,11],[47,-119,15],[40,-136],[28,-135,9],
    [24,-112,11,2],[34,-94],[27,-73,9],[34,-54,15],[45,-31,10,1],
    [66,-29,9],[81,-49],[90,-71,9],[79,-89],[78,-106,11,2],
    [74,-134,10,1],[63,-123,9],[56,-106,11,2],[46,-87,9],[47,-67,15],
    [62,-55],
  ]),
  layout(330, 'oval-330', 'Большой овал', ...oval, [
    [56,-91],[56,-113],[42,-136,36],[26,-118],[29,-89],[23,-61,36],
    [40,-31],[73,-32],[88,-55,36],[82,-87],[90,-116],[73,-137],
    [66,-107,36],[68,-77],[52,-57],
  ]),
  // The return follows the narrow footway between the benches and house 34.
  layout(75, 'yard-9', 'Вдоль качелей', 'court','Двор у дома № 9 · у перехода',ground,[-43,125.4], [
    [-43,129],[-42,135,28],[-44,141],[-42,147],[-43,154,28],
    [-44,159],[-49,160,28],[-53.8,157],[-53.9,150],[-53.8,141,28],
    [-53.8,132],[-53.7,126,28],[-49,125],[-44,122],[-38,123],
  ]),
  // Fly under the timber bridge on the first pass, between the swings on the second.
  layout(75, 'bebel-38', 'Под мостиком', 'bebel','2-я Бебеля · площадка за домом 38к3',turf,[-319,76], [
    [-315,76],[-313,79,28],[-313,85],[-317,89],[-314,93,28],
    [-307,91],[-303,86],[-304,78,28],[-299,75],[-298,78],[-298,83,28],
    [-293,85],[-291,90],[-294,94,28],[-302,94],
  ]),
  // Thread both 2.5 m passages beside the net, then cross back diagonally.
  layout(130, 'pisc-court', 'Двойная подача', 'pisc','Писцовая, 7А · корт к северо-западу',turf,[-134,-28], [
    [-138,-31],[-141.6,-37,32],[-141.6,-46],[-138,-54,32],[-132,-56],
    [-127,-51],[-126.4,-45,32],[-126.4,-38],[-130,-31],[-135,-35,32],
    [-139,-38],
  ]),
  layout(130, 'lane-24', 'За павильонами', 'lane','4-й Вятский переулок · за домом 24к1',
    (x,z) => Math.abs(x+408)<=17 && Math.abs(z+431)<=9.5 ? .027 : 0, [-392,-417], [
      [-399,-417],[-412,-418,32],[-423,-416],[-430,-424,32],[-425,-432],
      [-414,-431],[-412,-439,32],[-419,-445],[-407,-447],[-396,-444,32],
      [-388,-437],[-390,-427,32],[-402,-425],[-410,-428],[-418,-425],
    ]),
  layout(200, 'factory', 'Фактория', 'school','Вятская, 29 · двор к юго-западу',ground,[337,103], [
    [326,103],[309,97,9],[292,105],[275,97,10,1],[256,103],[253,119,15],
    [242,127,9],[225,119],[211,129],[219,144,10,1],[212,160,15],
    [222,171],[239,166,9],[259,168],[278,166,10,1],[299,167],[301,151],
    [300,138,9],[290,121],[309,114,15],[326,115],
  ]),
  // An outbound sprint on the street and a precision return under the arcade.
  layout(200, 'market', 'Колоннада', 'market','Бутырский рынок · под вывеской',
    (x,z) => z<=409.75 && x>=65 && x<=161 ? .052 : 0,[92,418], [
      [102,418],[120,419,10,1],[138,416],[157,419,9],[167,409],
      [158,404.6],[136,404.6],[115,404.6],[94,404.6],[78,404.6],
      [62,405],[55,416],[67,419,15],[83,418],
    ]),
  layout(330, 'bridge', 'Два портала', 'north','Хуторские · мост · под путями',ground,[-79,-1033], [
    [-79,-1045],[-78,-1063],[-79,-1082],[-80,-1100],[-81,-1126,36],
    [-98,-1135],[-112,-1136],[-125,-1124],[-116,-1108],[-102,-1105],
    [-85,-1101],[-86,-1074],[-86,-1055],[-85,-1034],[-84,-1010],
  ]),
  layout(330, 'south', 'Промышленная дуга', 'bash','Башиловская, 7 · на юг к перекрёстку',ground,[0,207], [
    [0,220],[2,242],[10,254],[36,256,36],[69,254],[100,256],[142,254,36],
    [179,256],[206,254],[215,244],[222,221,36],[214,204],[220,181],
    [211,160],[217,133,36],[207,112],[215,90],
  ]),
];
