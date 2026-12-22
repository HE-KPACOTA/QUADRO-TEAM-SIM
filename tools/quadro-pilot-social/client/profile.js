import {faces} from './icons.js';
import {shirtPreview} from './teams.js';
import {fleet} from '../fleet/catalog.js';
const media=import.meta.glob('./media/*',{eager:true,query:'?url',import:'default'});
const covers=['dusk.jpg','action.jpg','auxiliary.jpg','bird.jpg','day2.jpg','gate.jpg','scene-north.webp','track.jpg'].map(n=>media['./media/'+n]);
const photo=model=>media['./media/'+model+'.webp']||new URL('../fleet/images/solovey.png',import.meta.url).href;
const duration=n=>n>=3600?Math.floor(n/3600)+' ч '+Math.floor(n%3600/60)+' мин':n>=60?Math.floor(n/60)+' мин '+Math.floor(n%60)+' с':Math.floor(n||0)+' с';
const vals=o=>Object.values(o||{});
const stock=fleet.map(d=>({...d,model:d.id,id:'stock-'+d.id}));
const langs=k=>['ru','be','en'].map((l,i)=>`<option value="${l}" ${k===l?'selected':''}>${['Русский','Беларуская','English'][i]}</option>`).join('');
const go=(p,t,id='',cls='soft')=>`<button type="button" class="btn ${cls}" data-go="${p}" data-id="${id}">${t}</button>`;
let draft;
export function reset(){draft=null}
function statBox(ui,s,mine){
  const {ic}=ui;
  if(!s)return '<div class="pane muted">Пилот скрыл статистику.</div>';
  return `<section class="pane qStats">${[
    ['time','Общий налёт',duration(s.seconds),s.flights+' вылетов'],
    ['route','Дистанция',(s.meters/1000).toLocaleString('ru-RU',{maximumFractionDigits:1})+' км','Пик '+Math.round(s.maxKmh)+' км/ч'],
    ['trophy','Победы',s.wins,s.soloWins+' лично · '+s.teamWins+' в команде'],
    ['flag','Финиши',s.finishes+' <small>/ '+s.races+'</small>',s.clean+' без касаний'],
    ['warning','Краши',s.crashes,(s.crashes*100/Math.max(1,s.flights)).toLocaleString('ru-RU',{maximumFractionDigits:1})+' на 100 вылетов']
  ].map(([icon,t,n,f])=>`<button ${mine?'data-go="log"':'disabled'}>${ic(icon)}<div><span>${t}</span><b>${n}</b><small>${f}</small></div></button>`).join('')}</section>`;
}
function home(ui,id){
  const {esc,ic,avatar,btn,state:s}=ui;
  const u=id?s.users[id]:s.me;
  if(!u) return auth(ui,'welcome');
  const self=s.me?.id===u.id,mine=self&&!id;
  const team=s.teams?.[u.activeTeam];
  const drones=vals(s.projects).filter(p=>p.owner===u.id&&p.kind==='drone'&&!p.archived&&(mine||p.visibility!=='private'));
  const d=[...drones,...stock].find(p=>p.id===u.favorite)||drones[0]||stock.find(p=>p.model==='vader');
  const e=vals(s.events).filter(e=>!e.cancelled&&e.end>s.serverTime&&(mine||!e.hidden)).sort((a,b)=>a.start-b.start)[0];
  const stats=(mine?s.totals:s.publicTotals)?.[u.id];
  const first=s.flights?.[0], news=s.teamNews?.find(n=>n.team===team?.id);
  const related=vals(s.projects).filter(p=>p.owner===u.id&&p.kind!=='drone'&&p.visibility!=='private'&&!p.archived);
  return `${id?`<div class="row between"><small>${self?'Так видят твой профиль другие пилоты':'Профиль пилота'}</small>${go(self?'home':'people',self?'Закрыть предпросмотр':'К пилотам')}</div>`:''}
  <section class="qHero" style="--art:url('${esc(u.cover||covers[u.banner||0])}');--y:${u.fy??50}%">
    <div class="qFlash"></div><div class="qNum">${esc(u.number)}</div>
    <div class="qID"><div class="row"><button ${mine?'data-act="profile.edit" aria-label="Выбрать аватар"':'disabled'} class="qFace">${avatar(u)}${mine?ic('photo'):''}</button>
    <div><div class="qOver"><em>FPV</em> Профиль пилота　/　№ ${esc(u.number)}</div><h1>${esc(u.name)}</h1>
    <div class="row">${team?`<button class="row" data-go="teams" data-id="${team.id}">${ic('shield')} <b>${esc(team.name)}</b></button> · `:''}<span class="muted">@${esc(u.handle)}</span></div></div></div>
    <p>${esc(u.bio|| (mine?'Добавь пару слов о себе и выбери любимый дрон.':''))}</p>
    <div class="row">${mine?btn('profile.edit','Оформить профиль','','paper')+go('home','Как видят другие',u.id):self?'':s.me?
      go('chat','Написать',u.id,'primary')+(s.friends?.[u.id]==='friend'?'<span class="pill">Вы друзья</span>':s.friends?.[u.id]==='out'?'<span class="pill">Заявка отправлена</span>':btn('chat.friend',s.friends?.[u.id]==='in'?'Принять заявку':'В друзья',u.id)):go('login','Войти')}</div></div>
    <button class="qModel" ${mine?'data-go="garage"':d.owner?'data-go="projects" data-id="'+d.id+'"':'disabled'}><img alt="" src="${photo(d.model)}"><b>${esc(d.name)} ${ic('right')}</b></button>
  </section>
  ${statBox(ui,stats,mine)}
  <div class="grid2">
    <article class="pane qClub">
      ${team?`<div class="qShirt">${shirtPreview(team,u)}</div>`:''}
      <div class="qOver">${ic('shield')} ${mine?'Моя команда':'Команда'}</div>
      <h2>${team?.logo?`<img src="${esc(team.logo)}" alt="">`:''}${esc(team?.name||'Свободный пилот')}</h2>
      <p>${esc(team?.slogan||(mine?'Собери состав, оформи форму и заяви команду на старт.':'Пилот пока без команды.'))}</p>
      ${team?`<div class="row qRoster">${Object.keys(team.members||{}).slice(0,5).map(k=>avatar(s.users[k])).join('')} <small>${Object.keys(team.members||{}).length} в составе</small></div>`:''}
      <div class="row">${team&&mine?go('kit','Конструктор формы',team.id,'paper'):''}${go('teams',team?'К команде':'Все команды',team?.id||'')}${mine&&!team?go('people','Найти пилотов'):''}</div>
    </article>
    <article class="pane qRace" style="--art:url('${media['./media/gate.jpg']}')">
      <div class="qOver">${ic('flag')} ${e?(e.team?'Командная':'Личная')+' гонка':'Соревнования'}</div>
      <h1>${esc(e?.title||'Новая гонка')}</h1>
      <p>${e?esc(e.mm+' мм　/　'+(e.hidden?'По приглашениям':'Открытая гонка')):'Выбери класс, трассу и время старта.'}</p>
      <div class="row">${go('events',e?'К соревнованию':'Все гонки',e?.id||'','primary')}${mine?go('events','＋ Создать гонку','new'):''}</div>
    </article>
  </div>
  ${mine?`<section class="pane qStrip"><button data-go="season">${ic('trophy')} Мой сезон</button><button ${first?'data-act="logs.detail" data-id="'+first.id+'"':'data-go="log"'}>${ic('time')} ${esc(first?'Последний вылет · '+duration(first.seconds):'Журнал полётов')}</button><button data-go="${news?'teams':'notices'}">${ic('bell')} ${esc(news?.title||'Уведомления')}</button></section>`:''}
  <div class="row between"><h2>${mine?'Мои дроны':'Дроны пилота'}</h2>${mine?go('garage','Все сборки'):!self?go('garage','Витрина',u.id):''}</div>
  <div class="grid3">${drones.slice(0,3).map(p=>`<button class="pane qMiniDrone" data-go="projects" data-id="${p.id}"><img src="${photo(p.model)}" alt=""><b>${esc(p.name)}</b><small>${p.mm} мм · v${p.version}</small></button>`).join('')||`<div class="pane qBlank">${mine?'Для переноса сборок открой «Мои проекты» и выбери, что сохранить в профиле.':'Нет открытых сборок.'} ${mine?go('projects','Мои проекты'):''}</div>`}</div>
  ${!mine&&related.length?`<h2>Карты и трассы</h2><div class="row">${related.map(p=>go('projects',esc(p.name),p.id)).join('')}</div>`:''}`;
}
function auth(ui,mode='login'){
  const {btn,ic,state}=ui;
  const register=mode==='register', recovery=mode==='recover', code=register||recovery;
  return `<div class="qGate"><section class="qSplash" style="--art:url('${covers[0]}')"><div class="qFlash"></div><img class="qFly" src="${photo('vader')}" alt="">
    <div><div class="qOver"><em>FPV</em> QUADRO.TEAM SIM</div><h1>Профиль пилота</h1><p>Сохраняй сборки, разбирай полёты, собирай команду и соревнуйся на любимых трассах.</p></div></section>
    <section class="pane qAuth">
    <div class="qOver">${ic('shield')} ${state.hosted?'QUADRO.TEAM онлайн':'Локальный сервер'}</div>
    <h2>${register?'Регистрация':recovery?'Восстановление пароля':'Вход в профиль'}</h2>
    <form data-form="profile.auth" data-id="${code?mode:'login'}">
      <label>Электронная почта<input type="email" name="email" autocomplete="email" placeholder="pilot@example.test" required maxlength="254"></label>
      ${code?`<div class="qCode">${btn('profile.code','Получить код',mode)}<input name="code" aria-label="Код из письма" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 цифр" autocomplete="one-time-code" required></div>
        ${state.hosted?'<small>Код придёт на указанную почту. Он действует 10 минут.</small>':`<small>Код появится в локальном Mailpit на 10 минут. Открой в браузере адрес <b>http://127.0.0.1:${state.mailpitPort||18025}</b>. Используй тестовые почту и пароль.</small>`}`:''}
      ${register?`<div class="grid2"><label>Позывной<input name="handle" pattern="[a-zA-Z0-9_]{3,24}" maxlength="24" title="3–24 латинские буквы, цифры или подчёркивания" placeholder="VOLT_07" required></label><label>Имя пилота<input name="name" maxlength="32" placeholder="Как в профиле"></label>
        <label>Номер<input name="number" maxlength="2" pattern="[0-9]{1,2}" inputmode="numeric" value="01" required></label><label>Язык пилота<select name="lang">${langs(document.documentElement.lang)}</select></label></div>`:''}
      <label>${recovery?'Новый пароль':'Пароль'}<input type="password" name="password" minlength="12" maxlength="128" autocomplete="${code?'new-password':'current-password'}" placeholder="Не меньше 12 символов" required></label>
      ${register?` <label class="qCheck"><input name="terms" type="checkbox" required> Принимаю правила сообщества</label><details><summary>Прочитать правила</summary>Уважай других пилотов, не выдавай себя за другого и не подменяй результаты. Используй лишь свои материалы. Профиль и журнал хранятся ${state.hosted?'на сервере игры':'на этом Mac'}. Видимость статистики можно изменить.</details>`:''}
      <button class="btn primary" type="submit">${register?'Создать профиль':recovery?'Сменить пароль':'Войти'}</button>
    </form>
    <div class="row">${register||recovery?go('login','Ко входу'):go('login','Зарегистрироваться','register')+go('login','Забыли пароль?','recover','ghost')}</div>
    <button type="button" class="qGuest" data-act="shell.exit">Продолжить как гость ${ic('right')}</button>
    </section></div>`;
}

