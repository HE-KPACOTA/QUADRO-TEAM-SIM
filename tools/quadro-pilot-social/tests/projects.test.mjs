import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { act,view } from '../backend/projects.mjs';
import { courseHash,buildHash } from '../backend/projects-hash.mjs';

const fixture=()=>{
 const one={id:'a'},two={id:'b'};
 const s={users:{a:one,b:two},events:{},projects:{q:{id:'q',owner:'a',visibility:'private',localId:'x',version:1,kind:'drone',history:[{bytes:55}]}},
   projectFiles:{q:[{data:{prices:{private:1}},meta:{kind:'drone'}}]}};
 return [{uid:'a',me:one,s,now:1},{uid:'b',me:two,s,now:1}];
};
test('Private workshop data, visibility and copy provenance',async()=>{
 const [a,b]=fixture();
 assert.equal(view(b).projects.q,undefined);
 await assert.rejects(act(b,'projects.privacy',{id:'q',visibility:'copy'}));
 await act(a,'projects.privacy',{id:'q',visibility:'view'});
 assert(!Object.hasOwn(view(b).projects.q,'localId'));
 assert(!Object.hasOwn(view(b).projects.q,'history'));
 await assert.rejects(act(b,'projects.copy',{id:'q',version:1}));
 await assert.rejects(act(b,'projects.download',{id:'q'}));
 await act(a,'projects.privacy',{id:'q',visibility:'copy'});
 const result=await act(b,'projects.copy',{id:'q',version:1});
 await act(a,'projects.archive',{id:'q'});
 assert(!view(b).projects.q);
 assert.equal(view(b).projects[result.id].origin.owner,'a');
 assert.deepEqual((await act(b,'projects.download',{id:result.id})).data.prices,{});
 await assert.rejects(act(b,'projects.copy',{id:'q',version:1}));
});
test('Active races pin the public copy until the event ends',async()=>{
 const [a]=fixture();
 a.s.events.r={projectId:'q',end:20};
 await assert.rejects(act(a,'projects.archive',{id:'q'}));
 a.now=21;
 await act(a,'projects.archive',{id:'q'});
 assert.equal(view(a).projects.q.archived,true);
});
test('Hash ignores editor id regeneration and launch pad selection, detects gate changes',async()=>{
 const doc=id=>({list:[{id,type:'gate',x:10}],race:{points:[],start:{id},finish:{id}}});
 const current=doc('o11'),next=doc('o22');
 assert.equal(await courseHash(current),await courseHash(next));
 next.list[0].x=0;
 assert.notEqual(await courseHash(current),await courseHash(next));
 assert.equal(await buildHash({id:'moth26',start:3}),await buildHash({start:4,id:'moth26'}));
});
const load=p=>import(pathToFileURL(join(process.cwd(),p)).href);
const installed='tools/quadro-social-01/backend/pilot/projects.mjs';
test('Installed workshop and editor round trip with safe revision fork',{skip:!existsSync(installed)},async()=>{
 const {act}=await load(installed),[ctx]=fixture();
 const {normalized}=await load('src/workshop/exchange.js'),{init}=await load('src/workshop/data.js');
 const data=normalized(init('void'));
 const {id}=await act(ctx,'projects.save',{kind:'drone',data,localId:'my-build'});
 assert.equal(ctx.s.projects[id].buildHash,await buildHash(data));
 assert.equal(ctx.s.projects[id].mm,200);
 await act(ctx,'projects.save',{id,kind:'drone',data,version:1});
 const stale=await act(ctx,'projects.save',{id,kind:'drone',data,version:1});
 assert(stale.conflict && stale.id!==id);
 assert.equal(ctx.s.projects[id].version,2);
 const {sprint,parseMap}=await load('map-editor/src/model.js');
 const doc=sprint(),track=await act(ctx,'projects.save',{kind:'track',data:doc,mm:200});
 const map=await act(ctx,'projects.download',{id:track.id});
 assert.equal(ctx.s.projects[track.id].courseHash,await courseHash(parseMap(JSON.stringify(map.data))));
});
