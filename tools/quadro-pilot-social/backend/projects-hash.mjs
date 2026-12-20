// Content identity for comparisons, not proof of an authentic race.
const stable=(_,v)=>v && typeof v==='object' && !Array.isArray(v)
 ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v;
async function key(input){
 const bin=new TextEncoder().encode(JSON.stringify(input,stable));
 const hash=await crypto.subtle.digest('SHA-256',bin);
 return [...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
export const buildHash=({start,prices,...parts})=>key(parts);
export function courseHash(doc){
 // parseMap reallocates object IDs on every load. Compare their position in list instead.
 const {size,res,heights,list,water,race}=doc;
 const ids=new Map(list.map((v,i)=>[v.id,i]));
 const objects=list.map(({type,x,y,z,yaw,k,hidden})=>[type,x,y,z,yaw,k,hidden]);
 const points=[race.start,...race.points,race.finish].map(v=>[ids.get(v.id),v.slot,!!v.reverse]);
 return key({size,res,heights,water,objects,points});
}
