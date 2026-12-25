import { checkFlightClock } from './flightWatch.js';
import { openEnergy, confirmEnergy } from '../hangar/energyFlight.js';
import { driveFor } from '../hangar/driveConfig.js';
import { desktopApp } from '../desktop.js';
import { transport, hosted } from './endpoint.js';
import { hangarBootMatches } from './hangarLink.js';
import { profileIssues, workshopProtocol } from './workshopProfile.js';
import { Radio, applySample } from './pilot.js';
import { makeFrame, encodeWorld } from './world.js';
import { FirmwareOsd } from './osd.js';

const strings = {
  wait:['Подготовка карты и калибровка…','Падрыхтоўка карты і каліброўка…','Preparing world and calibrating…'],
  mismatch:['SITL не подтвердил сборку. Обновите сервер игры и откройте клиент заново.',
    'SITL не пацвердзіў зборку. Абнавіце сервер гульні і адкрыйце кліент нанова.',
    'SITL could not confirm this build. Update the game server and reopen the client.'],
  stalled:['Нет новых данных от SITL','Няма новых даных ад SITL','SITL stopped sending flight data'],
  down:['Сеанс прерван · Esc → Главное меню','Сеанс перарваны · Esc → Галоўнае меню','Disconnected · Esc → Main menu'],
  unplug:['Пульт отключён · подключите его или R для клавиатуры','Пульт адлучаны · падключыце яго або R для клавіятуры','Controller unplugged · reconnect or R for keyboard'],
  service:['Требуется ремонт в ангаре','Патрэбны рамонт у ангары','Hangar repair required'],
  telemetry:['Нет обратной телеметрии','Няма зваротнай тэлеметрыі','No return telemetry'],
  help:['Газ вниз · P / CH5 — ARM','Газ уніз · P / CH5 — ARM','Throttle down · P / CH5 to arm'],
  reboot:['Перезапуск FC · опустите CH5','Перазапуск FC · апусціце CH5','FC reboot · lower CH5'],
};
if (desktopApp && !hosted) {
  strings.mismatch = ['SITL не подтвердил сборку. Проверьте её в ангаре и обновите приложение.',
    'SITL не пацвердзіў зборку. Праверце яе ў ангары і абнавіце праграму.',
    'SITL could not confirm this build. Check the build in the hangar and update the app.'];
}
if (hosted) {
  strings.down = ['Серверный полёт завершён · Esc → Меню','Палёт завершаны · Esc → Меню','Server flight ended · Esc → Menu'];
}
function label(id) {
  return strings[id][{ru:0,be:1,en:2}[document.documentElement.lang] ?? 0];
}

