// QUADRO.TEAM SIM · team and uniform views, isolated by the pilot shadow root.
const list=obj=>Object.values(obj||{});
const display=user=>user?.name||user?.handle||'Пилот';
const fmt=at=>new Date(at).toLocaleString('ru-RU',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const members=t=>Object.keys(t.members);
const manage=(t,id)=>['owner','manager'].includes(t?.members[id]?.role);
const roles={owner:'Владелец',manager:'Менеджер',pilot:'Пилот'};
const link=(page,id,label,cls='soft')=>`<button type="button" class="btn ${cls}" data-go="${page}" data-id="${id}">${label}</button>`;
let uid=0, focusId=null, viewMode='both',section=0,editor=null;
const draft=new Map();
let pilotSession='';
function sync(ui){
  if(pilotSession!==(ui.state.me?.id||'')){
    pilotSession=ui.state.me?.id||'';
    draft.clear();editor=null;focusId=null;viewMode='both';section=0;
  }
}
function makeKit(ui,team) {
 const {ic,esc,pop,toast:notify,redraw,resize:readPicture}=ui;
 const shown=i=>esc(display(ui.state.users[i]));
 const club={...team,members:members(team)};
 const getClub=()=>club, canManage=()=>manage(team,ui.state.me?.id);
 const modal={close:()=>ui.close()};
 const btn=(k,label,cls='soft')=>ui.btn('teams.k',label,k,cls).replace('data-act=',`data-a="${k}" data-act=`);
 const pill=label=>`<span class="pill">${esc(label)}</span>`;
 const fresh=()=>({pattern:0,base:'#121725',accent:'#fa203c',ink:'#f6f8ff',title:'',sponsor:'QUADRO.TEAM',logo:true,size:40,logoSrc:'',badgePos:'right',sponsorSide:'both',sleeve:'',digits:{},nicks:{},version:0});
 const schemes=[['#121725','#fa203c','#f6f8ff'],['#111724','#c0ff32','#ffffff'],['#151234','#8362ff','#93f7ff'],['#e1e6f4','#ff7627','#111831'],['#073447','#0acab1','#f6f8ff']];
 const patterns=['Импульс','Каскад','Вираж','Клетка','Поток'];
 const read=t=>({...fresh(),...t.kit});
 const copy=o=>JSON.parse(JSON.stringify(o));
 function numbers(t,c){
   const all={},used=new Set();
   for(const i of t.members)if(c.digits[i]&&!used.has(+c.digits[i])){all[i]=String(c.digits[i]);used.add(+all[i])}
   for(const i of t.members)if(!all[i]){
    let n=+ui.state.users[i]?.number||1;
    while(used.has(n))n=n%999+1;
    all[i]=String(n).padStart(2,'0');used.add(n)
   }
   return all;
 }
 const upper=(s,max=22)=>esc(String(s).toUpperCase().slice(0,max));
 const tone=h=>parseInt(h.substring(1,3),16)*.3+parseInt(h.substring(3,5),16)*.59+parseInt(h.substring(5,7),16)*.11;
 function graphic(c,id){
  const a=c.accent,b=c.base,f=c.ink;
  return [
   `<path fill="${a}" d="M37 57L157 20 53 198ZM355 1L481 18 250 270 348 231 63 514 174 323 113 351Z"/>
    <path d="M388 9L86 441 404 45Z" fill="${b}" opacity=".22"/>
    <path d="M339 35L143 290L180 219Z M351 272L105 490 291 333Z" fill="${a}"/>
    <path d="M313 59L203 211M336 272L146 456M316 311L204 421" fill="none" stroke="${f}" stroke-width="2"/>
    <path d="M282 55L67 325 145 210ZM404 266L186 469 295 345Z" fill="url(#${id}h)"/>`,
   `<path fill="${a}" d="M8 16L220 119 432 16V89L220 208 8 89ZM8 300L220 413 432 300V340L220 448 8 340Z"/>
    <path d="M8 4L220 107 432 4 M0 110L220 231 440 110 M8 284L220 397 432 284" stroke="${f}" stroke-width="4" fill="none"/>
    <path fill="url(#${id}h)" d="M0 153L220 268 440 153V210L220 325 0 210Z"/>`,
   `<g transform="rotate(-27 220 226)"><path fill="${a}" d="M-100 225H550V337H-100Z M-100 348H550V371H-100Z"/>
    <path fill="${f}" d="M-100 382H550V387H-100ZM-100 214H550V218H-100Z"/>
    <rect x="-100" width="650" y="106" height="96" fill="url(#${id}h)"/></g>`,
   `<g transform="rotate(18 220 220)"><rect x="273" y="-110" width="140" height="670" fill="url(#${id}q)"/><rect x="220" y="-110" width="42" height="670" fill="${a}"/>
    <rect x="206" y="-110" width="6" height="670" fill="${f}"/></g>`,
   `<path d="M36 116Q120 235 220 313 T419 406L420 470H25Z" fill="${a}"/>
    <path d="M0 108Q136 364 440 371V498H0Z" fill="${b}" opacity=".43"/>
    ${Array.from({length:15},(_,j)=>`<path d="M0 ${477+j*6}Q205 ${468-j*3} 465 ${10+j*17}" fill="none" stroke="${f}" stroke-width="2.1" opacity=".65"/>`).join('')}`
   ][c.pattern]||'';
 }
 function svg(t,i,back=false,c=read(t),raw=false){
  const id='qj'+(++uid),a=c.accent,b=c.base,f=c.ink,contrast=tone(f)>134?'#070a12':'#ffffff',
   word=(c.title.trim()||t.name).toUpperCase(),slogan=c.sponsor.trim(),nick=(c.nicks[i]||'').trim()?upper(c.nicks[i],14):upper(display(ui.state.users[i]),14),
   num=c.digits[i]||numbers(t,c)[i]||'07',face=raw?'Arial Narrow, Arial, sans-serif':'Sport, Arial, sans-serif',
   size=Number(c.size),pos=c.badgePos==='left'?154:c.badgePos==='center'?220:285,logo=c.logoSrc||t.logo;
  const path='M162 26Q175 13 220 13Q265 13 278 26L350 51Q372 54 383 73L429 166Q398 190 356 197L338 163Q337 180 342 208Q335 304 345 403L347 447Q220 471 93 447L95 403Q105 304 98 208Q103 180 102 163L84 197Q42 190 11 166L57 73Q68 54 90 51Z';
  const mirror=s=>s+'<g transform="translate(440 0) scale(-1 1)">'+s+'</g>';
  const stroke=`paint-order="stroke fill" stroke="${contrast}" stroke-width="3" stroke-linejoin="round"`;
  const inner=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 474" width="440" height="474" role="img" aria-label="${esc(t.name)} · ${nick} · ${back?'вид сзади':'вид спереди'}">
  <defs>
   <clipPath id="${id}s"><path d="${path}"/></clipPath>
   <linearGradient id="${id}l">
    <stop stop-color="#000" stop-opacity=".12"/><stop offset=".08" stop-color="#fff" stop-opacity=".13"/><stop offset=".185" stop-color="#080918" stop-opacity=".07"/><stop offset=".23" stop-color="#000" stop-opacity=".50"/><stop offset=".254" stop-color="#fff" stop-opacity=".05"/><stop offset=".278" stop-color="#000" stop-opacity=".25"/><stop offset=".32" stop-color="#fff" stop-opacity=".10"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".65" stop-color="#000" stop-opacity=".04"/><stop offset=".708" stop-color="#fff" stop-opacity=".07"/><stop offset=".74" stop-color="#000" stop-opacity=".25"/><stop offset=".763" stop-color="#fff" stop-opacity=".02"/><stop offset=".783" stop-color="#000" stop-opacity=".46"/><stop offset=".91" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#000" stop-opacity=".15"/>
   </linearGradient>
   <linearGradient id="${id}v" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".18"/><stop offset=".16" stop-color="#fff" stop-opacity="0"/><stop offset=".78" stop-color="#000" stop-opacity="0"/><stop offset=".96" stop-color="#000" stop-opacity=".23"/><stop offset=".98" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient>
   <pattern id="${id}m" width="3.6" height="3.6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><ellipse rx=".67" ry="1.25" cx="1" cy="1.4" fill="#05060b" opacity=".21"/><path d="M2.4 0v1.7" stroke="#fff" stroke-opacity=".13"/></pattern>
   <pattern id="${id}h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(34)"><rect width="2" height="5" fill="${f}" opacity=".36"/></pattern>
   <pattern id="${id}q" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M0 0h23v23H0ZM23 23h23v23H23Z" fill="${a}"/></pattern>
  </defs>
  <g clip-path="url(#${id}s)">
  <rect width="440" height="474" fill="${b}"/>
  ${graphic(c,id)}
  ${mirror(`<path d="M0 0H120Q85 79 105 170L87 209H0Z" fill="${b}"/><path d="M46 66L118 29 104 65 42 100Z" fill="${a}"/>
  <path d="M30 116L101 77" stroke="${f}" stroke-width="3"/><path d="M0 135Q50 171 100 171L97 194Q40 197 0 155Z" fill="${a}"/>
  <path d="M0 147Q45 183 100 182" fill="none" stroke="${f}" stroke-width="2"/>
  <path d="M116 29Q88 91 103 162M92 192L88 436" fill="none" stroke="#fff" stroke-width="2" opacity=".25" stroke-dasharray="2 2"/>
  <path d="M88 197L117 246 125 446H83ZM77 192L110 95 94 189ZM111 150L150 25 86 165Z" fill="#000" opacity=".18"/>
  <path d="M100 202L165 262 98 222ZM97 387Q141 340 177 339Q140 352 98 421ZM93 337L158 326 95 346Z" fill="#000" opacity=".18"/>
  <path d="M91 383Q148 326 183 334L97 374ZM106 198L173 269 101 186Z" fill="#fff" opacity=".072"/>
  <path d="M36 201Q59 167 78 84L70 195Z" fill="#000" opacity=".2"/>
  <path d="M98 191L116 229 111 387 94 427" fill="none" stroke="${a}" stroke-width="3"/>
  <path d="M99 171Q111 232 107 422" fill="none" stroke="#fff" opacity=".32" stroke-dasharray="3 2"/>`)}
  <path d="M91 435Q220 458 349 435" fill="none" stroke="#fff" stroke-opacity=".4" stroke-dasharray="3 2"/>
  <path d="M91 441Q220 464 349 441" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="1.8"/>
  ${back?`<path d="M147 16Q220 88 293 16Z" fill="${a}"/><path d="M154 9Q220 80 286 9Z" fill="${b}"/>`:`<path d="M152 21Q160 71 220 101Q280 71 288 21Z" fill="#070a0f"/><path d="M160 24Q172 71 220 91Q268 71 280 24" fill="none" stroke="${a}" stroke-width="11"/><path d="M152 24Q164 77 220 102Q276 77 288 24M169 24Q220 42 271 24" fill="none" stroke="${f}" stroke-opacity=".5" stroke-dasharray="2 2"/>`}
  <g fill="${f}" font-family="${face}" font-weight="700" text-anchor="middle">
  <text transform="translate(65 141) rotate(25)" font-size="16" textLength="45" lengthAdjust="spacingAndGlyphs" ${stroke}>${upper(c.sleeve.trim()||t.tag||'FPV',8)}</text>
  <text transform="translate(375 141) rotate(-25)" font-size="18" letter-spacing="1" ${stroke}>${esc(num)}</text>
  ${back?`<text y="120" x="220" font-size="49" textLength="${Math.min(nick.length*30,192)}" lengthAdjust="spacingAndGlyphs" ${stroke}>${nick}</text>
  <g transform="translate(220 291) skewX(-7)"><text font-size="177" y="7" x="5" fill="${contrast}" stroke="${a}" stroke-width="4" paint-order="stroke" textLength="${num.length===1?101:191}" lengthAdjust="spacingAndGlyphs">${esc(num)}</text><text font-size="177" stroke="${contrast}" stroke-width="5" paint-order="stroke" x="0" textLength="${num.length===1?101:191}" lengthAdjust="spacingAndGlyphs">${esc(num)}</text></g>
  <text x="220" y="349" font-size="28" textLength="${Math.min(word.length*18,190)}" lengthAdjust="spacingAndGlyphs" ${stroke}>${upper(word)}</text>`:
  `<g transform="translate(${pos===154?285:154} 125) skewX(-16)" fill="${f}"><path d="M-17 1l17-19 17 19H6L0-6 -6 1Zm10 5H7l-7 7Z"/><path d="M-16 7L0 19 16 7" fill="none" stroke="${f}" stroke-width="2"/></g>
  ${c.logo&&logo?`<image href="${esc(logo)}" x="${pos-size/2}" y="${(pos===220?134:125)-size/2}" width="${size}" height="${size}"/>`:''}
  <g transform="translate(220 222) skewX(-8)"><text y="3" font-size="46" textLength="${Math.min(word.length*30,212)}" lengthAdjust="spacingAndGlyphs" stroke="${contrast}" fill="${contrast}" stroke-width="5" stroke-linejoin="round">${upper(word)}</text><text y="0" font-size="46" textLength="${Math.min(word.length*30,212)}" lengthAdjust="spacingAndGlyphs">${upper(word)}</text>
  <rect x="-78" y="12" width="156" height="25" fill="${a}"/><text y="30" fill="${tone(a)>161?'#0c1020':'#fff'}" font-size="14" letter-spacing="2">FPV RACING</text></g>
  <g transform="translate(136 403)"><rect width="44" height="19" fill="#111622" stroke="#d7dded" stroke-opacity=".65"/><text fill="#fff" x="22" y="13" font-size="9" letter-spacing="1">№ ${esc(num)}</text></g>`}
  ${slogan&&(c.sponsorSide==='both'||c.sponsorSide===(back?'back':'front'))?`<text x="220" y="${back?405:288}" font-size="17" textLength="${Math.min(slogan.length*11,167)}" lengthAdjust="spacingAndGlyphs" ${stroke}>${upper(slogan,24)}</text>`:''}
  </g>
  ${['m','l','v'].map(v=>`<rect width="440" height="474" fill="url(#${id}${v})"/>`).join('')}
  </g><path d="${path}" fill="none" stroke="#e9eef8" stroke-opacity=".19" stroke-width="1.5"/></svg>`;
  return inner;
 }
 


 const kitRoot=()=>ui.root.querySelector('.qk');
 const member=t=>t.members.includes(focusId)?focusId:t.members[0];
 function current(t){
   if(!canManage(t)){const o=read(t);o.digits=numbers(t,o);return o}
   const old=draft.get(t.id);
   if(old && (old.base.version!==t.kit.version||JSON.stringify(Object.keys(old.base.digits).sort())!==JSON.stringify([...t.members].sort())))draft.delete(t.id);
   if(!draft.has(t.id)){
    const o=copy(read(t));o.digits=numbers(t,o);
    draft.set(t.id,{item:o,base:copy(o)});
   }
   const d=draft.get(t.id);
   if(JSON.stringify(d.base)===JSON.stringify(d.item)){
     d.base.digits=numbers(t,read(t));d.item.digits={...d.base.digits}
   }
   for(const i of t.members)if(!(i in d.item.digits)){d.item.digits[i]=numbers(t,d.item)[i];d.base.digits[i]=numbers(t,d.base)[i]}
   return d.item;
 }
 function edited(t){return canManage(t)&&draft.has(t.id)&&JSON.stringify(draft.get(t.id).base)!==JSON.stringify(current(t))}
 function issue(t,c){
   const all=new Map();
   for(const i of t.members){
    if(!/^\d{1,3}$/.test(c.digits[i])||+c.digits[i]<1)return `Укажите номер от 1 до 999 для пилота ${shown(i)}.`;
    if(all.has(+c.digits[i]))return `№ ${c.digits[i]} занят сразу двумя пилотами — ${shown(all.get(+c.digits[i]))} и ${shown(i)}. Измените один из номеров.`;
    all.set(+c.digits[i],i)
   }
   return '';
 }
 function scene(t,c){
   const i=member(t);
   return [false,true].filter(b=>viewMode==='both'||(viewMode==='front'?!b:b)).map(b=>`<figure>${svg(t,i,b,c)}<figcaption>${b?'Сзади':'Спереди'}</figcaption></figure>`).join('');
 }
 const chip=(action,v,text,picked,desc='')=>`<button type="button" data-act="teams.k" data-id="kit${action}:${v}" data-a="kit${action}:${v}" aria-pressed="${picked}" ${desc?`aria-label="${desc}" title="${desc}"`:''}>${text}</button>`;
 const entries=(t,c)=>t.members.map(i=>chip('Pilot',i,`<span>${esc(c.digits[i]||numbers(t,c)[i])}</span>${shown(i)}`,i===member(t))).join('');
 function swatch(c,n){
   const ca=c.accent,cb=c.base,ck=c.ink;
   return `<svg viewBox="0 0 90 44" aria-hidden="true"><rect width="90" height="44" fill="${cb}"/><path d="${[
    'M49 0h24L44 24l16-3-32 23H12l24-21-10 4Z',
    'M-1 0l46 14L91 0v12L45 28-1 12Z',
    'M-5 41L91-2v17L-5 58Z',
    'M9 0h14v11H9Zm14 11h14v11H23ZM9 22h14v11H9Zm14 11h14v11H23ZM42 0h14v44H42Z',
    'M0 5Q30 18 42 13T90 20V42Q70 27 40 33T0 5Z'
   ][n]}" fill="${ca}"/><path d="${['M41 0L10 36','M0 18L45 33L90 18','M-5 34L91-9','M60 0v44','M0 40Q40 44 90 8'][n]}" stroke="${ck}" stroke-width="2.5" fill="none"/></svg>`;
 }
 const control=(name,label,value,opts='')=>`<label class="qk-field">${label}<input autocomplete="off" data-input="teams.editKit" data-j="${name}" value="${esc(value)}" ${opts}></label>`;
 function settings(t,c){
 const i=member(t);
 if(!canManage(t))return `<div class="qk-read"><h2>Форма команды</h2><p>${esc(t.name)} · ${patterns[c.pattern]}</p><div class="qk-palette">${['base','accent','ink'].map(k=>`<span style="background:${c[k]}"></span>`).join('')}</div>
 <p>Выберите пилота под макетом, чтобы посмотреть его форму. Владелец и менеджеры могут менять дизайн и присваивать номера.</p></div>`;
 return `<div class="qk-tabs">${['Дизайн','Надписи','Пилот','Лого'].map((a,j)=>chip('Tab',j,a,j===section)).join('')}</div>
 <div class="qk-set">${section===0?`
 <div class="qk-line"><b>Рисунок</b><small>${patterns[c.pattern]}</small></div>
 <div class="qk-motifs">${patterns.map((name,n)=>chip('Pattern',n,swatch(c,n),n===c.pattern,name)).join('')}</div>
 <div class="qk-line"><b>Цвета</b><small>Нажмите на образец</small></div>
 <div class="qk-colors">${[['base','Основа'],['accent','Акцент'],['ink','Надписи']].map(([n,s])=>`<label>${s}<input type="color" aria-label="${s}" data-input="teams.editKit" data-j="${n}" value="${c[n]}"><span>${c[n].toUpperCase()}</span></label>`).join('')}</div>
 <b>Готовые сочетания</b>
 <div class="qk-presets">${schemes.map((aa,j)=>chip('Preset',j,`<span style="background:linear-gradient(112deg,${aa[0]} 42%,${aa[1]} 43% 72%,${aa[2]} 73%)"></span>`,aa.join() === [c.base,c.accent,c.ink].join(),['Алый','Лайм','Неон','Мандарин','Лагуна'][j])).join('')}</div>`:
 section===1?`
 ${control('title','Название на груди и спине',c.title,`maxlength="22" placeholder="${esc(t.name)}"`)}
 ${control('sponsor','Партнёр или девиз',c.sponsor,'maxlength="24" placeholder="До 24 знаков"')}
 <label class="qk-field">Расположение девиза<select data-input="teams.editKit" data-j="sponsorSide">${[['both','Обе стороны'],['front','На груди'],['back','На спине']].map(([key,title])=>`<option value="${key}" ${key===c.sponsorSide?'selected':''}>${title}</option>`).join('')}</select></label>
 ${control('sleeve','Нашивка на рукаве',c.sleeve,`maxlength="8" placeholder="${esc(t.tag||'FPV')}"`)}
 <small>Пустые поля названия и нашивки используют имя и тег команды.</small>`:
 section===3?`
 <div class="qk-emblem">${c.logoSrc||t.logo?`<img src="${esc(c.logoSrc||t.logo)}" alt="">`:''}<div><b>${c.logoSrc?'Своя эмблема':'Эмблема команды'}</b><small>${c.logoSrc?'Только для этой формы':'Обновляется вместе с командой'}</small></div></div>
 <div class="qk-files"><label class="btn soft">${ic('upload')} Загрузить<input type="file" id="qk-image" data-change="teams.logoKit" accept="image/png,image/jpeg,image/webp"></label>${c.logoSrc?btn('kitDefault','Вернуть командную','link'):''}</div>
 <small>PNG, JPG или WebP до 10 МБ</small>
 <label class="qk-line qk-check"><b>Эмблема команды</b><input type="checkbox" data-input="teams.editKit" data-j="logo" ${c.logo?'checked':''}></label>
 <label class="qk-field">Положение на макете<select data-input="teams.editKit" data-j="badgePos" ${c.logo?'':'disabled'}>${[['left','Слева'],['center','По центру'],['right','Справа']].map(([key,title])=>`<option value="${key}" ${key===c.badgePos?'selected':''}>${title}</option>`).join('')}</select></label>
 <label class="qk-field">Размер эмблемы<input data-input="teams.editKit" data-j="size" type="range" min="26" max="58" value="${c.size}" ${c.logo?'':'disabled'}></label>
 `:
 `<label class="qk-field">Участник<select data-input="teams.editKit" data-j="member">${t.members.map(j=>`<option value="${j}" ${j===i?'selected':''}>${shown(j)}</option>`).join('')}</select></label>
 ${control('nick','Надпись на спине',c.nicks[i]||'',`maxlength="14" placeholder="${shown(i)}"`)}
 ${control('number','Гоночный номер',c.digits[i]||'','inputmode="numeric" maxlength="3" placeholder="1–999"')}
 <small>У каждого пилота свой номер. Оставьте надпись пустой, чтобы на спине всегда отображался актуальный позывной.</small>`}</div>`;
 }
 function status(t,c){
   if(!kitRoot())return;
   const update=edited(t),err=canManage(t)?issue(t,c):'';
   kitRoot().querySelector('[data-qk-state]').textContent=update?'Черновик':c.version?'Версия '+c.version:'Базовая форма';
   kitRoot().querySelector('[data-qk-state]').classList.toggle('qk-edited',update);
   const fields=kitRoot().querySelector('[data-qk-warning]');
   if(fields)fields.innerHTML=err||((Math.abs(tone(c.ink)-tone(c.base))<54||Math.abs(tone(c.accent)-tone(c.base))<28)?'Сходные цвета могут сливаться на экране. Проверьте контраст надписей и рисунка.':'');
   const save=kitRoot().querySelector('[data-a=kitSave]');
   if(save)save.disabled=!!err||!update;
   kitRoot().querySelector('[data-a=kitExport]').disabled=!!err;
   kitRoot().querySelector('[data-a=kitSheet]').disabled=!!err;
   const reset=kitRoot().querySelector('[data-a=kitReset]');
   if(reset)reset.disabled=!update;
 }
 function update(redraw=false){
  if(!kitRoot())return;
  const t=getClub(),c=current(t);
  const sceneEl=kitRoot().querySelector('.qk-stage');
  sceneEl.innerHTML=scene(t,c);sceneEl.dataset.mode=viewMode;
  kitRoot().querySelector('.qk-people').innerHTML=entries(t,c);
  if(redraw)kitRoot().querySelector('.qk-edit').innerHTML=settings(t,c);
  status(t,c);
 }
 function kitView(){
   const t=getClub();
   if(!t||!t.members.length)return btn('go:team','К команде','soft','back');
   const c=current(t),write=canManage(t);
   queueMicrotask(()=>{if(kitRoot()&&getClub()===t)status(t,current(t))});
   return `<div class="qk">
    <div class="qk-header"><div><button type="button" class="qk-to" data-go="teams" data-id="${t.id}">${ic('back')} К команде · ${esc(t.name)}</button><h1>${write?'Конструктор формы':'Форма команды'}</h1></div>
    <div class="qk-row"><span data-qk-state></span>${write?btn('kitHistory','Версии','soft','clock'):''}${btn('kitExport','Скачать SVG','soft','upload')}${btn('kitSheet','Весь состав','soft','people')}</div></div>
    <div class="qk-layout">
     <section class="panel qk-preview">
     <div class="qk-bar"><div class="qk-team">${t.logo?`<img alt="" src="${esc(t.logo)}">`:''} ${esc(t.name)}</div>
     <div class="qk-tabs">${[['both','Обе стороны'],['front','Перед'],['back','Спина']].map(([v,name])=>chip('Mode',v,name,viewMode===v)).join('')}</div></div>
     <div class="qk-stage" data-mode="${viewMode}">${scene(t,c)}</div>
     <div class="qk-people">${entries(t,c)}</div></section>
     <section class="panel qk-right"><div class="qk-edit">${settings(t,c)}</div>
     ${write?`<div class="qk-save"><div data-qk-warning role="status"></div><div class="qk-row">${btn('kitReset','Сбросить','soft','return')}${btn('kitSave','Сохранить','primary','check')}</div><small>Сохранение обновит форму состава и добавит запись в ленту и чат команды.</small></div>`:''}</section>
    </div></div>`;
 };
 function exportSvg(t,c,team=false){
   const i=member(t);
   const font='';
   const ids=team?t.members:[i],h=474*ids.length;
   const file=`<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="${h*2}" viewBox="0 0 900 ${h}">${font}<title>${esc(t.name)} · ${team?'Весь состав':shown(i)}</title>${ids.map((n,j)=>`<g transform="translate(0 ${474*j})">${svg(t,n,false,c,!font)}<g transform="translate(460 0)">${svg(t,n,true,c,!font)}</g></g>`).join('')}</svg>`;
   if(/Electron\//.test(navigator.userAgent)||document.querySelector('#qm-exit')){
     pop('Экспорт формы · SVG','<p>Клиент Mac разрешает скачивать только игровые проекты. Скопируй текст в файл с расширением .svg или скачай сохранённую форму из профиля в браузере на '+esc(location.origin)+'.</p><textarea aria-label="SVG" readonly rows="9">'+esc(file)+'</textarea>',true);
     return;
   }
   const href=URL.createObjectURL(new Blob([file],{type:'image/svg+xml;charset=utf-8'}));
   const link=document.createElement('a');link.download='QUADRO-kit-'+(team?'team':numbers(t,c)[i])+'.svg';link.href=href;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
 }
 function timeline(t){
   const saved=read(t),list=[saved,...(t.kitHistory||[])];
   pop('Версии формы',`<p class="notice">${edited(t)?'Выбор версии заменит текущий черновик. ':''}Примерьте прошлый дизайн на текущий состав. Форма команды изменится только после сохранения.</p>${list.map((item,j)=>`<div class="qk-archive">${svg(t,member(t),true,item)}<div><b>${item.version?'Версия '+item.version:'Базовая форма'}</b><small>${patterns[item.pattern]} · ${item.savedAt?fmt(item.savedAt):'Без даты'}</small></div>${j?btn('kitRestore:'+(j-1),'Примерить','soft','shirt'):pill('Текущая')}</div>`).join('')}`)
 }
 function lineup(t,c){
   pop('Форма всего состава',`<div class="qk-wall">${t.members.map(i=>`<button data-act="teams.k" data-id="kitDetail:${i}">${svg(t,i,true,c)}<strong>${shown(i)}</strong><small>№ ${esc(c.digits[i])}</small></button>`).join('')}</div><div class="actions">${btn('close','Закрыть','soft')}${btn('kitBatch','Скачать весь состав в SVG','primary','upload')}</div>`,true)
 }
 async function kitAct(k,v){
   if(!kitRoot())return;
   if(k==='close')return modal.close();
   const t=getClub(),c=current(t),write=canManage(t);
   if(k==='kitMode'){
    viewMode=v;kitRoot().querySelectorAll('[data-a^=kitMode]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.a==='kitMode:'+v)));
    return update()
   }
   if(k==='kitPilot'&&t.members.includes(v)){focusId=v;return update(true)}
   if(k==='kitExport')return exportSvg(t,c);
   if(k==='kitSheet')return lineup(t,c);
   if(k==='kitBatch'){modal.close();return exportSvg(t,c,true)}
   if(k==='kitDetail'&&t.members.includes(v)){modal.close();focusId=v;viewMode='both';section=2;return redraw()}
   if(!write)return;
   if(k==='kitHistory')return timeline(t);
   if(k==='kitDefault'){c.logoSrc='';c.logo=true}
   if(k==='kitRestore'&&t.kitHistory?.[v]){
     const restored=copy(t.kitHistory[v]);restored.version=c.version;restored.digits=numbers(t,restored);
     draft.get(t.id).item=restored;
     modal.close();notify('Версия открыта как черновик')
   }
   if(k==='kitTab')section=+v;
   if(k==='kitPattern')c.pattern=+v;
   if(k==='kitPreset')[c.base,c.accent,c.ink]=schemes[+v];
   if(k==='kitReset'){draft.delete(t.id);notify('Черновик отменён')}
   if(k==='kitSave'){
    if(issue(t,c)||!edited(t))return;
    const owner=ui.state.me.id;
    await ui.call('teams.kit',{team:t.id,kit:c});
    if(ui.state.me?.id===owner){draft.delete(t.id);notify('Форма обновлена для всех пилотов команды');redraw()}
    return;
   }
   update(true)
 };
 function edit(e){
  const n=e.target.dataset.j;
  if(!n||!e.target.closest('.qk'))return;
  const t=getClub();
  if(!canManage(t))return;
  const c=current(t),i=member(t),v=e.target.value;
  if(n==='member'){focusId=v;return update(true)}
  if(n==='nick')c.nicks[i]=v;
  else if(n==='number')c.digits[i]=v;
  else if(n==='logo'){c.logo=e.target.checked;kitRoot().querySelectorAll('[data-j=size],[data-j=badgePos]').forEach(x=>x.disabled=!c.logo)}
  else if(['ink','base','accent'].includes(n)){
   c[n]=v;e.target.nextElementSibling.textContent=v.toUpperCase();
   kitRoot().querySelectorAll('.qk-motifs button').forEach((el,j)=>el.innerHTML=swatch(c,j));
   kitRoot().querySelectorAll('.qk-presets button').forEach((el,j)=>el.setAttribute('aria-pressed',String(schemes[j].join()===[c.base,c.accent,c.ink].join())));
  }
  else if(['sponsor','title','size','badgePos','sponsorSide','sleeve'].includes(n))c[n]=v;
  update();
 }
 async function upload(el){
   if(!canManage() || !el.files?.[0])return;
   const c=current(club),url=await readPicture(el.files[0]);
   if(editor?.team!==club.id || !kitRoot() || current(club)!==c)return;
   c.logoSrc=url;c.logo=true;update(true);
 }
 return {team:club.id,edit,upload,kitAct,kitView,preview:i=>svg(club,i,true)};
}

