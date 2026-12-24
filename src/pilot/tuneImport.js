// Pilot projects carry the legacy model bank, never MSP bytes. Make the
// destination and scope visible, even when both pilots chose the same preset.
import {loadBank, saveBank, normalize} from '../tune/profiles.js';

export function preview(old,source,destination){
  const incoming=normalize(source);
  const next=structuredClone(old);
  const full=destination==='all';
  if(!full && !['0','1','2'].includes(destination))throw Error('Выберите профиль.');
  if(!full)next.profiles[Number(destination)]=incoming.profiles[incoming.active];
  const target=full?incoming:next;
  const rows=[];
  const walk=(path,a,b)=>{
    if(a && typeof a==='object'){
      for(const key of Object.keys(a))walk(path.concat(key),a[key],b[key]);
    }else if(a!==b)rows.push([path.join(' · '),String(a),String(b)]);
  };
  if(old.active!==target.active)rows.push(['Активный профиль',String(old.active+1),String(target.active+1)]);
  old.profiles.forEach((v,i)=>walk(['№ '+(i+1)],v,target.profiles[i]));
  return {target,rows};
}

export function chooseTune(ui,model,bank,check){
  const old=loadBank(model),incoming=normalize(bank),{esc}=ui;
  ui.pop('Игровой банк · '+model.toUpperCase(),
    '<p>Источник — '+esc(incoming.profiles[incoming.active].name)+'. Банк общий для локальных сборок этой модели. Память Betaflight останется без изменений.</p>'+
    '<label>Куда импортировать<select autofocus data-q-bank><option value="">Выберите назначение</option>'+
    old.profiles.map((x,i)=>'<option value="'+i+'">Профиль № '+(i+1)+' · '+esc(x.name)+'</option>').join('')+
    '<option value="all">Весь банк, включая активный профиль</option></select></label>'+
    '<div data-q-diff></div><button type="button" disabled data-q-import>Сохранить с резервной копией</button>');
  const to=ui.root.querySelector('[data-q-bank]'), diff=ui.root.querySelector('[data-q-diff]'),save=ui.root.querySelector('[data-q-import]');
  to.onchange=()=>{
    save.disabled=true;
    diff.replaceChildren();
    if(!to.value)return;
    const {rows}=preview(old,incoming,to.value);
    save.disabled=!rows.length;
    diff.innerHTML=rows.length?'<p>Изменений · '+rows.length+'</p><details><summary>Сравнить значения</summary>'+
      rows.map(([k,a,b])=>'<p><b>'+esc(k)+'</b> '+esc(a)+' → '+esc(b)+'</p>').join('')+'</details>':'<p>Значения совпадают.</p>';
  };
  save.onclick=async()=>{
    try{
      check();
      const dest=to.value;
      const {target,rows}=preview(old,incoming,dest);
      if(!rows.length || !await ui.confirm('Заменить '+(dest==='all'?'весь банк':'профиль № '+(Number(dest)+1))+' для '+model.toUpperCase()+' на этом компьютере?'))return;
      check();
      if(!to.isConnected || dest!==to.value || JSON.stringify(loadBank(model))!==JSON.stringify(old))throw Error('Банк изменился. Откройте импорт заново.');
      localStorage.setItem('quadro.pilot.backup.'+model+'.'+Date.now(),JSON.stringify(old));
      if(!saveBank(model,target)){saveBank(model,old);throw Error('Не удалось записать банк PID.');}
      ui.close();ui.toast('Игровой банк сохранён. Для настройки Betaflight откройте Ангар PRO.');
    }catch(e){ui.toast(e.message);}
  };
}