function edit(ui){
  const {esc,btn}=ui,u=draft;
  ui.pop('Оформить профиль',`<form class="qEdit" data-form="profile.save">
    <div class="qSwatch" style="--art:url('${esc(u.cover||covers[u.banner])}');--y:${u.fy}%">${ui.avatar(u)}<h1>${esc(u.name)}</h1></div>
    <div class="grid2"><label>Имя пилота<input name="name" maxlength="32" required value="${esc(u.name)}"></label><label>Номер<input name="number" pattern="[0-9]{1,2}" required maxlength="2" value="${esc(u.number)}"></label></div>
    <label>О себе<textarea name="bio" maxlength="160" rows="2">${esc(u.bio)}</textarea></label>
    <b>Аватар</b><div class="qTiles">${faces.map((x,i)=>`<button type="button" aria-label="Аватар ${i+1}" class="qTile" data-act="profile.face" data-id="${i}" aria-pressed="${!u.avatar&&u.face===i}"><img alt="" src="${x}"></button>`).join('')}</div>
    <label>Загрузить аватар<input type="file" data-change="profile.upload" data-id="avatar" accept="image/png,image/webp,image/jpeg"></label>
    <b>Обложка</b><div class="qTiles">${covers.map((x,i)=>`<button type="button" aria-label="Обложка ${i+1}" class="qTile" data-act="profile.banner" data-id="${i}" aria-pressed="${!u.cover&&u.banner===i}"><img alt="" src="${x}"></button>`).join('')}</div>
    <label>Загрузить обложку<input type="file" data-change="profile.upload" data-id="cover" accept="image/png,image/webp,image/jpeg"></label>
    <div class="grid2"><label>Положение фона<input name="fy" data-input="profile.move" type="range" min="0" max="100" value="${u.fy}"></label>
    <label>Язык пилота<select name="lang">${langs(u.lang)}</select></label></div>
    <div class="row"><button class="btn primary" type="submit">Сохранить</button>${btn('shell.close','Отмена')}</div></form>`,true);
}
export function render(ui,page,id){
  const {btn,ic,esc,state:s}=ui,me=s.me;
  if(page==='home')return home(ui,id);
  if(page==='about')return `<section class="pane qStack"><h1>Профиль пилота</h1>
   <h2>Одна кнопка для всех разделов</h2><p>Клавиша / открывает поиск. Esc закрывает диалог, затем возвращает в игру. В полёте уведомления не отвлекают от управления.</p>
   <h2>Мастерская и карты</h2><p>В «Моих проектах» перенеси выбранные локальные данные. Новые копии видны только тебе. Перед публикацией выбери режим просмотра или разреши копирование.</p>
   <h2>Команды и гонки</h2><p>Вступи в команду или создай свою. Владельцы и менеджеры могут менять форму и заявлять состав. После регистрации на гонку запусти соответствующую трассу из обычного меню полёта в указанные сроки.</p>
   ${s.hosted?'<h2>Сетевой профиль</h2><p>Для серверного полёта войдите в профиль. При занятом сервере используйте локальный клиент. Изменения настроек серверного полётного контроллера сбрасываются после полёта.</p>':'<h2>Локальный режим</h2><p>Этот сервер работает на одном Mac. Используй тестовые реквизиты. Письма видны всем пользователям локального Mailpit. Результаты поступают из игры и предназначены для тренировочных таблиц.</p>'}
   <div class="row">${go('projects','Мои проекты')}${go('events','Гонки')}${go('ranks','Рейтинги')}</div></section>`;
  if(!me)return auth(ui,id);
  if(page==='login')return home(ui,'');
  if(page==='settings')return `<h1>Приватность и вход</h1><div class="grid2"><form data-form="profile.privacy" class="pane qStack"><h2>Кто может связаться со мной</h2>
    <label>Личные сообщения<select name="messages">${[['all','Все пилоты'],['friends','Только друзья'],['none','Никто']].map(([v,t])=>`<option value="${v}" ${me.privacy.messages===v?'selected':''}>${t}</option>`).join('')}</select></label>
    <label class="qCheck"><input type="checkbox" name="discover" ${me.privacy.discover?'checked':''}>Показывать в поиске пилотов</label>
    <label class="qCheck"><input type="checkbox" name="stats" ${me.privacy.stats?'checked':''}>Показывать публичную статистику</label>
    <p class="muted">Участие в открытых гонках и состав команды видны другим пилотам. Личный журнал доступен только тебе.</p>
    <button class="btn primary">Сохранить настройки</button></form>
    <div class="pane qStack"><h2>Мой аккаунт</h2><div class="row">${ui.avatar(me)}<b>${esc(me.name)}</b> @${esc(me.handle)}</div><p>${esc(s.email)}</p><small>Почта подтверждена в локальном Mailpit. Другие пилоты не видят адрес в профиле.</small>
    <div class="row">${btn('profile.edit','Оформить профиль')}${go('home','Как видят другие',me.id)}</div><div class="row">${btn('profile.logout','Выйти')}${btn('profile.logoutAll','Выйти на всех устройствах','','danger')}</div></div></div>`;
  if(page==='notices')return `<div class="row between"><h1>Уведомления</h1>${btn('profile.read','Прочитать все')}</div>
    <section class="pane qMatches">${s.notices.map(n=>`<button data-act="profile.note" data-id="${n.key}">${n.read?'':'●　'}${esc(n.text)}<small>${new Date(n.at).toLocaleString('ru-RU')}</small></button>`).join('')||'Пока нет уведомлений.'}</section>`;
  if(page==='awards'){
    const a=s.totals[me.id];
    return `<h1>Награды</h1><div class="grid3">${[['drone','Первый вылет',a.flights,1,'вылетов'],['time','Час в воздухе',Math.floor(a.seconds/60),60,'минут'],['route','Марафон',Math.floor(a.meters/1000),42,'км'],['flag','Первая сотня',a.races,100,'стартов'],['shield','Точная линия',a.clean,10,'чистых финишей'],['trophy','На вершине',a.wins,1,'побед'],['people','Слаженный состав',a.teamWins,3,'командных побед'],['box','Конструктор',vals(s.projects).filter(p=>p.owner===me.id&&!p.archived&&p.kind==='drone').length,3,'сборок']].map(([icon,title,n,max,unit])=>`<article class="pane qStack qAward ${n>=max?'earned':''}">${ic(icon)}<h2>${title}</h2><progress max="${max}" value="${n}"></progress><small>${n} / ${max}　${unit}</small></article>`).join('')}</div>`;
  }
}
export async function handle(ui,a,id,el){
  const {go,call,state:s,toast,root}=ui;
  if(a==='profile.code'){
    const email=el.form.elements.email;
    if(!email.reportValidity())return;
    await call('auth.request',{email:email.value,purpose:id});toast(s.hosted?'Проверьте почту':'Код отправлен в локальный Mailpit');
    el.form.elements.code.focus();return;
  }
  if(a==='profile.auth'){
    const b=Object.fromEntries(new FormData(el));
    b.terms=b.terms==='on';
    await call('auth.'+id,b);
    go('home');toast(id==='register'?'Профиль создан':'Вход выполнен');return;
  }
  if(a==='profile.logout'||a==='profile.logoutAll'){
    if(a==='profile.logoutAll'&&!await ui.confirm('Завершить все сеансы профиля?'))return;
    await call(a.replace('profile.','auth.'),{});go('home');return;
  }
  if(a==='profile.edit'){
    draft={face:0,banner:0,fy:50,...s.me};edit(ui);return;
  }
  if(a==='profile.move'){root.querySelector('.qSwatch').style.setProperty('--y',el.value+'%');return}
  if(['profile.face','profile.banner','profile.upload'].includes(a)){
    const form=root.querySelector('.qEdit'),pos=form.closest('dialog').scrollTop;
    for(const k of ['name','number','bio','lang','fy'])draft[k]=form.elements[k].value;
    if(a==='profile.upload'){
      if(!el.files.length)return;
      const img=await ui.resize(el.files[0]);if(!el.isConnected)return;draft[id]=img;
    }else if(a==='profile.face'){draft.face=+id;draft.avatar=''}else{draft.banner=+id;draft.cover=''}
    edit(ui);root.querySelector('.qEdit').closest('dialog').scrollTop=pos;return;
  }
  if(a==='profile.save'){
    const data=Object.fromEntries(new FormData(el)),{avatar,face,cover,banner}=draft;
    await call('profile.update',{...data,avatar,face,cover,banner});draft=null;ui.close();ui.redraw();toast('Профиль обновлён');return;
  }
  if(a==='profile.privacy'){
    const f=el.elements;
    await call(a,{messages:f.messages.value,stats:f.stats.checked,discover:f.discover.checked});
    ui.redraw();toast('Настройки сохранены');return;
  }
  if(a==='profile.note'){
    const note=s.notices.find(n=>n.key===id);
    await call('profile.read',{key:id});go(note.page,note.id);return;
  }
  if(a==='profile.read'){await call(a);ui.redraw()}
}