function logo(ui,t){
 return t.logo?`<img class="qt-em" alt="" src="${ui.esc(t.logo)}">`:`<span class="qt-em">${ui.esc(t.tag.slice(0,3))}</span>`;
}
function participant(ui,id,info) {
 const u=ui.state.users[id];
 return `<button type="button" class="qt-person" data-go="home" data-id="${id}">${u?ui.avatar(u):''}<span>${ui.esc(display(u))}<small>${ui.esc(info)}</small></span></button>`;
}
function directory(ui,q=''){
 const arr=list(ui.state.teams).filter(t=>(t.tag+' '+t.name).toLowerCase().includes(q.toLowerCase().trim()));
 return arr.sort((a,b)=>Number(!!b.members[ui.state.me?.id])-Number(!!a.members[ui.state.me?.id])).map(t=>{
  const role=t.members[ui.state.me?.id]?.role;
  return `<button type="button" class="qt-entry" data-go="teams" data-id="${t.id}">${logo(ui,t)}<span><b>${ui.esc(t.name)}</b><small>${ui.esc(t.tag)} · ${members(t).length} в составе · ${roles[role]||(t.open?'Набор открыт':'По приглашению')}</small></span>${ui.ic('right')}</button>`;
 }).join('')||`<p class="muted">${q?'Совпадений нет':'Здесь появятся созданные команды.'}</p>`;
}
function requestRows(ui,team){
 const {teamRequests,me,teams,users}=ui.state;
 return teamRequests.filter(r=>!team||r.team===team.id).map(r=>{
  const t=teams[r.team],apply=r.kind==='apply',incoming=apply?manage(t,me.id):r.user===me.id;
  const label=apply?'Заявка на вступление':r.kind==='transfer'?'Передача владения':'Приглашение';
  const user=users[r.user===me.id?r.from:r.user];
  return `<div class="qt-req"><div><button type="button" data-go="teams" data-id="${t.id}"><b>${ui.esc(t.name)}</b></button><small>${label} · ${r.from===r.user&&r.user===me.id?'отправлена':ui.esc(display(user))}</small></div>
  <div class="row">${incoming?ui.btn('teams.accept',r.kind==='transfer'?'Принять владение':'Принять',r.id,'primary'):''}${ui.btn('teams.decline',incoming?'Отклонить':'Отозвать',r.id)}</div></div>`;
 }).join('')||'<p class="muted">Новых запросов нет.</p>';
}
function roster(ui,t,admin=false){
 const my=ui.state.me?.id,own=t.members[my]?.role==='owner';
 const order=Object.keys(roles);
 return members(t).sort((a,b)=>order.indexOf(t.members[a].role)-order.indexOf(t.members[b].role)).map(id=>{
  const role=t.members[id].role;
  return `<div class="qt-req">${participant(ui,id,roles[role]+(my===id?' · Вы':''))}
    <span class="pill">№ ${ui.esc(t.kit.digits[id])}</span>
    ${admin && my!==id && role!=='owner'?`<div class="row">${own?ui.btn('teams.role',role==='manager'?'Снять менеджера':'Сделать менеджером',t.id+':'+id)+ui.btn('teams.transfer','Передать владение',t.id+':'+id):''}
      ${own||role==='pilot'?ui.btn('teams.remove','Исключить',t.id+':'+id,'danger'):''}</div>`:''}</div>`;
 }).join('');
}
function teamFeed(ui,t){
 const {me,teamNews,events}=ui.state,write=manage(t,me?.id);
 return teamNews.filter(p=>p.team===t.id).map(p=>`<article class="pane qt-post">
  <div class="row">${participant(ui,p.author,fmt(p.at))}${p.pin?'<span class="pill">Закреплено</span>':''}<span class="pill">${p.private?'Для команды':'Открытая новость'}</span></div>
  <h3>${ui.esc(p.title)}</h3><p>${ui.esc(p.body)}</p>${p.photo?`<img alt="" src="${ui.esc(p.photo)}">`:''}
  <div class="row">${p.race && events?.[p.race]?link('events',p.race,ui.esc(events[p.race].title)):''}
  ${p.kitVersion?link('kit',t.id,'Открыть форму'):''}
  ${me?ui.btn('teams.like',(p.liked?'♥':'♡')+' '+p.count,p.team+':'+p.id):''}
  ${t.members[me?.id]?link('chat','team:'+t.id,'Обсудить в чате'):''}
  ${write?ui.btn('teams.pin',p.pin?'Открепить':'Закрепить',p.team+':'+p.id)+ui.btn('teams.deletePost','Удалить',p.team+':'+p.id,'danger'):''}</div>
 </article>`).join('')||`<section class="pane muted">${write?'Опубликуйте первую новость или сохраните форму команды.':'Публикаций пока нет.'}</section>`;
}
export function render(ui,page,id){
 sync(ui);
 const {me,teams,teamRequests}=ui.state, mine=me?.id;
 const t=teams[id||me?.activeTeam]||(!id&&list(teams).find(t=>t.members[mine]));
 const {btn,esc}=ui;
 if(t && page==='kit'){
   editor=makeKit(ui,t);
   return editor.kitView();
 }
 editor=null;
 const toolbar=`<div class="row qt-nav">${btn('teams.browse','Все команды')}${t && me?.activeTeam && me.activeTeam!==t.id?link('teams',me.activeTeam,'Моя команда'):''}
 ${me?btn('teams.inbox','Приглашения и заявки'+(teamRequests.length?' · '+teamRequests.length:''))+btn('teams.new','Создать команду','','primary'):link('login','','Войти в профиль','primary')}</div>`;
 if(!t)return `<section class="qt-hub"><h1>${page==='kit'?'Конструктор формы':'Команды'}</h1>${toolbar}
   <section class="pane"><h2>${page==='kit'?'Выберите команду, чтобы увидеть форму':'Найдите свой состав'}</h2><p class="muted">Участники получают доступ к командному чату и новостям. Владелец и менеджеры могут менять дизайн формы и заявлять состав на гонки.</p>
   <input type="search" data-input="teams.find" aria-label="Поиск команды" placeholder="Название или тег"><div class="qt-found">${directory(ui)}</div></section>
   ${teamRequests.length?`<section class="pane"><h2>Приглашения и заявки</h2>${requestRows(ui)}</section>`:''}</section>`;
 const role=t.members[mine]?.role,write=manage(t,mine),active=me?.activeTeam===t.id;
 const reqs=teamRequests.filter(r=>r.team===t.id);
 const kit=makeKit(ui,t),preview=kit.preview(role?mine:members(t)[0]);
 return `<section class="qt-hub">${toolbar}
 <section class="pane qt-hero"><div class="qt-main">${logo(ui,t)}
 <div><small>${esc(t.tag)}　/　${members(t).length} в составе　/　${t.open?'Открыт набор':'По приглашению'}</small>
 <h1>${esc(t.name)}</h1>${t.slogan?`<p>${esc(t.slogan)}</p>`:''}</div></div>
 <div class="row">${role?`<span class="pill">${roles[role]}${active?' · Активная команда':''}</span>`+(active?'':btn('teams.active','Сделать активной',t.id))+link('chat','team:'+t.id,'Чат команды'):''
 }${role?link('events','','Гонки'):t.open&&!reqs.length&&me?btn('teams.apply','Подать заявку',t.id,'primary'):''}
 ${write?btn('teams.admin','Управление',t.id,'primary'):''}${role && role!=='owner'?btn('teams.leave','Выйти из команды',t.id,'ghost'):''}</div></section>
 ${reqs.length?`<section class="pane"><h2>Запросы · ${reqs.length}</h2>${requestRows(ui,t)}</section>`:''}
 <div class="qt-layout"><div class="qt-stack"><div class="row qt-caption"><h2>Новости команды</h2>${write?btn('teams.compose','Написать новость',t.id):''}</div>
 ${teamFeed(ui,t)}</div>
 <div class="qt-stack"><button type="button" data-go="kit" data-id="${t.id}" class="qt-uniform">
 <span><small>${t.kit.version?'Версия '+t.kit.version:'Базовая форма'}</small><strong>${write?'Конструктор формы':'Форма команды'}</strong><span>${write?'Редактировать':'Посмотреть'} →</span></span>${preview}</button>
 <section class="pane"><div class="row qt-caption"><h2>Состав · ${members(t).length}</h2>${write?btn('teams.invitePanel','Пригласить',t.id):''}</div>${roster(ui,t)}</section>${competition(ui,t,write)}</div></div></section>`;
}
function teamInfo(ui,t={}){
 const {esc}=ui;
 return `<form class="qt-fields" data-form="teams.${t.id?'settings':'create'}" data-id="${t.id||''}">
 <label>Название команды<input name="name" required minlength="2" maxlength="46" value="${esc(t.name||'')}" autocomplete="off"></label>
 <label>Короткий тег<input name="tag" required minlength="2" maxlength="8" value="${esc(t.tag||'')}" placeholder="2–8 знаков"></label>
 <label>Лозунг<input name="slogan" maxlength="110" value="${esc(t.slogan||'')}"></label>
 <label>Эмблема<input name="logo" type="file" accept="image/png,image/webp,image/jpeg"></label>${t.logo?'<label><input type="checkbox" name="clear"> Удалить текущую эмблему</label>':''}
 <label><input type="checkbox" name="open" ${t.open===false?'':'checked'}> Принимать заявки пилотов</label>
 <button type="submit" class="btn primary">${t.id?'Сохранить':'Создать команду'}</button></form>`;
}
function inviteList(ui,t,search=''){
 const already=ui.state.teamRequests.filter(r=>r.team===t.id).map(r=>r.user);
 return list(ui.state.users).filter(u=>!t.members[u.id] && u.discover!==false && u.privacy?.discover!==false && !already.includes(u.id) && (u.name+' '+u.handle).toLowerCase().includes(search.toLowerCase().trim())).slice(0,50).map(u=>`<div class="qt-req">${participant(ui,u.id,'@'+u.handle)}${ui.btn('teams.invite','Пригласить',t.id+':'+u.id)}</div>`).join('')||'<p class="muted">Нет доступных пилотов.</p>';
}
function compose(ui,t){
 return `<form data-form="teams.post" data-id="${t.id}" class="qt-fields">
 <label>Заголовок<input name="title" required maxlength="100"></label>
 <label>Текст<textarea name="body" required rows="5" maxlength="2400"></textarea></label>
 <label>Фото<input name="photo" type="file" accept="image/png,image/webp,image/jpeg"></label>
 <label>Открытая гонка<select name="race"><option value="">Не прикреплять</option>${list(ui.state.events).filter(e=>!e.hidden&&!e.cancelled).map(e=>`<option value="${e.id}">${ui.esc(e.title)}</option>`).join('')}</select></label>
 <label><input name="private" type="checkbox" checked> Только для команды</label><button class="btn primary" type="submit">Опубликовать</button></form>`;
}
export async function handle(ui,a,id='',el){
 sync(ui);
 const {state,btn,pop,esc,resize}=ui;
 const [team,target]=(id||'').split(':'),t=state.teams[team];
 if(a==='teams.k')return editor?.kitAct(...id.split(':'));
 if(a==='teams.editKit')return editor?.edit({target:el});
 if(a==='teams.logoKit')return editor?.upload(el);
 if(a==='teams.browse')return pop('Все команды',`<input type="search" data-input="teams.find" placeholder="Название или тег" aria-label="Поиск команды"><div class="qt-found">${directory(ui)}</div>`);
 if(a==='teams.find'){el.nextElementSibling.innerHTML=directory(ui,el.value);return}
 if(a==='teams.new')return pop('Создать команду',teamInfo(ui));
 if(a==='teams.configure')return pop('Настройки команды',teamInfo(ui,t));
 if(a==='teams.inbox')return pop('Приглашения и заявки',requestRows(ui));
 if(a==='teams.compose')return pop('Новая публикация',compose(ui,t));
 if(a==='teams.invitePanel')return pop('Пригласить в команду',`<input type="search" data-input="teams.inviteFind" data-id="${team}" placeholder="Позывной или имя" aria-label="Поиск пилота"><div>${inviteList(ui,t)}</div>`);
 if(a==='teams.inviteFind'){el.nextElementSibling.innerHTML=inviteList(ui,t,el.value);return}
 if(a==='teams.admin')return pop('Управление · '+t.name,`<div class="qt-stack"><div class="row">${btn('teams.configure','Настройки',team)}${btn('teams.invitePanel','Пригласить',team)}${btn('teams.compose','Написать новость',team)}${link('kit',team,'Форма')}</div>
 <h3>Приглашения и заявки</h3><div>${requestRows(ui,t)}</div><h3>Состав и роли</h3><div>${roster(ui,t,true)}</div>
 <details><summary>Журнал управления</summary>${(t.actions||[]).map(r=>`<div class="qt-req"><span>${esc(r.title)}</span><small>${esc(display(state.users[r.by]))} · ${fmt(r.at)}</small></div>`).join('')}</details></div>`,true);
 const prompts={
   'teams.leave':'Выйти из команды? Доступ к чату и внутренним публикациям будет закрыт.',
   'teams.remove':'Исключить пилота из состава?',
   'teams.transfer':'Предложить передачу владения? После подтверждения пилотом вы останетесь менеджером.',
   'teams.deletePost':'Удалить новость из ленты?',
   'teams.role':'Изменить полномочия пилота?'
 };
 if(a==='teams.accept' && state.teamRequests.find(r=>r.id===id)?.kind==='transfer')prompts[a]='Принять владение командой?';
 if(prompts[a] && !await ui.confirm(prompts[a]))return;
 let b={team,user:target,post:target};
 if(a==='teams.accept'||a==='teams.decline')b={id};
 if(a==='teams.role')b.role=t.members[target].role==='pilot'?'manager':'pilot';
 if(a==='teams.create'||a==='teams.settings'||a==='teams.post'){
   const data=new FormData(el);
   const img=async key=>data.get(key)?.size?await resize(data.get(key)):'';
   b=a==='teams.post'?{team,title:data.get('title'),body:data.get('body'),private:data.has('private'),photo:await img('photo'),race:data.get('race')}:
     {team,name:data.get('name'),tag:data.get('tag'),slogan:data.get('slogan'),open:data.has('open'),logo:await img('logo')||(data.has('clear')?'':t?.logo||'')};
 }
 const result=await ui.call(a,b);
 ui.close();
 if(a==='teams.create'||a==='teams.accept')ui.go('teams',result.id);
 else if(a==='teams.leave')ui.go('teams');
 else ui.redraw();
 const message={'teams.invite':'Приглашение отправлено','teams.apply':'Заявка отправлена','teams.transfer':'Запрошено подтверждение передачи','teams.post':'Новость опубликована','teams.settings':'Настройки сохранены'};
 if(message[a])ui.toast(message[a]);
}


