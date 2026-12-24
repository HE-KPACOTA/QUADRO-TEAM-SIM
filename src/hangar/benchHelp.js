// Local, annotated captures of Betaflight App 2026.12.2. No remote frames or live URLs in images.
const pictures = import.meta.glob('./bf-guide/*.png', { eager:true, query:'?url', import:'default' });
const steps = [
  ['gear', [0,595,480,300], [[121,809,43,37],[13,667,292,30]],
    ['Откройте настройки','Адкрыйце налады','Open settings'],
    ['Оставьте стенд открытым. На этом же компьютере откройте app.betaflight.com в Chrome или Edge. Внизу слева нажмите шестерёнку, затем «Настройки».',
     'Пакіньце стэнд адкрытым. На гэтым камп’ютары адкрыйце app.betaflight.com у Chrome ці Edge. Злева ўнізе націсніце шасцярэньку і «Налады».',
     'Keep the bench running. Open app.betaflight.com in Chrome or Edge on this computer. Click the gear at the bottom left, then Settings.']],
  ['manual3',[238,11,940,588],[[302,125,287,36],[302,256,378,35]],
    ['Включите ручное подключение','Уключыце ручное падключэнне','Enable manual connection'],
    ['Включите «Режим эксперта», затем «Включить режим ручного подключения». Закройте настройки приложения.',
     'Уключыце рэжым эксперта, потым рэжым ручнога падключэння. Закрыйце налады.',
     'Enable Expert Mode, then Enable manual connection mode. Close the settings panel.']],
  ['select',[0,0,510,319],[[202,87,38,34],[9,162,326,35]],
    ['Выберите ручной ввод','Выберыце ручны ўвод','Choose Manual Selection'],
    ['Откройте стрелку рядом с зелёной кнопкой. Выберите «Выбрать вручную». Готовая закладка Betaflight SITL может вести на другой порт.',
     'Націсніце стрэлку каля зялёнай кнопкі, потым «Выбраць уручную». Закладка Betaflight SITL можа мець іншы порт.',
     'Click the arrow beside the green button, then Manual Selection. The preset SITL bookmark may use a different port.']],
  ['port',[346,202,750,469],[[481,392,478,41],[551,603,128,41]],
    ['Вставьте адрес в «Порт»','Устаўце адрас у «Порт»','Paste into Port'],
    ['Вставьте всю строку ws:// из ангара (⌘V или Ctrl+V). Номер на снимке — пример. Поле «Имя» оставьте пустым. Нажмите «Подключиться». Если браузер спросит, разрешите app.betaflight.com доступ к локальной сети.',
     'Устаўце ўвесь адрас ws:// з ангара (⌘V ці Ctrl+V). Нумар на здымку — прыклад. Пакіньце «Імя» пустым. Націсніце «Падключыцца». На запыт браўзера дазвольце app.betaflight.com доступ да лакальнай сеткі.',
     'Paste your full ws:// address (⌘V or Ctrl+V). The pictured port is an example. Leave Name empty and click Connect. If prompted, allow app.betaflight.com to access your local network.']],
  ['connected',[0,0,1440,900],[[11,86,227,36],[939,618,474,216]],
    ['Проверьте плату SITL','Праверце плату SITL','Check the SITL board'],
    ['Убедитесь, что кнопка сменилась на «Отключиться». В разделе «Система» должна быть указана плата SITL. Сборку выбирают в ангаре.',
     'Праверце, што з’явілася кнопка «Адключыцца». У раздзеле «Сістэма» павінна быць плата SITL. Зборку выбіраюць у ангары.',
     'Look for Disconnect and the SITL board in System. Your build is selected in the hangar.']],
  ['pid',[0,0,1440,900],[[13,348,221,35],[278,125,621,44],[1328,821,102,43],[13,87,224,35]],
    ['Сохраните и отключитесь','Захавайце і адключыцеся','Save and disconnect'],
    ['В «PID настройки» выберите профиль, настройте PID, рейты и фильтры. Сохраните изменения. Дождитесь записи, отключитесь и вернитесь к кнопке «Проверить запись» в ангаре.',
     'Выберыце профіль у наладах PID, задайце PID, рэйты і фільтры. Захавайце, дачакайцеся запісу, адключыцеся і праверце запіс у ангары.',
     'In PID Tuning choose the right PID and rates profiles and adjust filters. Save, wait for the write to finish, disconnect and verify the settings in the hangar.']],
];

