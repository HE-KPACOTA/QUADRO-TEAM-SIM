// Races use the original game launch sequence. Only telemetry can produce a result.
const cls=[75,130,200,330];
const model={'type-r':'TYPE-R',void:'VOID',moth26:'MOTH26',pyro:'PYRO',vader:'VADER',custom:'Сборка'};
const models={75:['moth26'],130:['pyro'],200:['void','type-r'],330:['vader']};
const maps={savok:'Савок',luzhniki:'Лужники',custom:'Моя трасса'};
const all=o=>Object.values(o||{});
const manage=(t,id)=>['owner','manager'].includes(t?.members[id]?.role);
const now=u=>u.state.serverTime||Date.now();
const toLocal=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16);
const stamp=n=>new Date(n).toLocaleString('ru-RU',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const ms=n=>n?Math.floor(n/60000)+':'+String(Math.floor(n/1000)%60).padStart(2,'0')+'.'+String(n%1000).padStart(3,'0'):'—';
const state=(u,e)=>e.cancelled?'cancel':e.end<=now(u)?'done':e.start<=now(u)?'live':'soon';
const phase={cancel:'Отменена',live:'Идёт гонка',done:'Итоги',soon:'Предстоит'};
const tag=(u,e)=>`<span class="pill ev-${state(u,e)}">${phase[state(u,e)]}</span>`;
const link=(page,id,name,css='soft')=>`<button type="button" class="btn ${css}" data-go="${page}" data-id="${id}">${name}</button>`;
const user=(u,id)=>link('home',id,u.esc(u.state.users[id]?.name||'Пилот'),'ghost');
const option=(u,key,label,sel)=>`<option value="${u.esc(String(key))}" ${key===sel?'selected':''}>${u.esc(label)}</option>`;
const opts=(u,arr,value)=>arr.map(([k,l])=>option(u,k,l,value)).join('');
const sel=(u,key,name,choices,value)=>`<label class="ev-sel">${name}<select data-change="events.${key}">${opts(u,choices,value)}</select></label>`;
const table=(heads,rows,empty='Пока нет финишей')=>`<div class="ev-table"><table><thead><tr>${heads.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows||`<tr><td class="muted" colspan="${heads.length}">${empty}</td></tr>`}</tbody></table></div>`;
const row=(cells,mine=false)=>`<tr class="${mine?'ev-me':''}">${cells.map(c=>'<td>'+c+'</td>').join('')}</tr>`;
const place=n=>n?`<b class="ev-pos ${n<=3?'ev-top':''}">${n}</b>`:'—';
const sizes=cls.map(mm=>[mm,mm+' мм']);
const courseLabel=(u,e)=>u.esc(maps[e.map]+' · '+e.courseName);
const courseOptions=(u,mm)=>all(u.state.courses).filter(c=>c.map==='luzhniki' && c.mm===mm).map(c=>[c.id,maps[c.map]+' · '+c.name]);
let eventFilter='all',size=0,mode='all',rankClass=200,reg='stock',group='all',tab='track',preview=false;
function diagram(c){
 if(!c?.pts)return '';
 const xs=c.pts.map(p=>p[0]),ys=c.pts.map(p=>p[1]),x0=Math.min(...xs),y0=Math.min(...ys);
 const w=Math.max(...xs)-x0,h=Math.max(...ys)-y0,k=Math.min(242/Math.max(1,w),108/Math.max(1,h));
 const pts=c.pts.map(([x,y])=>[130+(x-x0-w/2)*k,64+(y-y0-h/2)*k]);
 return `<svg class="ev-plot" viewBox="0 0 260 128" role="img" aria-label="Схема трассы"><polyline fill="none" stroke="#ffd1da" stroke-width="2.4" points="${pts.join(' ')}"/>${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i&&i<pts.length-1?2.3:5}" fill="${i===0?'#62eabb':i===pts.length-1?'#ff3c56':'#fff'}" />`).join('')}</svg>`;
}
function banner(u,c,title,extra=''){
 const e=u.esc;
 return `<div class="ev-hero ev-${c.map}"><div><div class="ev-kicker">${e(maps[c.map])} · ${c.mm} мм</div><h2>${e(title)}</h2><p>${e(c.place||c.courseName||'')}${c.count?' · '+(c.count-2)+' КП':''}</p>${extra}</div>${diagram(c)}</div>`;
}
function heading(t,actions=''){return `<div class="row ev-between"><h1>${t}</h1><div class="row">${actions}</div></div>`;}
function eventsList(u){
 const {me,events,entries}=u.state;
 const list=all(events).filter(e=>(!size||size===e.mm)&&(mode==='all'||e.team===(mode==='team'))&&
  (eventFilter==='all'||eventFilter===state(u,e)||eventFilter==='private'&&e.hidden||eventFilter==='mine'&&me&&(e.owner===me.id||e.board.some(id=>entries[id].roster.includes(me.id))))).sort((a,b)=>{
    const seq=['live','soon','done','cancel'];
    return seq.indexOf(state(u,a))-seq.indexOf(state(u,b))||(state(u,a)==='done'?b.end-a.end:a.start-b.start);
  });
 return heading('Гонки',link('ranks','','Рейтинги')+link(me?'events':'login',me?'new':'','Создать гонку','primary'))+
 `<div class="ev-tools row">
 ${sel(u,'filter','Показать',[['all','Все гонки'],['mine','Мои'],['private','Закрытые'],['live','Идут сейчас'],['soon','Предстоят'],['done','Завершены']],eventFilter)}
 ${sel(u,'mode','Зачёт',[['all','Любой'],['solo','Личный'],['team','Командный']],mode)}
 ${sel(u,'size','Класс',[[0,'Любой'],...sizes],size)}
 <span class="muted">Время на устройстве · ${u.esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}</span></div>
 <div class="grid2 ev-cards">${list.map(e=>`<section class="pane ev-card">${banner(u,u.state.courses[e.courseId]||e,e.title,tag(u,e))}
 <div class="row ev-between"><b>${courseLabel(u,e)}</b><span>${e.hidden?'По приглашению':'Открытая'}</span></div>
 <span>${e.team?'Команды по 3 пилота':'Личный зачёт'} · ${model[e.model]||'Весь класс'} · Заявки ${e.board.length}</span>
 <div class="muted">${stamp(e.start)} — ${stamp(e.end)}</div>
 ${link('events',e.id,state(u,e)==='done'?'Протокол':'Открыть гонку')}</section>`).join('')||'<section class="pane"><h2>Гонок пока нет</h2><p>Создайте заезд для друзей или выберите другой фильтр.</p></section>'}</div>
 <h2 class="ev-heading">Штатные трассы</h2><div class="grid3">${all(u.state.courses).filter(c=>c.map==='luzhniki' && (!size||c.mm===size)).map(c=>`<button class="ev-tile" data-go="ranks" data-id="${c.id}"><span><small>${maps[c.map]} · ${c.mm} мм</small><b>${u.esc(c.name)}</b></span>${diagram(c)}</button>`).join('')}</div>`;
}
const ownCourses=(u,mm)=>all(u.state.projects).filter(p=>p.kind==='track'&&p.visibility==='copy'&&!p.archived&&p.mm===mm&&p.owner===u.state.me?.id);
function formRace(u,id){
 const {users,me}=u.state;
 if(!me)return link('login','','Войти','primary');
 const duel=id.startsWith('duel:')?users[id.slice(5)]:null;
 const date=now(u);
 return heading(duel?'Вызов пилоту':'Новая гонка',link('events','','К гонкам'))+
 `<form class="pane ev-form" data-form="events.create">
 <label>Название гонки<input required name="title" minlength="2" maxlength="72" value="${duel?u.esc('Дуэль · '+duel.name):''}" placeholder="Кубок Лужников"></label>
 <div class="grid2">
 <label>Зачёт<select name="kind" data-change="events.inviteOptions"><option value="solo">Личный</option><option value="team" ${id==='new-team'?'selected':''}>Командный · 3 пилота</option></select></label>
 <label>Доступ<select name="visibility" data-change="events.inviteOptions"><option value="public">Открытая гонка</option><option value="private" ${duel?'selected':''}>По приглашению</option></select></label>
 </div>
 <div data-ev-invite>${duel?inviteOptions(u,false,[duel.id,me.id]):''}</div>
 <div class="grid2">
 <label>Класс<select name="mm" data-change="events.classOptions">${opts(u,sizes,size||200)}</select></label>
 <label>Модель<select name="model">${modelOptions(u,size||200)}</select></label>
 </div>
 <label>Карта и трасса<select name="courseId" data-change="events.courseOptions">${tracks(u,size||200)}</select></label>
 <div data-ev-preview>${previewRoute(u,courseOptions(u,size||200)[0][0])}</div>
 <div class="grid2">
 <label>Начало<input type="datetime-local" name="start" value="${toLocal(date+3600000)}" required></label>
 <label>Окончание<input type="datetime-local" name="end" value="${toLocal(date+86400000)}" required></label>
 </div>
 <div class="row">${u.btn('events.now','Начать сразу')}<span class="muted">Время на устройстве · ${u.esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}</span></div>
 <p class="muted">После публикации правила и версия трассы фиксируются. Организатор подаёт заявку отдельно. Для своей трассы выберите доступ «Можно копировать» в проектах. До окончания гонки её нельзя заменить или скрыть.</p>
 <div class="row"><button class="btn primary" type="submit">Опубликовать гонку</button>${link('projects','','Мои проекты')}</div></form>`;
}
function tracks(u,mm){return opts(u,[...courseOptions(u,mm),...ownCourses(u,mm).map(c=>[c.id,'Моя трасса · '+c.name])]);}
function modelOptions(u,mm){return opts(u,[['','Любая сборка класса'],...models[mm].map(k=>[k,model[k]+' и её модификации'])]);}
function previewRoute(u,id){
 const c=u.state.courses[id]||u.state.projects[id];
 if(!c)return '';
 return banner(u,c.map?c:{...c,map:'custom',place:'Версия '+c.version,count:c.gates},c.name);
}
function inviteOptions(u,team,selected=[]){
 const options=team?all(u.state.teams):all(u.state.users).filter(x=>x.id===u.state.me.id||x.privacy?.discover!==false&&!u.state.blocked?.includes(x.id));
 return `<p>${team?'Пригласите команды. Уведомление получат менеджеры.':'Выберите пилотов. Отметьте и себя, если хотите участвовать.'}</p><div class="ev-choices">${options.map(x=>`<label><input type="checkbox" name="invited" value="${x.id}" ${selected.includes(x.id)?'checked':''}>${u.esc(x.name+' · '+(team?x.tag:'@'+x.handle))}</label>`).join('')||'Пока нет подходящих участников.'}</div>`;
}
function roster(u,team){
 return `<div class="ev-choices">${Object.keys(team.members).map(id=>`<label><input name="roster" type="checkbox" value="${id}">${u.esc(u.state.users[id]?.name||'Пилот')}</label>`).join('')}</div>`;
}

function detail(u,e){
 const {entries,teams,me,courses}=u.state;
 const list=e.board.map(id=>entries[id]),alive=['soon','live'].includes(state(u,e)),uid=me?.id;
 const current=list.find(r=>r.roster.includes(uid));
 const admins=all(teams).filter(t=>manage(t,uid)&&(!e.hidden||e.invited.includes(t.id)));
 const available=admins.filter(t=>!list.some(r=>r.teamId===t.id));
 const accepted=e.team?!!available.length:!e.hidden||e.invited.includes(uid);
 const canEnter=alive&&me&&accepted&&(e.team||!current);
 const manual=`<div class="ev-instr"><h3>Как попасть на старт</h3>
 <p>${e.team?'Все трое подтверждают состав. ':''}Закройте профиль через Esc и выберите ${e.mm} мм${e.model?' · '+model[e.model]:''} в меню полёта. ${e.projectId?'Скачайте трассу в проектах и загрузите файл карты для гонки.':'На карте «'+u.esc(maps[e.map])+'» выберите точку гонки «'+u.esc(e.courseName)+'» и примите приглашение пробелом.'}</p>
 <p>Попытки засчитываются автоматически в указанный промежуток. Используйте штатный дрон или синхронизированную сборку. Вылеты без связи с сервером остаются тренировочными.</p>
 ${e.projectId?link('projects',e.projectId,'Открыть трассу'):''} ${u.btn('shell.exit','Вернуться к игре','','soft')}</div>`;
 return heading('Гонка',link('events','','Все гонки')+u.btn('events.refresh','Обновить'))+
 `<div class="ev-stack">${banner(u,courses[e.courseId]||e,e.title,tag(u,e))}
 <section class="pane ev-stack"><div class="row ev-between"><b>${courseLabel(u,e)}</b>
 <span>${e.team?'Команды по 3 пилота':'Личный зачёт'} · ${model[e.model]||'Весь класс'} · ${e.hidden?'По приглашению':'Открытая'}</span></div>
 <div class="row ev-between"><span>${stamp(e.start)} — ${stamp(e.end)}</span><span class="muted">Ваше местное время · ${u.esc(e.version)} · ${u.esc(e.courseHash.slice(0,8))}</span></div>
 <div class="row">Организатор ${user(u,e.owner)}
 ${uid&&e.owner===uid&&state(u,e)==='soon'?u.btn('events.cancel','Отменить гонку',e.id,'danger'):''}
 ${uid&&!e.hidden?link('chat','event:'+e.id,'Отправить'):''}
 ${!e.projectId?link('ranks',e.courseId,'Рейтинг трассы'):''}</div>
 ${!me&&alive?link('login','','Войти для участия','primary'):''}
 ${canEnter?(e.team?u.btn('events.roster','Заявить команду',e.id,'primary'):u.btn('events.join','Подать заявку',e.id,'primary')):''}
 ${alive&&me&&!current&&!accepted?'<p class="muted">'+(e.team?'Команду заявляет владелец или менеджер.':'Нужно приглашение организатора.')+'</p>':''}
 ${current&&alive?`<div class="row"><b>${current.readyAt?'Вы в заявке':'Ожидаем подтверждения пилотов'}</b>
 ${!current.confirmed.includes(uid)?u.btn('events.confirm','Подтвердить участие',e.id,'primary'):''}
 ${!current.locked?u.btn('events.leave','Снять заявку',current.id):'<span class="pill">Заявка зафиксирована</span>'}</div>`:''}
 ${alive?manual:''}</section>
 <section class="pane"><h2>${state(u,e)==='done'?'Итоговый протокол':'Протокол'} · ${list.length}</h2>
 ${table(['Место',e.team?'Команда':'Пилот','Попытки',e.team?'Сумма':'Время','Отставание'],list.map(r=>row([
  place(r.place),e.team?link('teams',r.teamId,u.esc(r.teamName),'ghost'):user(u,r.roster[0]),r.tries,ms(r.ms),
  r.ms&&r.place>1?'+'+ms(r.ms-list[0].ms):'—'
 ],current===r)).join(''),'Заявок пока нет')}
 ${e.team?list.map(r=>`<details class="ev-squad"><summary>${u.esc(r.teamName)} · ${r.confirmed.length}/3 · Форма v${r.kitVersion}</summary>
 ${r.roster.map((p,i)=>`<div class="row ev-between">${user(u,p)}<span>${r.times[i]?ms(r.times[i]):r.confirmed.includes(p)?'Готов':'Ожидаем'}</span></div>`).join('')}
 ${alive&&!r.locked&&manage(teams[r.teamId],uid)?u.btn('events.leave','Снять состав',r.id):''}</details>`).join(''):''}
 <p class="muted">${e.team?'Сумма лучших финишей всех троих. До первой попытки можно снять состав.':'Учитывается лучшее время каждого пилота.'} При совпадении времени до миллисекунды место общее. Результаты поступают из игры на устройстве пилота.</p></section></div>`;
}
function ordered(data,key,ascending=false){
 const sorted=[...data].sort((a,b)=>(a[key]-b[key])*(ascending?1:-1));
 let place;
 return sorted.map((r,i)=>{
   if(!i||r[key]!==sorted[i-1][key])place=i+1;
   return {...r,place};
 });
}
const round=(p,id)=>p?.results.find(x=>x.courseId===id);
const bodyCalc=(u,p)=>`<p>${p.mm} мм · ${p.reg==='stock'?'Стандарт':'Свои сборки'} · ${u.esc(u.state.raceRatings.period)} UTC</p>
 ${table(['Трасса','Эталон','Время','Баллы'],p.results.map((r,i)=>{
  const c=u.state.courses[r.courseId];
  return row([link('ranks',c.id,u.esc(c.name),'ghost'),ms(c.ref),ms(r.ms),r.points.toFixed(2)],i<4);
 }).join(''))}
 <p>${p.base.toFixed(2)} × ${p.k.toFixed(4)} = <b>${p.score}</b>. В зачёте ${p.n} финишей для бонуса.</p>`;
function rules(u){
 u.pop('Правила сезона',`<div class="ev-stack"><b>Время и очки</b>
 <p>Сезон длится календарный месяц по UTC. Сравниваем штатные трассы одной версии. «Стандарт» учитывает штатные модели, «Свои сборки» — сохранённые в профиле модификации. Авторские трассы и закрытые гонки имеют отдельные протоколы.</p>
 <p>За трассу начисляется 1 000 × эталон / лучшее время. Суммируем четыре лучших результата на разных трассах в классе из шести. За каждый зачётный финиш добавляется 0,25%, максимум 5%. Одна трасса даёт бонус раз в сутки UTC. Повторный заезд улучшает время. Итог округляется один раз.</p>
 <p>В «Все пилоты» отображается лучший класс каждого пилота для выбранного типа сборки. Пилоты, скрывшие статистику, не участвуют в общей таблице. Заявка на гонку означает публикацию результата среди её участников и зрителей, даже если личная статистика закрыта.</p>
 <p>Кубок сообщества учитывает открытые командные гонки на штатных трассах с двумя или более финишировавшими командами. Баллы за места с первого по десятое — 25, 18, 15, 12, 10, 8, 6, 4, 2 и 1. На каждой трассе учитывается только лучший этап команды за месяц окончания гонки.</p>
 <p class="muted">Локальная таблица основана на данных клиентов. Проверяются версия, класс и последовательность ворот. Независимая серверная симуляция заезда не выполняется.</p></div>`,true);
}
function cup(u){
 const {events,league,entries,teams,me}=u.state,key=preview?'forecast':'score';
 return `<section class="pane ev-stack"><div class="row ev-between"><h2>Кубок сообщества</h2>${u.btn('events.forecast',preview?'Показать итоги':'Добавить текущие гонки')}</div>
 <p class="muted">${preview?'С учётом текущих гонок':'Только очки завершённых этапов'}. В зачёт идут лучшие результаты с каждой штатной трассы, если финишировали хотя бы две команды. Стартов и финишей показано с учётом идущих гонок.</p>
 ${table(['Место','Команда','Старты','Финиши','Победы','Очки'],ordered(league,key).map(t=>row([place(t[key]?t.place:0),link('teams',t.teamId,u.esc(t.name),'ghost'),t.starts,t.finishes,t.wins,t[key]],teams[t.teamId]?.members[me?.id])).join(''),'Здесь появятся команды, подавшие заявку на открытый этап.')}
 ${league.map(t=>`<details class="ev-squad"><summary>${u.esc(t.name)} · вклад пилотов</summary>${t.stages.map(st=>{
 const e=events[st.eventId],r=entries[st.entryId];
 return `<div class="row">${link('events',e.id,u.esc(e.title))}${tag(u,e)} · ${st.points} очк.</div>${r.roster.map((id,i)=>`<div class="row ev-between">${user(u,id)}${ms(r.times[i])}</div>`).join('')}`;
 }).join('')}</details>`).join('')}</section>`;
}
function rankings(u,id,personal){
 const {courses,me,raceRatings:{pilots,period}}=u.state,uid=me?.id;
 if(personal&&!me)return link('login','','Войти','primary');
 const c=courses[id]||all(courses).find(c=>c.map==='luzhniki' && c.mm===rankClass);
 const currentTab=personal?'mine':courses[id]?'track':id==='teams'?'teams':tab;
 const track=currentTab==='track',total=currentTab==='total',teams=currentTab==='teams';
 const mm=track?c.mm:rankClass;
 const list=pilots.filter(p=>p.reg===reg&&(total||p.mm===mm));
 const show=p=>group==='all'||p.user===uid||u.state.friends[p.user]==='friend';
 const head=heading(personal?'Мой сезон':'Рейтинги',u.btn('events.rules','Расчёт очков')+link('events','','Гонки'))+
 `<div class="ev-stack"><div class="row ev-tools"><span class="pill">${period} UTC</span>
 ${personal?'':sel(u,'tab','Таблица',[['track','Трасса'],['season','Сезон'],['total','Все пилоты'],['teams','Команды']],currentTab)}
 ${teams?'':sel(u,'reg','Сборка',[['stock','Стандарт'],['custom','Свои сборки']],reg)}
 ${teams||total?'':sel(u,'rclass','Класс',sizes,mm)}
 ${track?sel(u,'route','Трасса',courseOptions(u,mm),c.id):''}
 ${personal||teams||!uid?'':sel(u,'group','Круг',[['all','Все'],['friends','Я и друзья']],group)}
 </div>`;
 if(teams)return head+cup(u)+'</div>';
 if(personal){
   const p=ordered(list,'score').find(a=>a.user===uid);
   return head+`<div class="grid3">${[['Место',p?.place?'#'+p.place:'—'],['Баллы',p?.score||0],['Трассы',(p?.results.length||0)+' / 6']].map(([l,v])=>`<section class="pane"><span class="muted">${l}</span><h2>${v}</h2></section>`).join('')}</div>
    <section class="pane">${p?bodyCalc(u,p):`<p>${me.privacy?.stats===false?'Для участия в рейтинге откройте статистику в настройках приватности.':'Завершите штатную трассу в этом классе. Здесь появятся баллы и коэффициент участия.'}</p>`}
    <div class="row">${link('log','','Журнал полётов')}${link('ranks','','Рейтинги')}</div></section>
    <div class="grid2">${all(courses).filter(a=>a.mm===mm).map(a=>`<button class="ev-tile" data-go="ranks" data-id="${a.id}"><span><small>${maps[a.map]}</small><b>${u.esc(a.name)}</b>${ms(round(p,a.id)?.ms)}</span>${diagram(a)}</button>`).join('')}</div></div>`;
 }
 const ranked=track?ordered(list.flatMap(p=>round(p,c.id)?[{...round(p,c.id),user:p.user}]:[]),'ms',true):
  total?ordered(ordered(list,'score').filter((p,i,a)=>a.findIndex(x=>x.user===p.user)===i),'score'):ordered(list,'score');
 return head+(track?banner(u,c,c.name,`<b>Эталон ${ms(c.ref)} · Лидер ${ms(ranked[0]?.ms)}</b>`):'')+
 `<section class="pane">${table(['Место','Пилот',...(track?['Дрон','Время','От лидера']:total?['Класс','Финиши','Чистые','Очки']:['База','Зачтено','Коэфф.','Очки'])],
 ranked.filter(show).map(r=>row([place(r.place),user(u,r.user),...(track?[model[r.model]||'Сборка',ms(r.ms),r.place===1?'—':'+'+ms(r.ms-ranked[0].ms)]:
 [...(total?[r.mm+' мм',r.tries,r.clean]:[r.base.toFixed(1),r.n,'×'+r.k.toFixed(4)]),u.btn('events.calc',String(r.score),r.user+'|'+r.mm)])],r.user===uid)).join(''))}
 <p class="muted">${track?'Одна строка на пилота · точность 0,001 с':total?'Лучший класс пилота в выбранном зачёте':'Лучшие 4 из 6 трасс в классе · бонус до 5%'} · ${group==='friends'?'сохранены исходные места':'при равенстве место общее'}</p></section></div>`;
}

export function reset(){
 eventFilter='all';size=0;mode='all';rankClass=200;reg='stock';group='all';tab='track';preview=false;
}
export function render(u,page,id=''){
 if(page==='ranks'||page==='season'){
   if(page==='ranks'&&u.state.courses[id]){rankClass=u.state.courses[id].mm;tab='track';}
   return rankings(u,id,page==='season');
 }
 if(!id)return eventsList(u);
 if(id==='new'||id==='new-team'||id.startsWith('duel:'))return formRace(u,id);
 const e=u.state.events[id];
 return e?detail(u,e):'<section class="pane">Гонка недоступна. '+link('events','','К списку')+'</section>';
}
export async function handle(u,a,id,el){
 const {me,events,teams,entries}=u.state;
 const value=el.value, f=el.form?.elements;
 if(a==='events.rules')return rules(u);
 if(a==='events.calc'){
   const [userId,mm]=id.split('|');
   const p=u.state.raceRatings.pilots.find(r=>r.user===userId&&r.mm===Number(mm)&&r.reg===reg);
   if(p)u.pop('Очки пилота · '+u.state.users[userId].name,bodyCalc(u,p),true);
   return;
 }
 if(a==='events.route')return u.go('ranks',value);
 if(a==='events.tab'){tab=value;return u.go('ranks');}
 if(a==='events.rclass'){
   rankClass=Number(value);
   return el.closest('.ev-tools')?.querySelector('[data-change="events.tab"]')?u.go('ranks'):u.redraw();
 }
 if(a==='events.now'){f.start.value=toLocal(Date.now());return;}
 if(a==='events.inviteOptions'){
   u.root.querySelector('[data-ev-invite]').innerHTML=f.visibility.value==='private'?inviteOptions(u,f.kind.value==='team'):'';
   return;
 }
 if(a==='events.classOptions'||a==='events.courseOptions'){
   if(a==='events.classOptions'){
    f.model.innerHTML=modelOptions(u,Number(value));
    f.courseId.innerHTML=tracks(u,Number(value));
   }
   u.root.querySelector('[data-ev-preview]').innerHTML=previewRoute(u,f.courseId.value);
   return;
 }
 if(a==='events.create'){
   const d=new FormData(el);
   const payload={title:d.get('title'),courseId:d.get('courseId'),model:d.get('model'),team:d.get('kind')==='team',
    hidden:d.get('visibility')==='private',invited:d.getAll('invited'),start:new Date(d.get('start')).getTime(),end:new Date(d.get('end')).getTime()};
   const result=await u.call(a,payload);
   u.go('events',result.id);
   u.toast('Гонка опубликована. Для участия подайте заявку.');
   return;
 }
 if(a==='events.roster'){
   const e=events[id];
   const options=all(teams).filter(t=>manage(t,me.id)&&(!e.hidden||e.invited.includes(t.id))&&!e.board.some(r=>entries[r].teamId===t.id));
   if(!options.length)throw Error('Нет доступной команды.');
   u.pop('Командная заявка',`<form class="ev-stack" data-form="events.submitTeam" data-id="${e.id}">
    <label>Команда<select name="teamId" data-change="events.chooseTeam">${opts(u,options.map(t=>[t.id,t.name]))}</select></label>
    <p>Выберите ровно три пилота. До старта попыток каждому нужно подтвердить участие. Ваша отметка за себя подтверждается сразу.</p>
    <div data-ev-roster>${roster(u,options[0])}</div><button class="btn primary" type="submit">Подать заявку</button></form>`);
   return;
 }
 if(a==='events.chooseTeam'){
   u.root.querySelector('[data-ev-roster]').innerHTML=roster(u,teams[value]);
   return;
 }
 if(a==='events.submitTeam'){
   const d=new FormData(el);
   await u.call('events.join',{id,teamId:d.get('teamId'),roster:d.getAll('roster')});
   u.close();
   u.toast('Заявка отправлена. Ожидаем подтверждения пилотов.');
 }else if(a==='events.leave'){
   if(!await u.confirm('Снять заявку? Для команды будет снят весь состав.'))return;
   await u.call(a,{id:entries[id]?.eventId,entryId:id});
 }else if(a==='events.cancel'){
   if(!await u.confirm('Отменить соревнование для всех участников?'))return;
   await u.call(a,{id});
 }else if(a==='events.join'||a==='events.confirm'){
   if(!await u.confirm('Стартовать в этой гонке? Результаты будут видны зрителям гонки. Другой заезд на этой трассе в то же время будет недоступен.'))return;
   await u.call(a,{id});
   u.toast('Участие подтверждено');
 }else if(a==='events.refresh')await u.call('state');
 else if(a==='events.filter')eventFilter=value;
 else if(a==='events.mode')mode=value;
 else if(a==='events.size')size=Number(value);
 else if(a==='events.reg')reg=value;
 else if(a==='events.group')group=value;
 else if(a==='events.forecast')preview=!preview;
 u.redraw();
}
