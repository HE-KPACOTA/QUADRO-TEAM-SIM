// Карточки из открытых спецификаций производителей.
// Масса одной позиции в г, размеры в мм. У пропеллеров шаг в дюймах.
// Целый аккумулятор — одна позиция. Режимы работы и тягу по этим данным не выводим.
// Напряжение входа периферии (В) и число ячеек батареи — разные величины.
export const verified=[
  {
    kind:'frame',brand:'GEPRC',name:'GEP-IX5 Fairy',
    url:'https://geprc.com/products/multirotors/gep-ix5-fairy/',
    mass:105,wheelbase:200,summary:'True X · база 200 мм · винты 5″',
    note:'В спецификации указано 105 г. Вместе с крепежом производитель указывает 118 г.'
  },
  {
    kind:'frame',brand:'BETAFPV',name:'Meteor75 Micro 1S',
    url:'https://betafpv.com/collections/accessory/products/meteor75-micro-brushless-whoop-frame',
    mass:5.68,mount:26,wheelbase:75,summary:'Пластик · база 75 мм · плата 26 × 26'
  },
  {
    kind:'frame',brand:'GEPRC',name:'GEP130',
    url:'https://geprc.com/products/multirotors/gep130/',
    mass:37,wheelbase:130,summary:'База 130 мм · винты 3″ · нижняя пластина 2,5 мм'
  },
  {
    kind:'frame',brand:'GEPRC',name:'GEP-MK5',
    url:'https://geprc.com/product/geprc-gep-mk5-frame/',
    mass:130,wheelbase:225,mount:30.5,length:214,width:168,height:42,
    summary:'База 225 мм · винты 5″ · плата 30,5 × 30,5'
  },
  {
    kind:'motor',brand:'iFlight',name:'XING2 2207 · 1750 KV',
    url:'https://shop.iflight.com/motors-cat88/XING2-2207-4S-6S-FPV-Motor-Unibell-Black-for-Nazgul-Evoque-F5-pro1610?limit=16',
    mass:30.5,kv:1750,cellsMax:6,voltageMax:25.2,mount:16,shaft:5,length:29,width:29,height:32.75,
    summary:'1750 KV · до 25,2 В · крепление 16 × 16',note:'Масса с проводом.'
  },
  {
    kind:'motor',brand:'GEPRC',name:'SPEEDX2 2207E · 1960 KV',
    url:'https://geprc.com/product/geprc-speedx2-2207e-motor/',
    mass:34.5,kv:1960,cellsMin:6,cellsMax:6,mount:16,shaft:5,
    summary:'1960 KV · 6S · вал 5 мм',note:'Масса с проводом.'
  },
  {
    kind:'motor',brand:'BETAFPV',name:'0802SE · 23000 KV',
    url:'https://betafpv.com/products/0802se-22000kv-brushless-motors',
    mass:1.8,kv:23000,cellsMin:1,cellsMax:1,shaft:1,
    summary:'23 000 KV · 1S · вал 1 мм'
  },
  {
    kind:'motor',brand:'BETAFPV',name:'1404 · 3800 KV',
    url:'https://betafpv.com/products/1404-3800kv-brushless-motors',
    mass:9.66,kv:3800,cellsMin:3,cellsMax:4,shaft:1.5,
    summary:'3800 KV · 3–4S · вал 1,5 мм'
  },
  {
    kind:'motor',brand:'GEPRC',name:'SPEEDX2 2806.5 · 1350 KV',
    url:'https://geprc.com/product/geprc-speedx2-2806-5-1350kv-1760kv-motor/',
    mass:48,kv:1350,cellsMin:4,cellsMax:6,mount:19,length:34.8,width:34.8,height:33.9,
    summary:'1350 KV · 4–6S · крепление 19 × 19'
  },
  {
    kind:'prop',brand:'Gemfan',name:'Hurricane 5127',
    url:'https://www.gemfanhobby.com/5127-hurricane-pc-3-blade.html',
    mass:4.4,diameter:129.5,blades:3,pitch:2.7,shaft:5,summary:'Ø ≈129,5 мм · шаг 2,7″ · 3 лопасти'
  },
  {
    kind:'prop',brand:'Gemfan',name:'Hurricane 51433',
    url:'https://www.gemfanhobby.com/51433-hurricane-pc-3-blade.html',
    mass:3.8,diameter:129.7,blades:3,pitch:3.5,shaft:5,summary:'Ø ≈129,7 мм · шаг 3,5″ · 3 лопасти'
  },
  {
    kind:'prop',brand:'Gemfan',name:'1614 PC · 1 мм',
    url:'https://www.gemfanhobby.com/40mm-1614-pc-3-blade.html',
    mass:0.24,diameter:40,blades:3,pitch:1.4,shaft:1,summary:'Ø 40 мм · шаг 1,4″ · 3 лопасти'
  },
  {
    kind:'prop',brand:'Gemfan',name:'1610 PC · 1 мм',
    url:'https://www.gemfanhobby.com/40mm-1610-pc-2-blade.html',
    mass:0.241,diameter:40,blades:2,pitch:1,shaft:1,summary:'Ø 40 мм · шаг 1″ · 2 лопасти'
  },
  {
    kind:'prop',brand:'Gemfan',name:'Hurricane 3016',
    url:'https://www.gemfanhobby.com/3016-hurricane-pc-3-blade.html',
    mass:1.18,diameter:76.49,blades:3,pitch:1.6,shaft:1.5,summary:'Ø 76,49 мм · шаг 1,6″ · 3 лопасти'
  },
  {
    kind:'prop',brand:'Gemfan',name:'Flash 7040',
    url:'https://www.gemfanhobby.com/7040-flash-pc-3-blade.html',
    mass:7.9,diameter:178.43,blades:3,pitch:4,shaft:5,summary:'Ø ≈178,4 мм · шаг 4″ · 3 лопасти'
  },
  {
    kind:'fc',brand:'SpeedyBee',name:'F405 Mini',
    url:'https://www.speedybee.com/speedybee-f405-mini-bls-35a-20x20-stack/',
    mass:9.6,chip:'STM32F405',gyro:'ICM42688P',uart:6,uartIds:[1,2,3,6],bec:2,led:true,
    cellsMin:3,cellsMax:6,mount:20,length:30,width:32,height:7.8,
    summary:'STM32F405 · 20 × 20 · 3–6S',
    note:'UART4 выделен под Bluetooth, UART5 под телеметрию ESC. Масса самой платы взята из её отдельной спецификации.'
  },
  {
    kind:'esc',brand:'SpeedyBee',name:'BLS 55A 4-in-1',
    url:'https://www.speedybee.com/speedybee-f405-v4-bls-55a-30x30-fc-esc-stack/',
    mass:23.5,amps:55,cellsMin:3,cellsMax:6,mount:30.5,length:45.6,width:44,height:8,
    summary:'4 × 55 А · 3–6S · 30,5 × 30,5'
  },
  {
    kind:'esc',brand:'SpeedyBee',name:'BLS 50A 4-in-1',
    url:'https://www.speedybee.com/speedybee-f405-bls-50a-30x30-4-in-1-esc/',
    mass:13.8,amps:50,cellsMin:3,cellsMax:6,mount:30.5,length:45.6,width:44,height:6.1,
    summary:'4 × 50 А · 3–6S · 30,5 × 30,5'
  },
  {
    kind:'esc',brand:'SpeedyBee',name:'BLS 35A Mini V2',
    url:'https://www.speedybee.com/speedybee-f405-mini-bls-35a-20x20-stack/',
    mass:7.2,amps:35,cellsMin:3,cellsMax:6,mount:20,length:35,width:35,height:5.5,
    summary:'4 × 35 А · 3–6S · 20 × 20'
  },
  {
    kind:'cam',brand:'HDZero',name:'Nano 90 V2',
    url:'https://docs.hd-zero.com/camera-nano90-v2',
    mass:5.2,system:'HDZero',length:18,width:14,height:18,summary:'MIPI · 540p90 / 720p60 · 4∶3'
  },
  {
    kind:'cam',brand:'HDZero',name:'Nano V3',
    url:'https://docs.hd-zero.com/camera-nano-v3',
    mass:2.2,system:'HDZero',length:14,width:16,height:14,summary:'MIPI · 720p60 · угол по горизонтали 126°'
  },
  {
    kind:'cam',brand:'RunCam',name:'Robin 3',
    url:'https://shop.runcam.com/runcam-robin-3/',
    mass:5.3,system:'Analog',length:19,width:19,height:19,voltageMin:5,voltageMax:23,
    summary:'PAL / NTSC · 1200 ТВЛ · 4∶3'
  },
  {
    kind:'vtx',brand:'HDZero',name:'Race V3',
    url:'https://www.hd-zero.com/product-page/hdzero-race-v3-vtx',
    mass:5.5,system:'HDZero',mount:20,length:32,width:28,height:5,voltageMin:4,voltageMax:12,
    summary:'5,8 ГГц · 20 × 20 · питание 4–12 В'
  },
  {
    kind:'vtx',brand:'HDZero',name:'Whoop V2',
    url:'https://www.hd-zero.com/product-page/hdzero-whoop-lite-v2-vtx',
    mass:5.4,system:'HDZero',mount:25.5,length:31,width:31,voltageMin:3,voltageMax:12.6,
    summary:'MIPI · 25,5 × 25,5 · питание 3–12,6 В',note:'Масса с проводами, без антенны.'
  },
  {
    kind:'vtx',brand:'BETAFPV',name:'M03 V1.1',
    url:'https://betafpv.com/products/m03-25-350mw-5-8g-vtx',
    mass:1.1,system:'Analog',voltageMin:4.5,voltageMax:5.5,
    summary:'Аналог · 5,8 ГГц · SmartAudio',note:'Масса без антенны.'
  },
  {
    kind:'rx',brand:'RadioMaster',protocol:'CRSF',name:'RP1 V2',
    url:'https://radiomasterrc.com/products/rp1-expresslrs-2-4ghz-nano-receiver',
    mass:2.2,length:13,width:11,height:3,voltageMin:5,voltageMax:5,
    summary:'ELRS 2,4 ГГц · CRSF · внешняя антенна',note:'Масса с антенной.'
  },
  {
    kind:'rx',brand:'RadioMaster',protocol:'CRSF',name:'RP2 V2',
    url:'https://radiomasterrc.com/products/rp2-expresslrs-2-4ghz-nano-receiver',
    mass:0.55,length:13,width:11,height:7,voltageMin:5,voltageMax:5,
    summary:'ELRS 2,4 ГГц · CRSF · встроенная антенна'
  },
  {
    kind:'bat',brand:'Tattu',plug:'XT60',name:'R-Line V5 1400',
    url:'https://genstattu.com/tattu-r-line-version-5-0-1400mah-6s-150c-22-2v-lipo-battery-pack-with-xt60-plug/',
    mass:222,cap:1400,cellsMin:6,cellsMax:6,length:78,width:39,height:42,
    summary:'6S · 1400 мА·ч · XT60',note:'Допуск массы производителя ±20 г.'
  },
  {
    kind:'bat',brand:'BETAFPV',name:'LAVA II 480',
    url:'https://betafpv.com/products/lava-ii-1s-battery',
    mass:12.6,cap:480,cellsMin:1,cellsMax:1,length:61,width:15.5,height:6,
    summary:'1S · 480 мА·ч · 1,82 Вт·ч'
  },
  {
    kind:'bat',brand:'BETAFPV',name:'LAVA II 580',
    url:'https://betafpv.com/products/lava-ii-1s-battery',
    mass:14.1,cap:580,cellsMin:1,cellsMax:1,length:70,width:15,height:6.5,
    summary:'1S · 580 мА·ч · 2,20 Вт·ч'
  },
  {
    kind:'bat',brand:'BETAFPV',name:'LAVA 550',plug:'XT30',
    url:'https://betafpv.com/products/lava-2s-3s-4s-550mah-75c-battery-2pcs',
    mass:43.2,cap:550,cellsMin:3,cellsMax:3,length:67,width:15.5,height:20,
    summary:'3S · 550 мА·ч · XT30'
  },
  {
    kind:'bat',brand:'Tattu',plug:'XT60',name:'R-Line V5 2200',
    url:'https://genstattu.com/tattu-r-line-version-5-0-2200mah-6s-150c-22-2v-lipo-battery-pack-with-xt60-plug/',
    mass:346,cap:2200,cellsMin:6,cellsMax:6,length:106.3,width:34.17,height:48.96,
    summary:'6S · 2200 мА·ч · XT60',note:'Допуск массы производителя ±20 г.'
  }
];
