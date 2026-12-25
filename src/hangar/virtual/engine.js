import { crsf, receiveCrsf, capture, decodeResponse, dshot, dump, hex, kiss, pulses,
  analogSpan, readSpan, queryAnalog, response, TelemetryPort, uartNs, displayPacket, Display } from './wire.js';
import { rig } from './rig.js';
import { clamp } from '../energy/model.js';

// All time here is virtual. Absolute integer nanoseconds and stable insertion
// order resolve ties. Only a small sliding window of pending wires is queued.
class Clock {
  now = 0;
  queue = [];
  at(ns, run) {
    if (!Number.isSafeInteger(ns) || ns < this.now) throw Error('Virtual Board clock');
    const index = this.queue.findIndex(e => e.ns > ns);
    this.queue.splice(index<0 ? this.queue.length : index, 0, {ns, run});
  }
  until(ns) {
    while (this.queue[0]?.ns <= ns) {
      const next = this.queue.shift();
      this.now = next.ns;
      next.run();
    }
    this.now = ns;
  }
}

// Minimal model of WHO_AM_I and a 14-byte big-endian burst in sensor axes.
// 16 g / 2000 dps. Same axis transform in the chip and in the bench FC.
function sampleImu(p, state) {
  const b = new Uint8Array(14);
  const v = new DataView(b.buffer);
  const yaw = p.yaw*Math.PI/180;
  const rate = state.gyro*(180/Math.PI)*32768/2000;
  const write = (at, x) => v.setInt16(at, Math.round(clamp(x,-32768,32767)));
  write(2, 2048*Math.sin(state.angle)*Math.sin(yaw));
  write(4, 2048*Math.sin(state.angle)*Math.cos(yaw));
  write(6, 2048*Math.cos(state.angle));
  write(8, rate*Math.cos(yaw));
  write(10, -rate*Math.sin(yaw));
  return b;
}

function readGyro(p, b) {
  const v = new DataView(b.buffer);
  const yaw = p.yaw*Math.PI/180;
  return (v.getInt16(8)*Math.cos(yaw) - v.getInt16(10)*Math.sin(yaw)) * 2000/32768*Math.PI/180;
}

function video(clock, active, trace, id, t, fault) {
  const display = new Display();
  const {hd, vtx, camera, canvas, carrier, connector, control} = active;
  let delay = null;
  const title = id.toUpperCase();
  const exposure = hd ? 16666667 : 20000000;
  if (hd) {
    // Display size negotiated on the return wire (MSP_SET_OSD_CANVAS).
    let finish = uartNs(8,115200);
    clock.at(finish,()=>trace(1,9,'VTX → FC · MSP 188',vtx && control?'24 4D 3C 02 BC 32 12 9E':'',
      vtx && control?'50 × 18':'UART ×',vtx && control?'ok':'warn'));
    for (const payload of [[2], [3,2,5,0,...Array.from(title,c=>c.charCodeAt(0))], [4]]) {
      const packet = displayPacket(payload);
      if (payload[0]===3 && fault==='osd_crc') packet[packet.length-1] ^= 1;
      finish += uartNs(packet.length,115200);
      clock.at(finish, ()=>{
        const accepted = vtx && canvas && display.receive(packet);
        trace(1,9,'MSP · '+['','','CLEAR','WRITE','DRAW'][payload[0]],dump(packet),
          accepted ? 'UART · 115200' : vtx && canvas ? 'XOR' : 'RX ×', accepted?'ok':'error');
      });
    }
  } else {
    const payload = analogSpan(title);
    // Loss of chip-select before the first glyph is committed.
    const wire = fault==='osd_crc' ? payload.slice(0,7) : payload;
    clock.at(wire.length*1000,()=>{
      display.front = readSpan(wire);
      trace(1,9,'SPI · MAX7456',dump(wire),display.front || 'CS ×',
        display.front===title?'ok':'error');
    });
    const query = queryAnalog(active.tramp);
    clock.at(query.ns,()=>trace(1,9,active.tramp?'Tramp':'SmartAudio',
      dump(query.packet), 'CTRL',control && vtx?'ok':'warn'));
  }
  clock.at(exposure,()=>{
    trace(6,8,'φ','',camera.phi().toFixed(4)+' rad');
    const signal = camera.on && vtx && carrier;
    const picture = signal && active.rf;
    trace(8,9,connector,'',hd?'720p60':'PAL · 50i',signal?'ok':'error');
    clock.at(clock.now+8000000,()=>{
      if (picture) delay = clock.now/1e6;
      trace(9,0,'FPV','',picture ? 'OSD · '+(display.front || '—') :
        t('Нет изображения','Няма выявы','No picture'),picture?'ok':'error');
    });
  });
  return () => ({videoMs:delay, osd:delay===null ? '' : display.front});
}

