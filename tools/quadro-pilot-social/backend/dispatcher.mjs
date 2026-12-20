import {assert, Rejection, str, image, blocked} from './common.mjs';
import * as teams from './teams.mjs';
import * as projects from './projects.mjs';
import * as chat from './chat.mjs';
import * as events from './events.mjs';
import * as logs from './logs.mjs';

const modules={projects,teams,events,logs,chat};
function pilotAction({s,me,uid},cmd,b) {
  switch(cmd){
    case 'profile.update': {
      const name=str(b.name,32,1);
      const number=String(b.number);
      assert(/^\d{1,2}$/.test(number),'Номер должен состоять из одной или двух цифр.');
      assert(['ru','be','en'].includes(b.lang),'Выберите язык.');
      const [face,banner]=[Number(b.face),Number(b.banner)];
      assert([face,banner].every(n=>Number.isInteger(n)&&n>=0&&n<8),'Выберите оформление.');
      const fy=Number(b.fy);
      assert(Number.isInteger(fy)&&fy>=0&&fy<=100,'Проверьте положение обложки.');
      Object.assign(me,{name,number:number.padStart(2,'0'),lang:b.lang,bio:str(b.bio||'',160,0),face,banner,fy,
        avatar:image(b.avatar||''),cover:image(b.cover||'')});
      break;
    }
    case 'profile.privacy': {
      assert(['all','friends','none'].includes(b.messages),'Выберите отправителей сообщений.');
      me.privacy={messages:b.messages,stats:b.stats===true,discover:b.discover===true};
      break;
    }
    case 'profile.favorite': {
      const p=Object.hasOwn(s.projects,b.id)?s.projects[b.id]:null;
      assert(b.id===''|| (p && p.owner===uid && p.kind==='drone')||
        (typeof b.id==='string' && /^stock-(moth26|type-r|pyro|vader|solovey|void)$/.test(b.id)),'Выберите свою сборку.');
      me.favorite=b.id;
      break;
    }
    case 'profile.read':
      for(const row of s.notices[uid]||[]) if(!b.key||b.key===row.key) row.read=true;
      break;
    default: throw new Rejection('Неизвестная команда профиля.');
  }
  return {ok:true};
}
export function publicPilot(s,u,viewer) {
  const {id,handle,name,number,activeTeam,face=0,banner=0,fy=50,avatar,cover,bio}=u;
  const p=s.projects[u.favorite];
  const minimal={id,handle,name,number,face,avatar,privacy:{discover:u.privacy?.discover!==false,stats:u.privacy?.stats===true}};
  if(viewer!==id&&blocked(s,id,viewer)) return {...minimal,avatar:'',privacy:{discover:false,stats:false}};
  return {...minimal,activeTeam,banner,fy,cover,bio,
    favorite:p?.visibility==='private'?'':u.favorite};
}
export async function invoke(ctx,cmd,b={}) {
  const {s,uid,me}=ctx;
  let result=null;
  if(cmd!=='state' && cmd!=='init') {
    assert(me&&uid,'Войдите в профиль.');
    assert(typeof cmd==='string'&&b&&typeof b==='object'&&!Array.isArray(b),'Неверный запрос.');
    const [scope]=cmd.split('.');
    assert(scope==='profile'||Object.hasOwn(modules,scope),'Неизвестный раздел.');
    result=scope==='profile'?pilotAction(ctx,cmd,b):await modules[scope].act(ctx,cmd,b);
  }
  if(cmd==='logs.record')return {result};
  const state={me:me||null,users:Object.fromEntries(Object.values(s.users).map(u=>[u.id,publicPilot(s,u,uid)])),
    notices:uid?s.notices[uid]||[]:[],serverTime:ctx.now};
  for(const module of Object.values(modules)) Object.assign(state,await module.view(ctx));
  return {state,result};
}
