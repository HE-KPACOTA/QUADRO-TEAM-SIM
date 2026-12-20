import { layout } from '../savok/courses.js';
import { courts } from './courts.js';

// Gate coordinates are local to the painted pitch. The stand numbering runs
// clockwise from the western pair. No free-floating gates: even the high
// checkpoints use one of the editor's supported towers or ladders.
const ground = () => 0;
function field(number, mm, name, start, route) {
  const [x,z] = courts[number - 1];
  const zone = Math.abs(x) > Math.abs(z) ? (x<0 ? 'запад' : 'восток') : (z<0 ? 'север' : 'юг');
  const move = ([u,v,...gate]) => [x+u,z+v,...gate];
  const track = layout(mm, 'luz-park-'+number+'-'+mm, name, 'plaza', 'Поле 0'+number+' · '+zone,
    ground, move(start), route.map(move));
  return { ...track, fieldNumber:number };
}

export const parkCourses = [
  // Outbound under the centre ladder, return through its highest opening.
  field(1, 75, 'Шпулька', [-28,0], [
    [-23,0],[-16,0,28],[-9,0,37],[0,0,3,0,.45],[7,0,28],
    [13,-4,4,0,.45],[15,-10],[10,-14],[4,-13,28],[4,-8],
    [11,-7,37],[17,-4],[17,2,28],[11,5,4,0,.45],[6,2,4,0,.45],
    [0,0,3,2,.45],[-7,1,4,0,.45],[-12,4,28],[-17,9],[-22,13,37],
    [-27,13],[-29,7],
  ]),
  // A fast outside lap folds into a climbing chicane along the long axis.
  field(2, 330, 'Вираж', [-30,-12], [
    [-20,-12],[-5,-18,36],[13,-16],[27,-10,9,0,1.72],
    [30,5,11,2,1.72],[20,17,9,0,1.72],[4,19,36],[-11,13],[-24,18,36],
    [-30,9,9,0,1.72],[-20,1],[-8,6,9,0,1.72],[4,-4,11,2,1.72],
    [15,5,10,1,1.72],[22,0],
  ]),
  // A vertical launch through #14, a high turn and a pitched dive through #13.
  field(3, 200, 'Пике', [-30,-12], [
    [-22,-12],[-15,-12],[-9,-12,14],[-5,-12,11,2,1.22],
    [5,-17,9],[17,-15,11,2,1.22],[20,-15,13],[23,-15],
    [30,-8,15],[24,1,9],[29,12],[18,18,10,1],[9,9,15],
    [0,16,9],[-9,10],[-18,18,15],[-29,13,9],[-27,3],[-16,-3,10,1],
    [-6,3],[6,0],
  ]),
  // Three alternating arches feed a slower spiral through the central double.
  field(4, 130, 'Три дуги', [-31,10], [
    [-25,10],[-22,1,32],[-27,-8],[-21,-16,4,0,.75],[-13,-11,32],
    [-12,-2],[-5,3,4,0,.75],[3,-3],[4,-12,32],[12,-17,4,0,.75],
    [20,-10],[19,0,32],[26,8],[21,16,4,0,.75],[11,15],
    [7,7,32],[-2,10,2,0,.75],[-12,14],[-18,10,4,0,.75],
    [-13,5,32],[-2,10,2,1,.75],[6,14],
  ]),
  // Cut across the centre of a figure eight twice, with a six-metre climb.
  field(5, 330, 'Перехлёст', [-31,6], [
    [-23,11],[-12,4,36],[0,0,11,0,1.72],[13,-5,36],
    [25,-15],[31,-4,9,0,1.72],[26,11],[15,17,36],[7,10,9,0,1.72],
    [0,0,11,2,1.72],[-9,-12,9,0,1.72],[-22,-16,36],[-29,-7],
    [-19,0,9,0,1.72],[-10,-4],
  ]),
  // Short-radius pinwheel. Each petal ends in a descending precision gate.
  field(6, 75, 'Лепестки', [-22,7], [
    [-17,7],[-12,2,28],[-15,-4,4,0,.45],[-10,-9,28],[-5,-6,37],
    [-3,0],[3,0,28],[5,-7,4,0,.45],[11,-10],[15,-6,37,0,1.15],
    [12,1,28],[8,4],[12,9,4,0,.45],[10,15],[4,15,37,0,1.12],
    [0,10,28],[-6,8],[-11,12,4,0,.45],[-14,17,28],[-20,15,37],
    [-25,10],
  ]),
  // Parallel hairpins get progressively tighter. Alternate low and high exits.
  field(7, 130, 'Гребёнка', [-29,17], [
    [-23,17],[-14,12,32],[-5,17],[4,12,4,0,.75],[13,17,32],
    [24,14],[29,5,3,2,.75],[22,-3,4,0,.75],[21,-13,32],[13,-17],
    [9,-9,2,1,.75],[11,0],[5,5,32],[-2,0],[-1,-10,4,0,.75],
    [-8,-16,32],[-14,-10],[-12,0,2,1,.75],[-20,5,32],[-27,-2],
    [-25,-12],
  ]),
  // The two crossovers share physical ladders. The first is low on entry,
  // the second high. Both change level in the opposite direction on return.
  field(8, 200, 'Двойной замок', [-30,0], [
    [-22,0],[-12,0,11,0],[-3,-4,9],[5,-7,11,2],[13,-1,9],
    [23,1,11,2],[30,-7,15],[24,-16,9],[14,-14],[5,-7,11,0],
    [-2,-1,15],[-10,9,9],[-19,15],[-29,11,15],[-30,-5,9],
    [-23,-17],[-18,-9,9],[-12,0,11,2],[-3,14,9],[6,17],[18,11,15],
  ]),
];
