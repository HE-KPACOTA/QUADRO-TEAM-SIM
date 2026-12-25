import './bench.js';
import './energy/index.js';
// Loaded only as part of the simulator's hangar page.
if(window===window.top){
  import('./host.js').then(m=>m.desktopEntry()).catch(e=>{
    console.error('Hangar PRO',e);
    const a=document.createElement('a');
    a.href='./';
    a.textContent='Не удалось открыть борт. Вернуться к игре';
    a.style.cssText='position:fixed;inset:0 auto auto 0;background:#b20020;padding:14px;color:#fff;z-index:2147483647';
    document.body.prepend(a);
  });
}
