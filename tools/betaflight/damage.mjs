// QUADRO: fatigue and impacts in simulated time. Only OFS v18 produces
// dynamics. Coefficients below are game estimates, not measured part data.
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
const round = x => Math.round(x*1e5)/1e5;
const rad = Math.PI/180;
const profiles = {moth26:[40,1.3,.325], pyro:[76.2,2,1.75], vader:[177.8,4.3,8.5], solovey:[63,1.6,3.75]};
const clean = () => ({extent:100,hinge:.62,bend:0,drift:0,twist:0,crack:0});
const service = new Set('D03 D04 D06 D07 D08 D10 D11 D12 D13 D15 D16 D18 D20 D22 D23 D24 D25 D29 D30 D36 D38 D39 D40 D41 D42 D45 D46 F28 F30 F31 V01 V02 V07 V08 V09 V10 V16 V17 V18 V19 V28 V30 V31 X12'.split(' '));
const noTorque = new Set('D06 D07 D08 D10 D11 D12 D15 D16 D18 D29'.split(' '));
const ambient = [
  ['wire','V01',.008], ['wire','V28',.001], ['lens','V03',.003], ['cam','V06',.003],
  ['rx','V39',.002], ['bat','D35',.004], ['frame','D33',.003], ['vtx','V17',.003], ['imu','F29',.001],
];
const hot = new Set(['D14','D08','V17','D11']);

// The same 96 radial sections as the hangar bench. Integrate once per
// changed rotor, not at every telemetry tick. "extent" is percent span.
function integrate({diameter,pitch,mass},blades) {
  let lift=0,torque=0,mx=0,my=0,ax=0,ay=0;
  const n=blades.length;
  blades.forEach((b,j)=>{
    const angle=j*2*Math.PI/n;
    let a=0, rw=0, total=0;
    for(let i=0;i<96;i++){
      const t=.16+.84*(i+.5)/96;
      const u=clamp((t-b.hinge)/(1.001-b.hinge),0,1);
      const bend=b.bend*rad*u, twist=b.twist*rad*u;
      const c=(.59+.83*Math.sin(t*2.99))*(1-.34*t)*Math.min(1,Math.sqrt((1-t)*10)+.19);
      const r=bend ? b.hinge+(t-b.hinge)*Math.sin(bend)/bend : t;
      const g=clamp(b.extent*.96-i,0,1)*c*(1-b.crack*.0007*u);
      const alpha=clamp(Math.atan2(25.4*pitch,Math.PI*diameter*t)+twist-.075,-.12,.47);
      a+=g*r*r*alpha*Math.cos(bend)*(1-.18*u*Math.sin(Math.abs(bend)));
      torque+=g*r**3*(.024+.22*alpha**2+.09*Math.sin(bend)**2);
      total+=c;
      rw+=g*r;
    }
    const weight=.78*mass/n*Math.max(0,rw)/total, az=angle+b.drift*rad*.55;
    mx+=Math.cos(az)*weight;
    my+=Math.sin(az)*weight;
    ax+=Math.cos(az)*a;
    ay+=Math.sin(az)*a;
    lift+=a;
  });
  return {lift,torque,imbalance:Math.hypot(mx,my)*diameter/2,asym:Math.hypot(ax,ay)};
}

// Watch reports speed and object, no contact-point ID. Infer a likely
// quadrant from pre-impact velocity in FRD. The battery is top-mounted on
// the larger profiles, under the belly on the micro profile.
function sector(state,landing,underslung) {
  const {w,x,y,z}=state?.attitude||{w:1,x:0,y:0,z:0};
  const {x:u,y:v,z:d}=landing?{x:0,y:0,z:1}:(state?.velocityNedMps||{x:1,y:0,z:0});
  const f=(1-2*(y*y+z*z))*u+2*(x*y+w*z)*v+2*(x*z-w*y)*d;
  const r=2*(x*y-w*z)*u+(1-2*(x*x+z*z))*v+2*(y*z+w*x)*d;
  const down=2*(x*z+w*y)*u+2*(y*z-w*x)*v+(1-2*(x*x+y*y))*d;
  if (Math.abs(down)>1.25*Math.hypot(f,r)) return down*(underslung?1:-1)>0?'bat':'frame';
  if (f>2.25*Math.abs(r)) return 'lens';
  return (f>0?1:0)+(r<0?2:0); // Betaflight Quad X, 0-based motor
}

