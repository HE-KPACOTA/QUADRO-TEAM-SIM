import {randomUUID} from 'node:crypto';
// Only these application errors carry a message intended for the pilot.
export class Rejection extends Error {
  constructor(message,status=400) { super(message); this.status=status; }
}
export function assert(test,msg='Проверьте введённые данные.',status=400) {
  if(!test) throw new Rejection(msg,status);
}
export function str(value,maxLength=80,minLength=1) {
  assert(typeof value==='string','Ожидается текстовое поле.');
  const t=value.trim().normalize('NFC');
  assert(t.length>=minLength && t.length<=maxLength && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(t),
    'Проверьте текст. Допустимо символов от '+minLength+' до '+maxLength+'.');
  return t;
}
export function blocked(s,a,b) {
  return !!a && !!b && !!(s.blocks?.[a+':'+b]||s.blocks?.[b+':'+a]);
}
export function friends(s,a,b) {
  return !!a && !!b && s.friends?.[[a,b].sort().join(':')]?.accepted===true && !blocked(s,a,b);
}
export function notice(s,userId,text,page='home',id='') {
  if (!s.users[userId]) return;
  const list=((s.notices??={})[userId]??=[]);
  list.unshift({key:randomUUID(),text:String(text).slice(0,320),page,id,at:Date.now(),read:false});
  if(list.length>100) list.length=100;
}
export function image(value) {
  if(value==='' || value==null) return '';
  const msg='Выберите изображение PNG, JPEG или WebP до 250 КБ.';
  assert(typeof value==='string' && value.length<=250*1024,msg);
  const match=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  assert(match,msg);
  const b=Buffer.from(match[2],'base64');
  assert(b.length>=16 && (match[1]==='jpeg'?b[0]===255&&b[1]===216&&b[2]===255:
    match[1]==='png'?b.subarray(0,8).toString('hex')==='89504e470d0a1a0a':
    b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP'),msg);
  return value;
}
