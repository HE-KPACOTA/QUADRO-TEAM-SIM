import {createRequire} from 'node:module';
import {desktop,probe} from './profile-probe.mjs';
const require=createRequire(import.meta.url);
const errors={
  localConfig:'Проверьте привязку игры к Node.js, повторите install.mjs apply.',
  localFailed:'Запустите npm run social:doctor и проверьте работоспособность служб.',
  localBusy:'Проверьте прежний сервер и занятые порты. Не останавливайте чужие процессы.',
  localDb:'Проверьте social:doctor и миграцию 002.',
  localTimeout:'Сервер не успел запуститься. Проверьте social:doctor.',
  localOrigin:'Проверьте адрес сервера и порт игры.'
};
async function main(){
  const target=desktop();
  const cmd=process.argv[2]||'check';
  console.log('Адрес клиента · '+target.origin+'/');
  if(cmd==='check')return probe(target.origin);
  if(cmd!=='smoke')throw Error('Укажите check или smoke.');
  const local=require('../../desktop-mac/app/local-server.cjs').launcher();
  try {
    const mode=await local.prepare(target.origin+'/');
    if(mode==='guest')throw Error('Запущена версия для гостей. Завершите dev:offline и повторите проверку.');
    if(mode==='owned')console.log('Проверяется автозапуск из приложения.');
    if(mode==='shared')console.log('Подключение к уже запущенному серверу. Холодный запуск не проверялся.');
    await probe(target.origin);
  } finally {await local.stop();}
  console.log('OK · проверка клиента завершена. Внешние службы не остановлены.');
}
main().catch(e=>{console.error(errors[e.message]||e.message);process.exitCode=1;});
