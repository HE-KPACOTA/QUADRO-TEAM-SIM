import { makeVault } from './vault.js';
import { packFlightBuild, validateFlightBuild } from './contract.js';

export async function savedBuilds() {
  let failed=false;
  const vault=await makeVault(()=>{failed=true});
  vault.close();
  if(failed)throw Error('Не удалось прочитать ангар');
  return vault.entries.map(({id,build,image,revision})=>{
    const row={key:id,build,revision,image:typeof image==='string' && image.startsWith('data:image/jpeg;base64,')?image:''};
    try {
      const workshop=packFlightBuild(build,id);
      const spec=validateFlightBuild(build.id,workshop);
      return {...row,spec:{...spec,workshop}};
    } catch (e) {
      return {...row,invalid:e.message};
    }
  });
}