export class FlightDamage {
  constructor(build, energy) {
    const h=build.hangar;
    this.seed=h.seed>>>0;
    this.guard=h.guard;
    this.age=h.age||0;
    this.back=build.id==='moth26';
    this.energy=energy;
    this.capacity=energy?.availableMah??build.capacityMah;
    this.priorWeak=!!energy&&h.issues?.some(v=>v.id==='D35'||v.id==='D36');
    this.protection=h.protection||[];
    const [diam,pitch,mass]=profiles[build.id]||[127,3.2,4.5];
    this.prop={diameter:build.propIn>0?25.4*build.propIn:diam,pitch:h.pitch||pitch,mass:h.propMass||mass};
    this.base=integrate(this.prop,Array.from({length:h.blades},clean));
    this.clock=0;
    this.nextCheck=1;
    this.nextNotice=0;
    this.order=0;
    this.thermal=null;
    this.hangar={
      seq:0, seconds:0, hits:0, wear:structuredClone(h.wear||{}), issues:structuredClone(h.issues||[]),
      rotors:h.rotors.map(r=>({
        thrust:r.thrust,torque:r.torque,shake:r.shake,scale:1,
        geometry:r.geometry.map(b=>({...clean(),...b})),
      })),
      events:[], fire:'off', powerOff:false, grounded:false,
    };
    this.parts=Object.entries(this.hangar.wear);
    this.risks=ambient.slice();
    for(let i=1;i<=4;i++)this.risks.push(['motor'+i,'D01',.0025],['esc'+i,'D14',.0018],
      ['motor'+i,'D08',.0006],['prop'+i,'D24',.0006],['esc'+i,'D11',.0005]);
    this.update();
  }

  start(state) {
    this.last=state.timeS;
    this.contactAt=-Infinity;
    this.energy?.start(state);
    this.used=this.energy?.usedMah??0;
    this.samples=[];
    this.recent=-Infinity;
    this.nextNotice=this.clock;
  }

  random() {
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
    return (this.seed+.5)/4294967296;
  }

  log(k,id,text) {
    const h=this.hangar;
    h.events.push({n:++this.order,at:round(h.seconds),k,id,text});
    if(h.events.length>32)h.events.shift();
    this.nextNotice=this.clock;
  }

  has(id,k) {
    return this.hangar.issues.some(v=>v.id===id&&(!k||k===v.k));
  }

  add(k,id,text) {
    if(this.has(id,k))return;
    this.hangar.issues.push({k,id});
    this.log(k,id,text);
  }

  hit(k,depth) {
    const p=this.hangar.wear[k];
    if(!p)return;
    p.hits++;
    p.stress+=depth;
  }

  blade(i,speed) {
    const k='prop'+(i+1),rotor=this.hangar.rotors[i],g=rotor.geometry;
    const living=g.filter(b=>b.extent>0);
    if(!living.length)return;
    const count=Math.min(living.length,1+Math.floor(Math.max(0,speed-8)/4));
    let j=Math.floor(this.random()*living.length);
    for(let t=0;t<count;t++){
      const b=living[(j+t)%living.length];
      if(speed>=7.5||b.crack>0||b.bend>35)Object.assign(b,clean(),{extent:0});
      else if(speed>=6)b.crack=Math.min(98,b.crack+41);
      else if(speed>=4.5)b.extent=Math.max(0,b.extent-27);
      else {
        b.bend=Math.min(73,b.bend+25);
        b.twist=Math.max(-38,b.twist-11);
        b.drift=Math.min(32,b.drift+9);
      }
    }
    if(g.every(b=>!b.extent))this.add(k,'D23','Осталась только ступица');
    else if(g.some(b=>!b.extent))this.add(k,'D22','Оторвалась лопасть');
    if(g.some(b=>b.crack&&b.extent))this.add(k,'D20','Трещина у ступицы');
    if(g.some(b=>b.extent>0&&b.extent<100))this.add(k,'D21','Скол кончика лопасти');
    if(g.some(b=>b.bend&&b.extent))this.add(k,'D19','Загиб лопасти');
    const d=integrate(this.prop,g),base=this.base;
    rotor.thrust=round(Math.max(0,d.lift/Math.max(1e-10,base.lift)));
    rotor.torque=round(d.torque/Math.max(1e-10,base.torque));
    rotor.shake=round(d.imbalance/(this.prop.mass*this.prop.diameter*.12)+d.asym/Math.max(1e-10,base.lift)*.7);
  }