export function showBenchHelp(win = window, url = '') {
  const d = win.document;
  if (d.getElementById('quadro-bench-guide')) return;
  let lang = 0;
  try {
    const locale = JSON.parse(win.localStorage.getItem('fpvsim.settings.v1') || '{}').language || d.documentElement.lang;
    lang = Math.max(0, ['ru','be','en'].indexOf(locale));
  } catch {}
  const t = (...v) => v[lang];
  const modal = d.createElement('dialog');
  modal.id = 'quadro-bench-guide';
  modal.setAttribute('aria-label','Betaflight App');
  modal.style.cssText = 'background:#fff;color:#152239;border:none;padding:0;border-radius:15px;width:min(940px,95vw);max-height:96dvh;overflow:auto;box-shadow:0 12px 70px #0007;margin:auto;';
  const shadow = d.createElement('div');
  modal.append(shadow);
  const el = shadow.attachShadow({mode:'open'});
  el.innerHTML = `<style>
    :host{display:block;font:14px/1.48 Inter,system-ui,sans-serif;color:#142238;padding:18px}
    .row{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap}
    small{font-weight:bold;letter-spacing:1px;color:#51627a}h2{font-size:21px;line-height:1.2;margin:5px 0}
    p{margin:9px 0 15px}button{font:inherit;font-weight:650;color:#142238;background:white;border:1px solid #c8d3df;
      border-radius:8px;cursor:pointer;padding:9px 14px}button:disabled{opacity:.42;cursor:default}
    button:focus-visible,button:hover{outline:2px solid #f53852;outline-offset:1px}
    .next{color:white;background:#e30930;border-color:#e30930}
    .capture{width:min(100%, 79vh);margin:0 auto 15px;aspect-ratio:1.6;overflow:hidden;position:relative;
      display:block;border:1px solid #b9c9dd;border-radius:7px;cursor:zoom-in;box-sizing:border-box}
    .capture img{position:absolute;height:auto;max-width:none;display:block}
    .capture i{position:absolute;border:2px solid #e30930;box-shadow:0 0 0 2px #fff;border-radius:4px;box-sizing:border-box}
    .capture b{position:absolute;background:#d91035;color:white;border:1px solid white;
      font:700 12px/20px system-ui;text-align:center;border-radius:14px;width:20px;top:50%;transform:translateY(-50%)}
    .port{padding:9px 13px;background:#edf3fa;border-radius:8px;display:flex;align-items:center;flex-wrap:wrap;gap:9px}
    input{border:0;color:#153051;font:600 14px monospace;background:none;max-width:230px;width:100%}
    .bottom{display:flex;gap:8px;margin-left:auto}
    .wrap{overflow:auto;max-height:62vh}
    .wrap.big .capture{width:max(1024px,140%);cursor:zoom-out}
    @media(max-width:600px){:host{padding:12px}.capture b{width:13px;font:700 9px/13px system-ui}h2{font-size:17px}}
    </style>
    <div class="row"><small></small><button class="close">✕</button></div><h2></h2><p></p>
    <div class="wrap"><div class="capture" tabindex="0" role="button"><img></div></div>
    <div class="row"><div class="port"><input readonly><button class="copy"></button></div>
    <div class="bottom"><button class="prev"></button><button class="next"></button></div></div>`;
  const q = key => el.querySelector(key);
  let page = 0;
  const close = () => modal.close();
  const go = step => {
    if (step === steps.length) return close();
    page = Math.max(0,step);
    const [image,[x,y,w,h],boxes,head,body] = steps[page];
    q('small').textContent = 'BETAFLIGHT APP   /   ' + (page + 1) + ' • ' + steps.length;
    q('h2').textContent = head[lang];
    q('p').textContent = body[lang];
    q('.wrap').classList.remove('big');
    q('.wrap').scrollTo(0,0);
    q('img').src = pictures['./bf-guide/bf' + image + '.png'];
    q('img').alt = head[lang];
    q('img').style.cssText = 'width:'+144000/w+'%;left:'+(-x*100/w)+'%;top:'+(-y*100/h)+'%';
    el.querySelectorAll('i').forEach(n => n.remove());
    boxes.forEach(([a,b,c,e],i) => {
      const box = d.createElement('i'), num = d.createElement('b');
      box.style.cssText = 'left:'+(a-x)*100/w+'%;top:'+(b-y)*100/h+'%;width:'+c*100/w+'%;height:'+e*100/h+'%';
      num.style[a-x<w*.1?'left':'right']='calc(100% + 4px)';
      num.textContent = i+1;
      box.append(num);
      q('.capture').append(box);
    });
    q('.prev').disabled = page===0;
    q('.next').textContent = page===steps.length-1?t('К борту','Да борта','Back to drone'):t('Далее →','Далей →','Next →');
  };
  q('.capture').setAttribute('aria-label',t('Масштаб','Маштаб','Zoom'));
  q('.capture').onclick = () => q('.wrap').classList.toggle('big');
  q('.capture').onkeydown = event => {
    if (['Enter',' '].includes(event.key)) {event.preventDefault();q('.capture').click();}
  };
  q('.prev').textContent=t('← Назад','← Назад','← Back');
  q('.prev').onclick=()=>go(page-1);
  q('.next').onclick=()=>go(page+1);
  q('.close').onclick=close;
  q('.close').setAttribute('aria-label',t('Закрыть','Закрыць','Close'));
  q('.copy').textContent=t('Скопировать','Скапіяваць','Copy');
  q('input').setAttribute('aria-label',t('Адрес','Адрас','Address'));
  if (!/^ws:\/\/127\.0\.0\.1:\d{1,5}$/.test(url)) q('.port').style.display='none';
  else {
    q('input').value=url;
    q('.copy').onclick=async()=>{
      try {
        if (win.quadroBench) {
          if (!await win.quadroBench.copy(url)) throw Error('Clipboard');
        } else await win.navigator.clipboard.writeText(url);
        q('.copy').textContent=t('Готово','Гатова','Copied');
      } catch {
        q('input').select();q('.copy').textContent='⌘C / Ctrl+C';
      }
    };
  }
  modal.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();close();}
    if(e.key==='ArrowRight')go(Math.min(steps.length-1,page+1));
    if(e.key==='ArrowLeft')go(page-1);
  });
  modal.addEventListener('close',()=>modal.remove(),{once:true});
  d.body.append(modal);
  go(0);
  modal.showModal();
}
if (typeof window !== 'undefined') window.quadroBenchHelp=showBenchHelp;