export class FlightLink {
  constructor(quad,world,drone,activeTimer) {
    this.quad = quad;
    this.world = world;
    this.drone = drone;
    // One snapshot for the leaderboard policy, the load packet and all resets.
    try { this.driveLab=driveFor(drone,quad.spec,localStorage); }
    catch { console.warn('Drive Lab · unreadable profile, using standard OFS'); }
    this.timer = activeTimer;
    quad.sitl = true;
    quad.mode = quad.mode === 'acro' ? 'acro' : 'angle';
    this.radio = new Radio(quad);
    this.gen = 0;
    this.osd = new FirmwareOsd(drone, world.colliders, quad.spec?.hd, quad.spec?.hangar);
    this.banner = document.createElement('span');
    this.banner.id = 'bf-status';
    this.banner.style.cssText = 'position:fixed;left:2vw;top:11.5%;z-index:4;border-radius:4px;' +
      'padding:5px 9px;background:#121721c9;color:white;font:650 clamp(11px,1vw,15px)/1.4 system-ui;' +
      'font-variant-numeric:tabular-nums;white-space:pre-line;max-width:92vw;pointer-events:none';
    document.body.append(this.banner);
    if (!transport) throw Error('SITL unavailable');
    const url = new URL(transport.socket, location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = this.socket = new WebSocket(url);
    socket.onopen = () => {
      if(!quad.spec?.energy)return this.send(this.payload);
      openEnergy(quad.spec.energy).then(lease=>{
        this.lease=lease;
        if(this.error||socket.readyState!==1)return this.endEnergy();
        this.send(this.payload);
      }).catch(e=>this.fail(e.message));
    };
    socket.onmessage = e => {
      try {
        const {gen,type,value} = JSON.parse(e.data);
        if (gen === this.gen && !this.error) this.receive(type,value);
      } catch (e) { this.fail(e.message); }
    };
    socket.onclose = e => this.fail(this.error || 'SITL offline ('+e.code+')');
    window.addEventListener('pagehide', () => {this.endEnergy();socket.close();}, {once:true});
  }

  endEnergy() {
    try {
      this.lease?.close().catch(()=>console.warn('Energy Lab · проверьте сеанс в ангаре'));
    } catch {console.warn('Energy Lab · недостаточно места для записи полёта');}
  }

  fail(detail) {
    if (this.error) return;
    clearTimeout(this.bootTimer);
    this.endEnergy();
    this.error = String(detail || 'SITL offline');
    this.ready = false;
    this.radio.reset();
    this.socket.close();
    this.quad.armed = false;
    this.quad.motor = 0;
    this.quad.fc = this.state = null;
    this.quad.vel.set(0,0,0);
    this.quad.omega.set(0,0,0);
    this.osd.reset();
    this.banner.style.background = '#ab0017';
    this.banner.setAttribute('role','alert');
    this.banner.textContent = 'SITL · '+label('down')+'\n'+this.error;
  }

  send(message) {
    if (this.quad.spec?.energy && !this.lease)return;
    if (this.socket.readyState === 1) this.socket.send(JSON.stringify({...message,gen:this.gen}));
  }

  reset(spawn,input) {
    if (this.quad.hangar?.grounded) return;
    this.radio.reset();
    this.advancedAt = null;
    this.state = null;
    this.ready = false;
    this.paused = true;
    this.quad.fc = null;
    this.quad.time = this.restarting = 0;
    input.keyboard.throttle = 0;
    input.keyboard.keys.clear();
    input._rcArmPending = false;
    this.osd.reset(spawn);
    if (this.error) return;
    this.banner.textContent = 'SITL · '+label('wait');
    // The scene is static for this socket. On reset send only the new pad
    // and floor, keeping the large collision mesh local to the same pilot.
    const data = encodeWorld(this.world,spawn,this.gen > 0);
    this.basis = makeFrame(spawn,data.groundOffset);
    this.gen++;
    clearTimeout(this.bootTimer);
    this.bootTimer = setTimeout(() => this.fail('SITL timeout'), 150000);
    this.payload = {type:'load',drone:this.drone,world:data};
    // Resend the electrical checks on every reset, even when reusing the map.
    if (this.quad.spec?.workshop !== undefined) {
      this.payload.workshop = this.quad.spec.workshop;
      this.payload.workshopProtocol = workshopProtocol;
    }
    if (this.quad.spec?.energy)this.payload.energy=this.quad.spec.energy.wire;
    if (this.driveLab) this.payload.driveLab=this.driveLab;
    this.send(this.payload);
  }

  receive(type,value) {
    const {quad,radio} = this;
    if (type === 'failure') return this.fail(value);
    if (type === 'grounded') {
      quad.hangar = value;
      return this.fail(label('service'));
    }
    if (type === 'state' && value.hangar && this.ready) quad.hangar = value.hangar;
    if (type === 'ready') {
      clearTimeout(this.bootTimer);
      this.payload = null;
      const spec = quad.spec;
      if (!confirmEnergy(spec?.energy,value.profile?.energy))return this.fail('Energy Lab · '+label('mismatch'));
      this.lease?.sample(value.state,0);
      if (this.driveLab && (!value.profile?.driveLab ||
          value.profile.driveLab.blades!==this.driveLab.blades ||
          this.driveLab.motors.some((m,i)=>Object.keys(m).some(k=>value.profile.driveLab.motors?.[i]?.[k]!==m[k])))) {
        return this.fail('Drive Lab · '+label('mismatch'));
      }
      if (spec?.workshop !== undefined) {
        const issues = profileIssues(spec, value.profile);
        if (value.workshopProtocol !== workshopProtocol) issues.push('protocol');
        if (issues.length) return this.fail(label('mismatch') + '\n' + issues.join(' · '));
      }
      if (!hangarBootMatches(spec?.hangar,value)) {
        return this.fail(desktopApp && !hosted ? label('mismatch') : 'Версии ангара и моста SITL различаются. Обновите и перезапустите локальный сервер.');
      }
      if (value.state.hangar) quad.hangar = value.state.hangar;
      quad.restHeight = value.profile.height;
      quad.battery = {
        capacityMah:value.profile.capacityMah, cells:value.profile.cells, racing:!!this.timer(),
        get empty() { return this.fraction <= 0; },
        reset() { this.fraction = 1; this.usedMah = 0; },
      };
      quad.battery.reset();
      radio.bridgeConfirmsArm = value.bridgeConfirmsArm === true;
      radio.ready = this.ready = true;
      this.state = value.state;
      applySample(quad,this.state,this.basis,0);
      this.osd.sample(this.state, quad.pos, quad.hangar);
    } else if (type === 'osd') this.osd.receive(value);
    else if (type === 'lost') radio.disarm();
    else if (type === 'armRejected' && value === radio.armId) radio.disarm();
    else if (type === 'event') {
      if (value.kind === 13 && (this.state?.collisionSpeedMps ?? 0) > 2) quad.justCrashed = true;
      if (value.kind === 2) {
        this.restarting = value.timeS + 4.5;
        this.osd.reset();
        radio.disarm();
      }
    } else if (type === 'state' && this.ready && value.timeS === this.state.timeS && !value.running && !quad.crashed) {
      // A pause exactly on the previous sample updates the flag without adding a tick.
      quad.fc = this.state = value;
    } else if (type === 'state' && this.ready && value.timeS > this.state.timeS && !quad.crashed) {
      const dt = value.timeS - this.state.timeS;
      const before = this.world.contact && quad.pos.clone();
      const lastTime = this.state.timeS;
      this.advancedAt = performance.now();
      this.state = value;
      this.lease?.sample(value,dt);
      applySample(quad,value,this.basis,dt);
      this.osd.sample(value, quad.pos, quad.hangar);
      if (this.world.outside?.(quad.pos) ||
          (before && this.world.contact(before,quad.pos,lastTime,quad.time,quad.cfg.physics.colliderRadius))) {
        quad.crashed = quad.justCrashed = true;
        quad.armed = false;
        quad.motor = 0;
        radio.disarm();
        this.pauseNow();
        return;
      }
      // Only count simulated seconds. Neither loading nor FIR/OSD latency adds race time.
      if (!quad.battery.empty && !quad.hangar?.grounded) this.timer()?.sample(quad.pos,dt);
    }
  }

  pauseNow() {
    if (!this.ready) return;
    this.paused = true;
    this.advancedAt = null;
    this.send({type:'control',paused:true,loss:this.radio.lost,arm:this.radio.armed,armId:this.radio.armId,
      angle:this.quad.mode === 'angle',roll:0,pitch:0,yaw:0,throttle:0});
  }

  update(input,paused) {
    if (!this.ready) return;
    const {quad,radio,state} = this;
    // Socket activity (OSD, repeated states) alone does not prove that the FC clock moves.
    const wasPaused = this.paused;
    this.paused = paused || quad.crashed;
    const now = performance.now();
    if (this.paused || wasPaused || this.advancedAt == null) this.advancedAt = now;
    if (!checkFlightClock(this,now,()=>this.fail(label('stalled')))) return;
    const packet = radio.sample(input,this.paused);
    if (this.socket.bufferedAmount < 16384) this.send(packet);
    const down = state.radio?.linkUp !== true;
    const telemetryLost = quad.hangar?.issues?.some(x=>x.id === 'V39' || x.id === 'V29');
    const telem = telemetryLost ? null : state.fcTelemetry;
    const mode = !down && telem && telem.telemetryAgeS != null && telem.telemetryAgeS < 1
      ? telem.flightMode : '—';
    const info = quad.hangar?.grounded ? label('service') : quad.crashed ? 'RESET · R' : radio.lost ? label('unplug') :
      state.timeS < this.restarting ? label('reboot') : down ? 'RX LOSS' :
      telemetryLost ? label('telemetry') : quad.armed ? mode+' · LQ '+Math.round(state.radio.lqPct)+'%' :
      this.timer() ? mode+' · '+(input.warn || 'P / CH5') :
      (input.warn || label('help'));
    const text = 'SITL · '+info;
    if (this.banner.textContent !== text) this.banner.textContent = text;
    this.banner.style.background = down || quad.crashed || quad.hangar?.grounded ? '#b40018' : '#121721c9';
  }
}