  collision(event) {
    if(event.kind!==13||event.timeS-this.contactAt<.32||this.hangar.powerOff)return false;
    const samples=this.samples.filter(s=>s.timeS<=event.timeS&&event.timeS-s.timeS<.16);
    const prev=samples.at(-1)||this.samples.at(-1);
    // Ignore settling on the launch pad. For a recently disarmed fall we
    // retain physical impact handling for another 5 simulation seconds.
    if(!prev||this.clock-this.recent>5)return false;
    const raw=Number(/([\d.]+)\s*m\/s\s*$/i.exec(event.message)?.[1]||prev.collisionSpeedMps);
    if(!Number.isFinite(raw)||raw<1.6)return false;
    this.contactAt=event.timeS;
    const landing=event.message.startsWith('HARD LANDING');
    const lane=sector(prev,landing,this.back);
    const speed=raw*(this.back ? .82:1);
    this.hangar.hits++;
    this.log(typeof lane==='number'?'prop'+(lane+1):lane,'','Контакт · '+raw.toFixed(1)+' м/с · оценка зоны удара');
    if(lane==='bat'){
      this.hit('bat',speed*75);
      if(speed>=9){
        this.add('bat','D41','Повреждены ячейки АКБ');
        if(speed>=16||this.random()<.35)this.thermal=this.clock;
      }else if(speed>=6)this.add('bat','D39','Отключилось питание');
      else if(speed>=3)this.add('bat','D35','Повышено сопротивление АКБ');
    }else if(lane==='lens'){
      this.hit('lens',speed*37);
      if(speed>=5)this.add('lens','V02','Трещина объектива');
      else this.add('cam','V06','Люфт держателя камеры');
      if(speed>=12)this.add('wire','V01','Обрыв питания камеры');
    }else if(lane==='frame'){
      this.hit('frame',speed*45);
      if(speed>=4)this.add('frame','D27','Трещина рамы');
      if(speed>=9)this.add('imu','F28','Повреждено крепление платы');
    }else if(this.guard&&speed<5&&!this.has('D30')){
      this.hit('frame',120);
      this.log('frame','','Кольцо защитило винт M'+(lane+1));
      if(this.hangar.wear.frame?.hits>=3)this.add('frame','D30','Деформация защиты');
    }else{
      const k='motor'+(lane+1),e='esc'+(lane+1);
      const effective=speed*(this.protection[lane]||1);
      this.hit(k,effective*94);
      this.hit('prop'+(lane+1),speed*54);
      this.blade(lane,speed);
      if(effective>=6)this.add(k,'D02','Биение вала');
      else if(this.hangar.wear[k]?.hits>1)this.add(k,'D01','Люфт подшипника');
      if(effective>=10&&this.random()<.43){
        this.add(k,'D06','Заклинивание ротора');
        if(this.random()<.6){
          this.add(k,'D08','Отказ обмотки');
          if(this.random()<.52)this.add(e,'D11','Отказ канала ESC');
        }
      }
    }
    if(speed>=17&&lane!=='bat'){
      this.add('frame','D29','Разрушение луча');
      this.add('bat','D39','Отключилось питание при разрушении рамы');
    }
    this.update();
    return true;
  }


  check(load){
    const due=Math.min(4,1+Math.pow(Math.max(0,(this.age+this.hangar.seconds)/600-1),1.25));
    for(const [k,id,base] of this.risks){
      const p=this.hangar.wear[k];
      if(!p||this.has(id,k)||(hot.has(id)&&load<1.6&&!p.hits))continue;
      let rate=base*load*due*(1+p.stress/2000+p.hits*1.8);
      if(id==='V01')rate*=p.rev ? .18:1.6;
      if(/^(motor|esc)/.test(k)){
        const n=k.slice(-1);
        rate*=1+Math.min(3,this.hangar.rotors[+n-1].shake*1.75);
        if(id==='D08'&&this.has('D02',k))rate*=5;
        if(id==='D11'&&this.has('D08','motor'+n))rate*=4;
      }
      if(this.random()<1-Math.exp(-rate/60))this.add(k,id,'Наработка и нагрузка · '+id);
    }
  }