export function simulate(p, active, control, t) {
  const {fault, roll, throttle} = control;
  const {vtx, tx, phase, signal, imu, radioPower} = active;
  const plant = rig(p, fault, phase.map(x=>!x), vtx);
  const s = plant.snapshot;
  const clock = new Clock();
  const events = [];
  const trace = (from,to,label,hex='',detail='',status='ok',ch) => {
    events.push({us:clock.now/1000,from,to,label,hex,detail,status,...(ch?{ch}:{})});
  };
  const display = video(clock,{...active,camera:{on:active.camera,phi:()=>s.angle}},trace,p.id,t,fault);
  trace(5,2,'VBAT','',s.rail.toFixed(3)+' V');
  trace(5,9,'VTX PWR','',vtx?'ON':'OFF',vtx?'ok':'error');

  const slot = 1e9/p.speed;
  let lastRc, gyro;
  const cmd = [0,0,0,0];
  const measuredRpm = [null,null,null,null];
  const port = new TelemetryPort();
  let requests = 0, shots = 0, readings = 0;
  const tick = 125000; // 8 kHz
  const stop = 256000000;
  const packet = crsf(roll/100, throttle/100);
  if (fault==='rc_crc') packet[3] ^= 1;
  for (let ns = slot; ns < stop; ns += slot) {
    clock.at(ns,()=>{
      if (ns===slot) trace(0,7,'ELRS','',p.speed+' Hz',radioPower?'ok':'error');
      // Serialize one byte at a time. The FC never sees the caller's sticks.
      const bytes = new Uint8Array(packet.length);
      for (let i=0;i<packet.length;i++) {
        clock.at(ns + uartNs(i+1,420000),()=>{
          if (tx && radioPower) bytes[i] = packet[i];
          if (i===packet.length-1) {
            lastRc = tx && radioPower ? receiveCrsf(bytes) : null;
            if (ns===slot) trace(7,1,'CRSF 0x16',tx && radioPower ? dump(bytes) : '',
              lastRc ? 'CH1 '+lastRc.ch[0]+' · CH3 '+lastRc.ch[2] : tx && radioPower ? 'CRC ×' : 'RX ×',
              lastRc?'ok':'error');
          }
        });
      }
    });
  }
  clock.at(1334,()=>trace(6,1,'SPI · WHO_AM_I',imu?'F5 FF → xx 47':'F5 FF → xx FF',
    'ICM-42688-P',imu?'ok':'error'));

  // In the final 8 ms only one channel is polled every 2 ms. The byte
  // stream contains no index. Never sum an incomplete set as if it were valid.
  function ask(index, accepted) {
    const start = clock.now;
    if (!port.request(index,start)) throw Error('Virtual Board UART collision');
    const m = s.motors[index];
    const b = kiss({temp:25, volts:s.rail, amps:m.amps, usedMah:m.usedMah, erpm:m.rpm*p.pairs});
    const reply = accepted && !(index===2 && fault==='kiss_m3');
    const end = start+(reply?uartNs(10,115200):1500000);
    clock.at(end,()=>{
      const r = port.receive(reply?b:[],clock.now);
      trace(2,1,'KISS · M'+(index+1),reply?dump(b):'', r ? r.amps.toFixed(2)+' A' : 'Timeout',
        r?'ok':'error',index+1);
    });
  }

  function send(index, u, poll, show) {
    const ch = index+1;
    const word = dshot(u,poll);
    const pin = pulses(word);
    if (fault==='dshot_m3' && index===2) pin[0] = 3750-pin[0];
    clock.at(clock.now+53334,()=>{
      const accepted = signal[index] ? capture(pin) : null;
      if (accepted) cmd[index] = accepted.u;
      if (show) trace(1,2,'DShot300 · M'+ch,hex(word,4),
        accepted ? 'T='+Number(poll)+' · '+pin.join(' ')+' ns' : signal[index]?'CRC ×':'S'+ch+' ×',
        accepted?'ok':'error',ch);
      if (show && signal[index]) events.at(-1).widthNs = pin;
      if (poll) ask(index,accepted?.request);
      if (!accepted) return;
      const rpm = s.motors[index].rpm;
      const frame = response(rpm > 0 ? 6e7/(rpm*p.pairs) : 0, index===2 && fault==='gcr_m3' ? 1 : 0);
      clock.at(clock.now+86000,()=>{
        const received = decodeResponse(frame,p.pairs);
        measuredRpm[index] = received?.rpm ?? null;
        if (show) trace(2,1,'GCR · M'+ch,hex((frame ^ frame>>>1)&0xfffff,5),
          received ? received.rpm+' RPM' : 'GCR / CRC ×',received?'ok':'error',ch);
      });
    });
  }

  for (let ns=tick;ns<=stop;ns+=tick) {
    clock.until(ns);
    plant.advance(cmd);
    if (ns===tick || ns===stop) {
      // Example 12-bit ADC, Vref 3.3 V and resistor ratio 11:1.
      const adc = Math.round(clamp(s.rail/36.3)*4095);
      trace(5,1,'BEC · ADC',hex(adc,3),(adc*36.3/4095).toFixed(3)+' V · VBAT',s.rail>36.3?'warn':'ok');
    }
    if (!imu || ns===stop) continue;
    const b = sampleImu(p,s);
    clock.at(ns+10000,()=>{
      readings++;
      gyro = readGyro(p,b);
      if (ns===tick || ns===stop-tick) trace(6,1,'SPI · 9D',dump(b),'ω '+gyro.toFixed(4)+' rad/s');
    });
    if (ns%250000 || !lastRc || gyro === undefined) continue;
    // Low gain controller on a restrained roll fixture. Neither Betaflight
    // nor flight arming is called by this offline signal generator.
    const delta = clamp(.09*lastRc.roll - .012*gyro, -.12, .12);
    const poll = ns>=stop-8000000 && ns%2000000===0 ? requests++ : -1;
    for (let i=0;i<4;i++) {
      const u = lastRc.throttle * (1 - 2*delta*Math.sign(p.axes[i]));
      send(i,clamp(u),poll===i,shots===0 || poll===i);
    }
    shots++;
  }
  if (!shots) trace(1,2,'DShot300','','TX ×','error');
  trace(2,3,'R-L','',s.escAmps.toFixed(3)+' A',phase.every(Boolean)&&shots?'ok':'error');
  trace(3,4,'ω · Q','',s.motors.map(v=>v.rpm.toFixed(0)).join(' / ')+' RPM',
    fault==='blade_m3'?'warn':'ok');
  trace(4,6,'T · τ','',s.thrustN.toFixed(3)+' N · '+s.moment.toFixed(5)+' N·m');
  return {events, metrics:{
    volts:s.rail, cellV:s.cellV, amps:s.amps, escAmps:s.escAmps,
    reportedAmps:port.total(), kissAmps:port.channels.map(r=>r?.amps??null),
    measuredRpm, rpm:s.motors.map(m=>m.rpm), thrustN:s.thrustN,
    usedMah:s.usedMah, gyro:gyro??null, angle:s.angle, shots, readings, requests, ...display(),
  }};
}
