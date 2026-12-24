let lang = 'ru';
try { lang = JSON.parse(localStorage.getItem('fpvsim.settings.v1'))?.language; } catch {}
export const t = (ru, be, en) => lang === 'en' ? en : lang === 'be' ? be : ru;
const esc = value => String(value ?? '').replace(/[&<>"']/g, k => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[k]);
const release = 'https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/releases/latest/download/QUADRO-SIM-';
const button = (action, label, main=false) => '<button type="button" class="'+(main?'gmain':'')+'" data-bf="'+action+'">'+esc(label)+'</button>';
const help = () => button('help',t('Пошаговая инструкция','Пакрокавая інструкцыя','Step-by-step guide'));
const close = () => button('close',t('Закрыть стенд','Закрыць стэнд','Close bench'));
const check = () => button('check',t('К допуску →','Да допуску →','Preflight →'),true);
const openApp = () => button('open',t('Открыть Betaflight ↗','Адкрыць Betaflight ↗','Open Betaflight ↗'));
const repeat = () => button('retry',t('Проверить заново','Праверыць зноў','Check again'));
function steps(title, lines) {
  return '<div class="bcard"><div class="btag">'+title+'</div><div>'+lines.map(([text,detail],i)=>
    '<div class="bdetail"><span class="num">0'+(i+1)+'</span><div><div class="bone">'+text+
    '</div><div class="btwo">'+detail+'</div></div></div>').join('')+'</div></div>';
}
const headings = {
  check:t('Подготовка','Падрыхтоўка','Stand by'),
  bench:t('Стенд выключен','Стэнд выключаны','Bench off'),
  web:t('Версия для браузера','Версія для браўзера','Web version'),
  fault:t('Пуск заблокирован','Запуск заблакаваны','Start blocked'),
  starting:t('Запуск контроллера','Запуск кантролера','Starting controller'),
  link:t('Ожидаем подключения','Чакаем падключэння','Waiting for connection'),
  connected:t('Подключено','Падключана','Connected'),
  review:t('Нужна проверка','Патрэбна праверка','Awaiting review'),
  verifying:t('Проверяем запись','Правяраем запіс','Checking memory'),
  restoring:t('Восстановление','Аднаўленне','Restoring'),
  verified:t('Запись проверена','Запіс правераны','Verified'),
  restored:t('Копия восстановлена','Копія адноўлена','Restored'),
  error:t('Стенд недоступен','Стэнд недаступны','Bench unavailable'),
  closing:t('Завершаем сеанс','Завяршаем сеанс','Closing session')
};
export const heading = key => headings[key];
export const standby = t('Допуск приостановлен','Допуск прыпынены','Preflight paused');
export function structure(ctx) {
  const {s,A} = ctx;
  const mode = !A.stats.o.cam ? t('Без камеры','Без камеры','No camera') : A.hd ? 'HDZero' : 'PAL';
  return '<div class="gsplit u-over bfwrap" id="bf-stand"><div class="ggap"><div class="gbox gmap">'+
    '<div class="ghead"><div><div class="gtag">'+t('Контроллер на столе','Кантролер на стале','Controller bench')+
    (A.mm?' · '+esc(A.mm)+' '+t('мм','мм','mm'):'')+' · '+mode+'</div><h2>'+esc(s.b.name||A.model.name)+'</h2></div>'+
    '<div class="gflex" data-bf-mark></div></div><div id="gboard" inert></div>'+
    '<div class="ghead" data-bf-info></div><div class="gsep"></div><div class="bfstrip"></div></div>'+
    '<div class="ghead gbox quick"></div></div><section class="brt" aria-live="polite"></section></div>';
}
function comparison(values,changes) {
  const row = (n,v) => '<div class="delta"><b>'+esc(n)+'</b><div>'+v+'</div></div>';
  const all = (values||[]).map(x=>row(x.name, esc(x.value))).join('');
  return '<div class="bcard"><div class="btag">'+t('Сравнение с копией','Параўнанне з копіяй','Backup comparison')+
    '</div><div class="bscroll">'+(changes||[]).map(x=>row(x.name,'<span>'+esc(x.before)+' →</span> <em>'+esc(x.after)+'</em>')).join('')+
    (all?'<details><summary>'+t('Прочитанные параметры','Прачытаныя параметры','Read-back values')+'</summary>'+all+'</details>':'')+'</div></div>';
}
export function paint(host,state) {
  const {ctx,phase,build,info,url,notice,autoCopy,lock,dirty} = state;
  const {A,s} = ctx;
  const name = esc(s.b.name || A.model.name);
  const title = heading(phase);
  const partial = build?.partial;
  const done = ['verified','restored'].includes(phase);
  const wait = ['starting','verifying','restoring','closing','check'].includes(phase);
  const tone = ['link','review','error','fault'].includes(phase) ? 'hold' : phase==='web'||wait ? 'mute':'';
  const mark = lock&&!wait&&phase!=='review' ? t('● Виртуальный USB','● Віртуальны USB','● Virtual USB') : title;
  const unit = (k,v,ok=false) => '<div><label>'+k+'</label><b class="'+(ok?'ok':'')+'">'+esc(v)+'</b></div>';
  const local = t('На компьютере','На камп’ютары','On this computer');
  const server = t('На сервере','На серверы','Server');
  const noWear = t('Налёт и износ не учитываются','Налёт і знос не ўлічваюцца','No wear or flight time');
  const power = build?.cells ? esc(build.cells)+'S · '+esc(build.capacityMah)+' '+t('мА·ч','мА·г','mAh') : '';
  const battery = partial ? t('Профиль','Профіль','Profile')+' '+power : (power ? power+' / ' : '')+esc(A.stats.mass.toFixed(1))+' '+t('г','г','g');
  const profile = info?.profiles;
  const profileText = profile ? ['PID '+esc(profile.pid),'Rates '+esc(profile.rates),profile.osd?'OSD '+esc(profile.osd):'',esc(info.video)].filter(Boolean).join(' · ') : '';
  host.dataset.state = phase;
  host.querySelector('[data-bf-mark]').innerHTML = '<span class="bmark '+(tone==='hold'?'hold':lock||done?'':'off')+'">'+mark+'</span>';
  host.querySelector('[data-bf-info]').innerHTML = '<div class="bpart"><strong>'+esc(A.stats.o.fc?.name||'FC')+'</strong> / '+
    (profileText||name)+'</div><div class="bpart">'+(lock ? noWear : battery)+'</div>';
  host.querySelector('.bfstrip').innerHTML = unit(t('Прошивка','Прашыўка','Firmware'),info?.firmware?'BTFL '+info.firmware:phase==='web'?server:'Betaflight SITL')+
    unit(t('Моторы','Матoры','Motors'),lock?t('Заблокированы','Заблакаваны','Locked'):t('Выключены','Выключаны','Off'),true)+
    unit(t('Настройки','Налады','Settings'),phase==='web'?server:done?t('Проверены','Правераны','Verified'):lock?t('На стенде','На стэндзе','On bench'):local,done);
  let subtitle=title, description='', buttons='', extra='', note='', quick='', quickAction=help(), tag=title;
  if (phase==='web') {
    subtitle=t('Откройте клиент QUADRO','Адкрыйце кліент QUADRO','Open QUADRO Desktop');
    description=t('Настройка платы доступна в приложении на вашем компьютере. В браузере можно продолжить сборку и летать с настройками сервера.',
      'Налады платы даступныя ў праграме на камп’ютары. У браўзеры можна працягваць зборку і лётаць з наладамі сервера.',
      'Tune the board in the desktop app. You can still build and fly with server settings in the browser.');
    const download=(file,label)=>'<a href="'+release+file+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
    buttons=download('arm64.dmg',t('Скачать для','Спампаваць для','Download for')+' macOS · ARM64')+download('Setup-x64.exe','Windows · x64');
    extra=steps(t('После установки','Пасля ўстаноўкі','After installing'),[
      [t('Выберите борт','Выберыце борт','Select your build'),t('Локальные сборки могут отличаться.','Лакальныя зборкі могуць адрознівацца.','Local builds may differ.')],
      [t('Ангар PRO','Ангар PRO','Hangar PRO')+' → Betaflight',t('Настройте плату и проверьте запись.','Наладзьце плату і праверце запіс.','Tune your board and verify the settings.')],
      [t('Летайте в клиенте','Лётайце ў кліенце','Fly in the app'),t('Память платы хранится локально.','Памяць платы захоўваецца лакальна.','Controller settings are local.')],
    ]);
    note=t('Вход в профиль не переносит настройки прошивки между сайтом и приложением.','Уваход у профіль не пераносіць налады прашыўкі з сайта ў праграму.','Signing in does not sync firmware settings between web and desktop.');
    quick=t('Можно продолжить в браузере.','Можна працягваць у браўзеры.','You can continue in the browser.');
    quickAction=check();
  } else if (phase==='fault') {
    const {fault,reason}=build;
    subtitle=({
      missing:t('Установите контроллер','Усталюйце кантролер','Install the flight controller'),
      solder:t('Проверьте пайку','Праверце пайку','Check solder joints'),
      sample:t('Открыта учебная копия','Адкрыта вучэбная копія','Training copy selected'),
      diagnostics:t('Проверьте монтаж','Праверце мантаж','Check your assembly')
    })[fault];
    description=esc(reason)||t('Для виртуального USB нужен личный борт с исправным полётным контроллером.','Для віртуальнага USB патрэбны свой борт са спраўным кантролерам.','Virtual USB requires your own build with a working flight controller.');
    buttons=({
      solder:button('solder',t('К пайке →','Да пайкі →','Soldering →'),true),
      missing:button('workshop',t('В мастерскую →','У майстэрню →','Workshop →'),true),
      sample:button('personal',t('К своему борту','Да свайго борта','My build'),true),
      diagnostics:button('diagnostics',t('К диагностике →','Да дыягностыкі →','Diagnostics →'),true),
    })[fault]+repeat();
    quick=t('После исправления вернитесь к этой вкладке.','Пасля выпраўлення вярніцеся сюды.','Return to this tab after repairs.');
    quickAction=button('diagnostics',t('Диагностика','Дыягностыка','Diagnostics'));
  } else if (phase==='error') {
    subtitle=info.unsaved?t('Запись не подтверждена','Запіс не пацверджаны','Write not verified'):title;
    description=esc(state.error);
    buttons=repeat()+help();
    quick=t('Проверьте подключение и повторите настройку.','Праверце злучэнне і паўтарыце наладку.','Check the connection and try again.');
    quickAction=button('diagnostics',t('Диагностика','Дыягностыка','Diagnostics'));
  } else if (phase==='bench') {
    tag=partial?t('Только плата','Толькі плата','Board only'):t('Сборка готова','Зборка гатовая','Build ready');
    subtitle=t('Настроить '+name+' на столе','Наладзіць '+name+' на стале','Tune '+name+' on the bench');
    description=t('Запустим контроллер этой сборки и создадим резервную копию. Подключитесь в Betaflight App через браузер.','Запусцім кантролер зборкі і створым рэзервовую копію. Адкрыйце Betaflight App у браўзеры.','Start this controller and back up its settings. Connect through Betaflight App in your browser.');
    buttons=button('start',t('Запустить стенд','Запусціць стэнд','Start bench'),true)+help();
    extra=steps(t('В конфигураторе','У канфігуратары','In Betaflight App'),[
      [t('Рейты','Рэйты','Rates'),t('Скорость вращения и отклик стиков по трём осям.','Хуткасць кручэння і водгук стыкаў па трох восях.','Rotation speed and stick response on three axes.')],
      [t('PID и фильтры','PID і фільтры','PID and filters'),t('Реакция на отклонения и фильтрация вибраций.','Рэакцыя на адхіленні і фільтрацыя вібрацый.','Response to deviations and vibration filtering.')],
      [t('Экран OSD','Экран OSD','OSD'),t('Расположение элементов телеметрии.','Размяшчэнне элементаў тэлеметрыі.','Position telemetry elements.')],
    ]);
    note=partial?t('Виртуальный USB доступен без допуска. Профиль АКБ и видео','Віртуальны USB даступны без допуску. Профіль АКБ і відэа','Virtual USB only. Battery and video profile')+
      ' · '+power+' / '+(build.hd?'HD':'PAL')+'. '+t('При замене АКБ или видео возможен другой профиль.','Пасля змены АКБ або відэа магчымы іншы профіль.','Changing battery or video may select a different profile.'):
      t('Первый вылет? Можно оставить текущие настройки и перейти к допуску.','Першы вылет? Можна пакінуць бягучыя налады і перайсці да допуску.','First flight? Keep your current settings and go to preflight.');
    quick=local+' · '+t('У каждой сборки свой профиль.','У кожнай зборкі свой профіль.','Each build has a separate profile.');
    quickAction=check();
  } else if (phase==='link'||phase==='review') {
    const review=phase==='review';
    subtitle=review?t('Проверить запись в ','Праверыць запіс у ','Verify settings in ')+name:t('Подключить ','Падключыць ','Connect ')+name;
    description=review?t('После отключения перезапустим контроллер и сравним настройки с резервной копией.','Пасля адключэння перазапусцім кантролер і параўнаем налады з копіяй.','Restart the controller and compare saved values with the backup.'):
      t('Откройте приложение или вставьте весь адрес в поле «Порт» при ручном подключении.','Адкрыйце праграму або ўстаўце ўвесь адрас у поле «Порт» пры ручным падключэнні.','Open the app or paste this entire address into Port for a manual connection.');
    const link='<div class="bfaddr"><input class="bad" readonly aria-label="Betaflight WebSocket" value="'+esc(url)+'">'+button('copy',t('Скопировать адрес','Скапіяваць адрас','Copy address'))+
      '</div><label class="bf-auto"><input type="checkbox" data-bf-auto '+(autoCopy?'checked':'')+'> '+
      t('Копировать при открытии Betaflight','Капіяваць пры адкрыцці Betaflight','Copy when opening Betaflight')+'</label>';
    description+=review?'<details><summary>'+t('Ручное подключение','Ручное падключэнне','Manual connection')+'</summary>'+link+'</details>':link;
    buttons=review?button('verify',t('Проверить запись','Праверыць запіс','Verify settings'),true)+openApp():openApp()+help();
    if (!review && info.transfer) {
      extra='<div class="bcard"><div class="btag">'+t('Прежняя конфигурация','Папярэдняя канфігурацыя','Previous hardware')+'</div>'+
        '<div class="bdesc">'+esc(info.transfer.from)+' → '+power+' · '+(build.hd?'HD':'PAL')+'<br>'+
        esc(info.transfer.changed.join(' · '))+'</div><div class="bactions">'+button('transfer',t('Перенести настройки…','Перанесці налады…','Transfer settings…'))+'</div></div>';
    }
    note=review?t('Забыли сохранить? Подключитесь снова до перезапуска платы.','Забылі захаваць? Падключыцеся зноў да перазапуску платы.','Forgot to save? Reconnect before restarting the board.'):
      t('127.0.0.1 — этот компьютер. Оставьте ангар открытым. По запросу браузера разрешите app.betaflight.com доступ к локальной сети.','127.0.0.1 — гэты камп’ютар. Пакіньце ангар адкрытым. Калі браўзер папросіць, дазвольце app.betaflight.com доступ да лакальнай сеткі.','127.0.0.1 means this computer. Keep this page open. If prompted, allow app.betaflight.com to access your local network.');
    quick=t('Сеанс закреплён за сборкой','Сеанс замацаваны за зборкай','Session locked to build')+' · '+name;
    quickAction=close();
  } else if (phase==='connected') {
    subtitle=name+' · Betaflight App';
    description=t('Контроллер отвечает. Сохраните изменения в Betaflight и отключитесь для проверки.','Кантролер адказвае. Захавайце налады ў Betaflight і адключыцеся для праверкі.','Controller responding. Save changes in Betaflight and disconnect for verification.');
    buttons=help()+close();
    extra=steps(t('Как завершить настройку','Як завяршыць наладку','Finish tuning'),[
      [t('Сохранить','Захаваць','Save'),t('Дождитесь записи и возможной перезагрузки платы.','Дачакайцеся запісу і перазапуску платы.','Wait for the write and any board restart.')],
      [t('Отключиться','Адключыцца','Disconnect'),t('Вернитесь в ангар.','Вярніцеся ў ангар.','Return to the hangar.')],
      [t('Проверить запись','Праверыць запіс','Verify settings'),t('Сравним параметры после перезапуска.','Параўнаем налады пасля перазапуску.','Compare settings after restart.')],
    ]);
    quick=profileText;
    note=dirty?t('Получены команды записи. Изменения ещё не проверены.','Атрыманы каманды запісу. Змены яшчэ не правераны.','Received write commands. Changes are not verified yet.'):noWear;
  } else if (done) {
    const changed=info.changes?.length||0;
    subtitle=phase==='restored'?title:changed?t('Настройки подтверждены','Налады пацверджаны','Settings verified'):t('Изменений не найдено','Змен не знойдзена','No changes detected');
    description=name+' · '+profileText+'<br>'+t('Изменено параметров','Зменена параметраў','Changed values')+' · '+changed;
    buttons=check()+button('again',t('Настроить ещё','Наладзіць яшчэ','Tune again'));
    extra=comparison(info.values,info.changes);
    note=t('Проверка памяти не оценивает устойчивость в полёте. Пройдите допуск с этой сборкой.','Праверка памяці не ацэньвае ўстойлівасць у палёце. Прайдзіце допуск гэтай зборкі.','Read-back does not assess flight stability. Check this build before flight.');
    quick=t('Резервная копия доступна до выхода из сеанса.','Копія даступная да выхаду з сеанса.','The backup is available until you leave the session.');
    quickAction=phase==='verified'&&info.backup ? button('restore',t('Восстановить…','Аднавіць…','Restore…')):help();
  } else {
    description=wait?name:'';
    quick=noWear;
    quickAction=phase==='starting'?close():help();
  }
  host.querySelector('.quick').innerHTML='<div><b>'+name+'</b><small>'+quick+'</small></div>'+quickAction;
  host.querySelector('.brt').innerHTML='<div class="bcard main"><div class="btag">Betaflight SITL <span class="bchip '+tone+'">● '+tag+'</span></div>'+
    '<div class="btit">'+subtitle+'</div><div class="bdesc">'+description+'</div><div class="bactions">'+buttons+'</div>'+
    '<div role="status" data-bf-notice>'+esc(notice)+'</div></div>'+extra+(note?'<div class="bfoot"><div>'+note+'</div></div>':'');
}
