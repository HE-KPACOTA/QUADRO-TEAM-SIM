// Plain text only. Fields are suggestions for a human to confirm, not a second catalog.
// Leave absent or conflicting values empty, and never fetch anything from pasted text.
export function parseSpec(text,kind='fc'){
 if(typeof text!=='string')return {};
 const source=text.slice(0,48000).normalize('NFKC').replace(/\r\n?/g,'\n')
  .replace(/[–—−‑‐]/g,'-').replace(/(\d),(?=\d)/g,'$1.')
  .replace(/[^\S\n]+/g,' ').replace(/^[ |•*–-]+|[ |]+$/gm,'')
  .replace(/ *\|+ */g,' ').replace(/ *[;•] */g,'\n')
  .replace(/, +(?=\d|stm32|icm|imu|gyro|mcu|target|brand|model|uarts?|bec|led|size|weight|mount|installation|input|dimension|габариты|размеры|вес|масса|крепление|питание|гироскоп)/ig,'\n')
  .replace(/ +(?=(?:size|weight|mounting|installation hole|input voltage|dimension|uarts|габариты|размеры|вес|масса|крепление)\s*[:=])/ig,'\n')
  .replace(/\n+/g,'\n');
 const lines=source.split('\n').slice(0,650).map(x=>x.slice(0,900).trim()).filter(Boolean);
 const result={}, ambiguous=new Set();
 function offer(key,val,max=10000){
  if(ambiguous.has(key))return;
  if(typeof val==='string')val=val.trim().replace(/\s*[,.;]$/,'').slice(0,90);
  if(!val||(typeof val==='number'&&(!Number.isFinite(val)||val<0||val>max)))return;
  if(key in result&&String(val).toUpperCase()!==String(result[key]).toUpperCase()){
   ambiguous.add(key);delete result[key];
  }else result[key]=val;
 }
 const makers=/^(T-?MOTOR(?:\s?HOBBY)?|Speedy\s?Bee|BETAFPV|Foxeer|iFlight|HDZero|Happymodel|Gemfan|HQProp|Tattu|AxisFlying|Diatone|RadioMaster|Flywoo|GEPRC|HGLRC|Holybro|Matek(?:sys)?|RunCam|EMAX|Caddx|GNB|Hobbywing|FlyFishRC|Aikon)\s+(.+)$/i;
 const product=/^(?:product (?:name|model)|model(?: name)?|название(?: модели)?|наименование|модель)(?=\s|[:=])/i;
 const brand=/^(?:brand|manufacturer|бренд|производитель|марка)(?=\s|[:=])/i;
 const mount=/(?:mount(?:ing)?(?: hole| pattern| size| distance| spacing)?|installation holes?|bolt pattern|hole spacing|монтажн[а-яё]* (?:отверст|размер|схем)|крепл|межосев|посадочн|расстояние между отверст)/i;
 const size=/(?:\b(?:sizes?|dimensions?|board measur\w*)\b|размер|габарит)/i;
 const weight=/(?:\b(?:weight|mass)\b|(?:^|[^а-яё])(?:вес|масса)(?=\s|[:=,.(]|$))/i;
 const splitLabel=/^(?:brand|manufacturer|модель|model|product name|model name|бренд|производитель|название|наименование|MCU|processor|чип|процессор|гироскоп|gyro(?:scope)?|IMU(?:\s*\(gyro\))?|BEC|5\s*[vв] output|uarts?|(?:serial )?ports?|(?:firmware )?target(?: name)?|unified target|таргет|LED (?:strip|pad)|power input|input voltage|питание|напряжение|mount(?:ing)?(?: holes?| size| pattern)?|installation holes?|крепление|габариты|размеры?|dimensions?|size|weight|вес|масса|KV|wireless|capacity|ёмкость|wheelbase|continuous current)\s*[:=]?$/i;
 const num='(\\d{1,5}(?:\\.\\d{1,4})?)',unit='(?:mm|мм)',sep='\\s*[xхXХ×*✕]\\s*';
 const axis=num+'\\s*(?:'+unit+'\\s*)?(?:[(\\[]?([LWHДШВ])(?:[)\\]]|(?=\\s|$|'+unit+'))\\s*)?';
 const dims=new RegExp(axis+sep+axis+'(?:'+sep+axis+')?','i');
 const board=kind==='fc'||kind==='esc'||kind==='aio';
 const title=lines[0]?.match(makers);
 let named=false;
 for(let i=0;i<lines.length;i++){
  let line=lines[i];
  if(splitLabel.test(line)&&lines[i+1]&&!splitLabel.test(lines[i+1]))line+=' '+lines[++i];
  if(/^(?:https?:\/\/|www\.)/i.test(line))continue;
  const valueAfter=label=>line.replace(label,'').replace(/^[\s:=]+/,'').split(/[;•]/)[0].trim();
  if(brand.test(line))offer('brand',valueAfter(brand));
  if(!/(?:packaging|shipping|gross weight|package size|брутто|упаков)/i.test(line)){
   const plug=line.match(/^(?:battery |main |power |discharge |силовой )?(?:connector(?: type)?|plug(?: type)?|разъ[её]м)\s*[:=]?\s*(XT[ -]?(?:30|60|90)(?:U|H|E|F|M)*|BT2\.0|A30|PH2\.0)\b/i);
   if(plug&&['bat','esc'].includes(kind))offer('plug',plug[1].toUpperCase());
   if(kind==='cam'||kind==='vtx'){
    const m=line.match(/^(?:video system|system|видеосистема|видеосвязь|тип видео)\s*[:=]?\s*(analog(?:ue)?|аналог[а-яё]*|hdzero)(?=$|\s|[,.;])/i);
    if(m)offer('system',/hdzero/i.test(m[1])?'HDZero':'Analog');
    const link=line.match(/^(?:video connector|camera connector|интерфейс камеры|видеовход)\s*[:=]\s*([a-z0-9 ._-]{2,28})$/i);
    if(link)offer('plug',link[1]);
    const power=line.match(/(?:input voltage|power input|питание|напряжение питания)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*[VВ]?\s*(?:-|~|до|to)\s*(\d+(?:\.\d+)?)\s*[VВ](?![a-zа-я])/i);
    if(power&&+power[1]<=+power[2]){offer('voltageMin',+power[1],80);offer('voltageMax',+power[2],80)}
   }
   if(['prop','motor'].includes(kind)){
    const shaft=line.match(/(?:shaft(?: diameter| size)?|hub hole|center hole|диаметр вала|отверстие под вал|посадочный диаметр)\s*[:=]?\s*[φΦØø]?\s*(\d+(?:\.\d+)?)\s*(?:mm|мм)/i);
    if(shaft)offer('shaft',+shaft[1],35);
   }
  }
  if(product.test(line)){
   const txt=valueAfter(product),m=txt.match(makers);
   if(m)offer('brand',m[1]);
   offer('name',m?m[2]:txt);
   if(txt)named=true;
  }
  if(board){
   let m=line.match(/(?:MCU|процессор|микроконтроллер|чип|CPU)\s*[:=]?\s*(?:ST\s+)?((?:STM32|AT32|GD32|APM32)[-\w]+|[FH][47]\d{2}\w*)/i)
    ||line.match(/\b((?:STM32|AT32|GD32|APM32)[FHGA]\d{3}[a-z0-9]*)\b/i);
   if(m)offer('chip',m[1]);
   m=line.match(/\b((?:ICM|BMI|MPU|LSM|ISM|QMI|BMA|BOSCH-?BMI)[- ]?\d{3,6}(?:-?[A-Z]{1,4}\d*)?)(?!\w)/i);
   if(m)offer('gyro',m[1]);
   m=line.match(/(?:unified target|(?:betaflight |firmware |BF )?target(?: name)?|таргет(?: прошивки)?)\s*[:=]?\s*([a-z0-9_][a-z0-9_.-]{2,55})/i);
   if(m)offer('target',m[1]);
   m=line.match(/(?:^|\s)(?:UAR[TТ]s?|UART ports?|количество UART)\s+(?:[:=x×*]\s*)?(\d{1,2})(?!\d)/i)
    ||line.match(/\bUARTs?\s*[:=x×*]\s*(\d{1,2})(?!\d)/i)
    ||line.match(/\b(\d{1,2})\s*(?:[x×*]\s*)?UARTs?\b/i);
   if(m)offer('uart',+m[1],32);
   m=line.match(/(?:^|[^\d.])5(?:\.0)?\s*[vв]\s*(?:(?:out(?:put)?|BEC|выход)\s*)?[:@,=/()\s-]*(\d+(?:\.\d+)?)\s*(m|м)?[aа](?![a-zа-я])/i)
    ||line.match(/^5(?:\.0)?\s*[vв]\s*(?:out(?:put)?|выход).*?(?:total(?: current)? load|суммарный ток)\s*(?:is|[:=])?\s*(\d+(?:\.\d+)?)\s*(m|м)?[aа]\b/i);
   if(m)offer('bec',+m[1]/(m[2]?1000:1),50);
   if(!/(?:not support|не поддерж|unavailable|unsupported|\bno\b|нет|disabled|indicator|индикатор)/i.test(line)
      &&/(?:\bWS[- ]?2812[BС]?\b|\bLED(?: strip)? (?:pads?|port|output|connector)\b|выход (?:на |для )?LED|LED (?:strip|лента)\s*[:=]?\s*(?:yes|да|support))/i.test(line))offer('led',true);
  }
  if(!/(?:packaging|shipping|gross weight|package size|брутто|упаков)/i.test(line)){
   const m=line.match(/(\d{1,5}(?:\.\d+)?)\s*(kg|кг|grams?|gr|грамм(?:а|ов)?|гр|г|g)(?![a-zа-я])/i);
   if(m&&(weight.test(line)||line.trim()===m[0].trim()))
    offer('mass',+m[1]*(/^(kg|кг)$/i.test(m[2])?1000:1),50000);
   else if(weight.test(line)){
    const mm=line.match(/(?:weight|mass|вес|масса)\s*[(,]\s*[гg]\s*\)?\s*:?\s*(\d+(?:\.\d+)?)/i);if(mm)offer('mass',+mm[1]);
   }
   for(const segment of line.split(/ +(?=(?:size|installation holes?|mounting|dimensions?|размеры|габариты|крепление) +\d)/i)){
    const matched=segment.match(dims);
    if(matched){
     const x=+matched[1],y=+matched[3],z=+matched[5];
     if(mount.test(segment)){
      if(x===y)offer(kind==='frame'&&/motor|мотор|двигател/i.test(segment)?'motorMount':'mount',x,500);
     }else if((size.test(segment)||z&&/(?:mm|мм)/i.test(segment))&&!/(?:inch|дюйм|\bcm\b|см)/i.test(segment)){
      const axes=[matched[2],matched[4],matched[6]].map(c=>c?.toUpperCase());
      const labels={L:'length',Д:'length',W:'width',Ш:'width',H:'height',В:'height'};
      const dimsN=[x,y,z];
      dimsN.forEach((v,j)=>offer(labels[axes[j]]||['width','length','height'][j],v,3000));
     }
    }
    const hole=segment.match(/(?:[φΦøØ⌀]|hole diameter|диаметр отверстий)\s*[:=]?\s*(\d+(?:\.\d+)?)/i)||segment.match(/(\d+(?:\.\d+)?)\s*(?:mm|мм)\s*(?:hole diameter|диаметр отверстий)/i);
    if(hole&&(board||mount.test(segment)))offer('hole',+hole[1],20);
   }
  }
  if(!/(?:blackbox|burst|секунд|seconds?|\bsec\b)/i.test(line)){
   const range=line.match(/(?:^|[^\d.])(\d{1,2})\s*[SС]?\s*(?:-|~|до|to|…|\.\.)\s*(\d{1,2})\s*[SС](?![a-zа-я0-9])/i);
   if(range&&+range[1]>0&&+range[1]<=+range[2]&&+range[2]<=24){
    offer('cellsMin',+range[1]);offer('cellsMax',+range[2]);
   }else if(!range&&(/(?:power input|input voltage|питание|напряжение|поддержка АКБ|battery|lipo|cells)/i.test(line)||kind==='bat')){
    const packs=[...line.matchAll(/(?:^|[^\d.])(\d{1,2})\s*[SС](?=$|\s|[,:;+()/]|\d+P)/gi)];
    if(packs.length===1&&!/(?:max\.?|up to|до |минимум|не более)/i.test(line)){
     offer('cellsMin',+packs[0][1],24);offer('cellsMax',+packs[0][1],24);
    }
   }
  }
  if(kind==='motor'){
   const m=line.match(/\b(\d{2,6})\s*(?:KV|КВ)(?![A-ZА-Я])/i)||line.match(/(?:KV|КВ)\s*[:=]?\s*(\d{2,6})/i);
   if(m)offer('kv',+m[1],100000);
  }
  if(kind==='bat'){
   const m=line.match(/(\d+(?:\.\d+)?)\s*(м|m)?[aа]\s*[·⋅.*-]?\s*[hч](?![a-zа-я])/i);
   if(m)offer('cap',+m[1]*(m[2]?1:1000),100000);
  }
  if(kind==='esc'||kind==='aio'||kind==='motor'){
   const m=line.match(/(?:continuous(?: current)?|rated current|номинальный ток|постоянный ток|длительный ток|продолжительный ток)\s*[:=]?\s*(?:4\s*[x×*]\s*)?(\d+(?:\.\d+)?)\s*[aа]/i);
   if(m)offer('amps',+m[1],500);
  }
  if(kind==='frame'){
   const m=line.match(/(?:wheel\s*base|диагональ|база(?: по моторам)?|межосевое расстояние)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:mm|мм)/i);
   if(m)offer('wheelbase',+m[1],3000);
  }
  if(kind==='prop'){
   const count=line.match(/^(?:(?:number of |qty of )?blades?|количество лопастей|лопасти)\s*[:=]?\s*(\d{1,2})\b/i);
   if(count)offer('blades',+count[1],12);
   const pitch=line.match(/^(?:pitch|шаг(?: винта)?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(?:in(?:ch(?:es)?)?|дюйм(?:а|ов)?|["″]|′′)/i);
   if(pitch)offer('pitch',+pitch[1],50);
   const m=line.match(/(?:prop(?:eller)?\s*(?:size|diameter)|diameter|диаметр(?: пропеллера)?|размер винта)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(mm|мм|in(?:ch(?:es)?)?|дюйм(?:а|ов)?|["″]|′′)/i);
   if(m&&!/(?:shaft|hub|hole|вала|отверст|посадочн)/i.test(line))offer('diameter',Math.round(+m[1]*(/^(?:mm|мм)$/i.test(m[2])?1:25.4)*1000)/1000,1500);
  }
 }
 if(title){
  if(!result.brand)offer('brand',title[1]);
  if(!named)offer('name',title[2]);
 }
 if(result.brand&&result.name?.toLowerCase().startsWith(result.brand.toLowerCase()+' '))result.name=result.name.slice(result.brand.length).trim();
 return result;
}
