// Fixed local test on an empty virtual field. One temporary Betaflight
// profile, four independent AM32 EEPROMs, no access to the pilot's files.
// The public FirstVDS worker must never route external requests here.
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { withSitl } from './sitl-client.mjs';
import { Engine, driveInput } from './engine.mjs';
import { controls, neutral } from './contract.mjs';

const round = value => Math.round(value * 1000) / 1000;
const world = { spawn:[0,0,0,0], groundOffset:0, boxes:[], grid:null };

async function readChannel(work, index, seconds) {
  const values = (await readFile(join(work, 'drive-m'+index, 'status.txt'), 'utf8')).trim().split(/\s+/);
  const [time, rpm, v, amps, replies, drops, faults] = values.slice(1).map(Number);
  if (values[0] !== 'Q' || values.length !== 8 || Math.abs(time/1e6 - seconds) > .10001 ||
    ![time,rpm,v,amps].every(Number.isFinite) || Math.abs(rpm) > 100000 ||
    ![replies,drops,faults].every(v => Number.isSafeInteger(v) && v >= 0) || !replies) {
    throw Error('Drive Lab · нет подтверждения DShot M'+index);
  }
  return {replies, drops, faults};
}

export async function runLockstep({paths, settings, signal, id, onProgress}) {
  if (!paths?.am32 || !['type-r','void'].includes(id)) throw Error('Drive Lab · нужен стенд 5″');
  const drive = driveInput(id, null, settings);
  if (!drive) throw Error('Drive Lab · не задан профиль ESC');
  const timeout = AbortSignal.timeout(360000);
  const abort = signal ? AbortSignal.any([signal,timeout]) : timeout;
  abort.throwIfAborted();
  const start = Date.now();
  await mkdir(paths.root,{recursive:true, mode:0o700});
  const data = await mkdtemp(join(paths.root,'.drive-'));
  const driveProgress = seconds => onProgress?.(Math.min(0.7, seconds * 0.7 / 4.5));
  const engine = new Engine({...paths, data, driveFirmwareStand:true, driveProgress});
  const stop = () => engine.cancel();
  abort.addEventListener('abort',stop,{once:true});
  try {
    abort.throwIfAborted();
    onProgress?.(0);
    await engine.connect();
    const boot = await engine.load(id,{...world,driveLab:drive.profile},false);
    if (boot.hz !== 8000 || boot.state.motorCmd.some(x => x !== 0)) throw Error('Drive Lab · нет DISARM');
    const points = [], currentA = [], volts = [], commands = [];
    function record(state) {
      const row = [state.timeS - boot.state.timeS, ...state.motorRpm];
      if (row.length !== 5 || ![...row, ...state.motorCmd, state.batteryVoltageV,
        state.batteryCurrentA].every(Number.isFinite)) throw Error('Drive Lab · неверный пакет OFS');
      onProgress?.(0.7 + 0.3 * points.length / 16);
      points.push(row.map(round));
      currentA.push(round(state.batteryCurrentA));
      volts.push(round(state.batteryVoltageV));
      commands.push(state.motorCmd.map(round));
    }
    record(boot.state);
    let frame = boot.state, telemetry;
    // Query only our own temporary FC, inside the last 200 ms at 18% throttle.
    // Charge UART time to the same fixed run. Keep the 100 ms graph cadence.
    async function snapshot() {
      let ticks = 0;
      const channels = await withSitl(boot.port, async seconds => {
        abort.throwIfAborted();
        if (seconds !== 0.01 || ticks >= 20) throw Error('Virtual Board · MSP 139 timeout');
        frame = await engine.call('run',{seconds},30000);
        if (++ticks % 10 === 0) record(frame);
      }, async request => {
        const row = await request(139);
        if (row.length !== 53 || row[0] !== 4) throw Error('Virtual Board · MSP 139');
        return Array.from({length:4}, (_, i) => {
          const off = 1 + i * 13;
          const rpm = row.readUInt32LE(off), invalid = row.readUInt16LE(off + 4);
          if (invalid > 10000) throw Error('Virtual Board · MSP invalid%');
          return {rpm, invalid, currentCa:row.readUInt16LE(off + 9)};
        });
      });
      telemetry = {atMs:Math.round((frame.timeS-boot.state.timeS)*1000), channels};
      while (ticks < 20) {
        abort.throwIfAborted();
        const n = 10 - ticks % 10;
        frame = await engine.call('run',{seconds:n/100},30000);
        ticks += n;
        record(frame);
      }
    }
    for (const [arm, throttle, count] of [[true,0,5],[true,.10,4],[true,.18,4],[false,0,3]]) {
      await engine.call('setSticks',controls({...neutral(),arm,angle:true,throttle}));
      for (let i=0; i<count; i++) {
        if (throttle === .18 && i === 2) {
          await snapshot();
          break;
        }
        abort.throwIfAborted();
        frame = await engine.call('run',{seconds:.1},30000);
        record(frame);
      }
    }
    if (!commands.some(m => m.every(x => x>0)) || frame.motorCmd.some(x => x!==0)) {
      throw Error('Drive Lab · цикл ARM/DISARM не подтверждён');
    }
    const meta = await Promise.all([1,2,3,4].map(i => readChannel(engine.work,i,frame.timeS)));
    return {
      fixture:id, telemetry, elapsedMs:Date.now()-start, points, currentA, volts, commands,
      loss:meta.map(m => m.faults), replies:meta.map(m => m.replies), dropped:meta.map(m => m.drops),
    };
  } finally {
    abort.removeEventListener('abort',stop);
    await engine.close();
    if (!engine.child?.pid || engine.child.exitCode!==null || engine.child.signalCode) {
      await rm(data,{recursive:true,force:true,maxRetries:4});
    }
  }
}
