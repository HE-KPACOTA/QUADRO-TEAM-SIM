// Only the built-in picker can construct this token. Imported maps cannot
// select a script by giving their JSON a particular name or field.
const builtin=Symbol('savok');
export const savokChoice=point=>({[builtin]:true,point});
export const isSavok=doc=>doc?.[builtin]===true;

export function cityPoint(doc,race) {
  if (!isSavok(doc) || race) throw new Error('Free flight only');
  return doc.point;
}