export function reset(){
  draft.clear();
  pilotSession='';
  editor=null;focusId=null;viewMode='both';section=0;
}
export function shirtPreview(team,user){
  if(!team?.kit||!team.members?.[user?.id])return '';
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return makeKit({state:{users:{[user.id]:user}},esc},team).preview(user.id);
}


function competition(ui,t,write){
  const standing=ui.state.league?.find(x=>x.teamId===t.id);
  const eventList=list(ui.state.entries)
    .filter(x=>x.teamId===t.id&&ui.state.events[x.eventId]&&!ui.state.events[x.eventId].cancelled)
    .map(x=>({x,event:ui.state.events[x.eventId]}))
    .sort((a,b)=>b.event.end-a.event.end);
  return `<section class="pane qt-stack">
   <h2>Командный зачёт</h2>
   ${standing?`<div class="row"><span class="pill">${standing.score?'№ '+standing.place+' · ':''}${standing.score} очк.</span><small>Победы · ${standing.wins}　Финиши · ${standing.finishes}</small></div>`:''}
   ${eventList.length?eventList.slice(0,4).map(({x,event})=>`<button class="qt-entry" type="button" data-go="events" data-id="${event.id}"><span><b>${ui.esc(event.title)}</b><small>${event.mm} мм · ${event.hidden?'Закрытая':'Открытая'} · ${x.place?'Место '+x.place:!x.readyAt?'Нужно подтверждение':'Нет результата'}</small></span>${ui.ic('right')}</button>`).join(''):'<p class="muted">Нет доступных заявок.</p>'}
   <div class="row">${link('ranks','teams','Рейтинг и вклад пилотов')}${write?link('events','new-team','Создать командную гонку','primary'):''}</div></section>`;
}