  update(){
    const h=this.hangar;
    h.powerOff=h.issues.some(x=>['D39','D40','D41','D46','X12'].includes(x.id));
    h.grounded=h.issues.some(x=>service.has(x.id));
    const remaining=1-this.used/this.capacity;
    // Discrete steps avoid sending a new RPC at pilot frame rate.
    // Personal packs already sag in the native electrical bus.
    const voltage=!this.energy&&remaining<.1?Math.max(.05,Math.ceil(remaining*100)*.1):1;
    h.rotors.forEach((r,i)=>{
      const matches=id=>this.has(id,'motor'+(i+1))||this.has(id,'esc'+(i+1));
      const failed=h.issues.some(x=>noTorque.has(x.id)&&matches(x.id));
      const scale=failed||h.powerOff||this.has('D12')?0:
        matches('D14') ? .65:matches('D02') ? .8:matches('D01')||matches('D09') ? .9:1;
      r.scale=round(scale*voltage);
    });
  }

  tick(state){
    if(!Number.isFinite(state.timeS)||state.timeS<=this.last)return;
    const dt=state.timeS-this.last;
    this.last=state.timeS;
    this.clock+=dt;
    this.samples.push({timeS:state.timeS,velocityNedMps:state.velocityNedMps,
      attitude:state.attitude,collisionSpeedMps:state.collisionSpeedMps});
    if(this.samples.length>30)this.samples.shift();
    const h=this.hangar,cmd=state.motorCmd||[];
    const active=cmd.some(x=>x>.001)&&!h.powerOff;
    this.used=this.energy ? this.energy.sample(state,dt)
      : Math.max(this.used+Math.max(0,state.batteryCurrentA||0)*dt/3.6,state.fcTelemetry?.batteryMah||0);
    if((active||this.energy)&&this.used>=this.capacity)this.add('bat','D40','Заряд исчерпан');
    if(active){
      this.recent=this.clock;
      h.seconds+=dt;
      const load=.65+1.9*cmd.reduce((s,n)=>s+n,0)/4;
      for(const [,p] of this.parts){
        p.secs+=dt;
        p.stress+=dt*load;
      }
      while(this.nextCheck<=h.seconds){
        this.check(load);
        this.nextCheck++;
      }
    }
    if(this.thermal!==null){
      const t=this.clock-this.thermal;
      const phase=t>14?'spent':t>2?'fire':t>.4?'smoke':'off';
      if(h.fire!==phase){
        h.fire=phase;
        this.log('bat','',({spent:'Очаг погас',smoke:'Дым после удара',fire:'Возгорание АКБ'})[phase]);
      }
    }
    if(this.active!==active)this.nextNotice=this.clock;
    this.active=active;
    this.update();
  }

  snapshot(force=false){
    if(!force&&this.clock<this.nextNotice)return;
    this.nextNotice=this.clock+.25;
    const h=this.hangar;
    h.seq++;
    return structuredClone(h);
  }

  // OFS accepts one thrust/torque factor per prop and one imbalance
  // amplitude. Separate measured-by-model torque is kept for the hangar.
  faults(){
    const result={};
    const h=this.hangar;
    h.rotors.forEach((r,i)=>{
      if(r.scale!==1)result['m'+i]={motorFailure:{motor:i,scale:r.scale}};
      const slip=this.has('D24','prop'+(i+1));
      if(r.thrust!==1||r.shake>0||slip){
        const scale=slip ? .45:1;
        const imbalance=Math.min(1e-4,r.shake*this.prop.mass*this.prop.diameter*.035e-6);
        result['p'+i]={propDamage:{prop:i,thrustScale:r.thrust*scale,imbalanceKgm:imbalance}};
      }
    });
    if(this.has('D35')||this.has('D36'))result.pack={weakCell:{
      cell:this.energy?.weakCell??0,rOffsetOhm:this.priorWeak?0:.012,vOffsetV:this.has('D36') ? .23:.04,
    }};
    if(this.has('F28')||this.has('F29'))result.gyro={gyroFault:{biasRadps:{x:.026,y:-.01,z:.008},noiseScale:this.has('F28')?6:1.5}};
    if(this.has('V28')||this.has('V30'))result.radio={radioLinkLoss:{}};
    if(this.has('V39')||this.has('V29'))result.down={downlinkLoss:{fraction:1}};
    return result;
  }
}

