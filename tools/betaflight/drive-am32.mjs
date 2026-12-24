// Four AM32 v2.22 host processes, with independent flash and BLDC state.
// Reference load bench, not a bypass for the Betaflight flight stack.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';

const duration = 864; // 8.64 simulated seconds, each block is 20 DShot300 frames.
const limits = [[10,42], [16,48], [50,150], [1,10]];
const profiles = {
  // Numerical reference parameters from am32-firmware/ESCSim commit
  // 0081edb0199d973474f7839a40dd4de40e435744 (GPLv3), SITL/models/
  // vimdrones_nano_2216.json and racer_5inch.json. Replace Q/omega² only.
  '2216': {
    motor: {kv:944, poles:14, resistance:0.0625, inductance:15e-6,
      inertia:33.5e-6, damping:15e-6, static_friction:0.002},
    battery: {voltage:12.4, resistance:0.1175, capacitance:0.002,
      sink_resistance:0.35, sink_current_max:0.9},
    sequence:[520,1040,650],
  },
  racer: {
    motor: {kv:1750, poles:14, resistance:0.025, inductance:8e-6,
      inertia:8e-6, damping:5e-7, static_friction:0.002},
    battery: {voltage:25.2, resistance:0.01},
    sequence:[285,435,315],
  },
};

export function driveFrame(command) {
  if (!Number.isInteger(command) || (command !== 0 && (command < 48 || command > 2047))) {
    throw Error('AM32 · неверный уровень DShot');
  }
  const value = command << 1;
  return (value << 4) | (~(value ^ (value >> 4) ^ (value >> 8)) & 15);
}

function motorLine(motor) {
  const values = [motor?.timing, motor?.pwm, motor?.start, motor?.brake];
  if (!values.every((x,i) => Number.isInteger(x) && x >= limits[i][0] && x <= limits[i][1])) {
    throw Error('AM32 · неверные настройки ESC');
  }
  return values.join(' ');
}

function throttle(sequence, step) {
  if (step < 260 || step >= 690) return 0;
  return sequence[step < 380 ? 0 : step < 540 ? 1 : 2];
}

function decode(profile, text) {
  const points = [[0,0,profile.battery.voltage,0,0]], loss = [];
  let replies = 0, dropped = 0, faults = 0;
  const lines = text.trim().split(/\r?\n/);
  if (lines.length !== duration) throw Error('AM32 · неполная запись');
  for (let i = 0; i < lines.length; ++i) {
    const row = lines[i].split(' ');
    const [us,rpm,volts,amps,n,d,err] = row.slice(1).map(Number);
    if (row.length !== 8 || row[0] !== 'Q' || us !== (i+1)*10000 ||
        ![rpm,volts,amps].every(Number.isFinite) || Math.abs(rpm)>100000 ||
        volts<0 || volts>100 || Math.abs(amps)>5000 ||
        ![n,d,err].every(x => Number.isInteger(x) && x>=0 && x<=duration*20) ||
        n<replies || d<dropped || err<faults) throw Error('AM32 · повреждена телеметрия');
    replies=n; dropped=d;
    if (err>faults) {
      // The reported time is the end of the first 10 ms block with a new fault.
      if (err>256) throw Error('AM32 · превышен лимит ошибок синхронизации');
      for (let j=faults; j<err; j++) loss.push(us/1e6);
      faults=err;
    }
    points.push([us/1e6, Math.round(rpm), Math.round(volts*1000)/1000,
      Math.round(amps*1000)/1000, throttle(profile.sequence,i)]);
  }
  if (!replies) throw Error('AM32 · нет ответов BDShot');
  return {points, loss, replies, dropped};
}

function sample(binary, dir, input, profile, signal, progress) {
  signal.throwIfAborted();
  const env = {LC_ALL:'C'};
  for (const key of ['SystemRoot','WINDIR','TEMP','TMP','TMPDIR']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return new Promise((resolve,reject) => {
    const child = spawn(binary, ['--config','motor.json','--speedup','0','--exit-on-reset'],
      {cwd:dir, env, windowsHide:true, stdio:['pipe','pipe','pipe']});
    let output='', failure, seen=0;
    const stop = reason => {
      failure ||= reason;
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    };
    const abort = () => stop(signal.reason || Error('AM32 · отменено'));
    signal.addEventListener('abort',abort,{once:true});
    const cleanup = () => stop(Error('AM32 · выход из клиента'));
    process.once('exit',cleanup);
    child.once('error', () => stop(Error('AM32 · не удалось запустить процесс')));
    child.stdin.on('error', () => stop(Error('AM32 · канал записи недоступен')));
    child.stdout.on('error', () => stop(Error('AM32 · канал чтения недоступен')));
    child.stderr.on('error', () => stop(Error('AM32 · канал диагностики недоступен')));
    child.stderr.resume(); // Verbose firmware fault dumps can be large.
    child.stdout.setEncoding('ascii');
    child.stdout.on('data', chunk => {
      if (output.length + chunk.length > 128*1024) stop(Error('AM32 · запись слишком велика'));
      else {
        output += chunk;
        seen += chunk.split('\n').length - 1;
        try { progress?.(Math.min(1,seen/duration)); } catch (error) { stop(error); }
      }
    });
    child.once('close',code => {
      signal.removeEventListener('abort',abort);
      process.removeListener('exit',cleanup);
      if (failure) return reject(failure);
      if (code !== 0) return reject(Error('AM32 · ошибка процесса (' + code + ')'));
      try {resolve(decode(profile,output));} catch (error) {reject(error);}
    });
    child.stdin.end(input);
  });
}

// binary must be the previously verified native runtime path. Never accept
// it or the motor JSON, duration or raw command words from a renderer.
export async function runAM32({binary,motors,kQ,signal,profile='2216',onProgress}) {
  if (typeof binary !== 'string' || !isAbsolute(binary) || !Array.isArray(motors) ||
      motors.length!==4 || !['2216','racer'].includes(profile)) throw Error('AM32 · проверьте стенд');
  const settings = Array.from(motors,motorLine);
  const loads = Array.isArray(kQ) ? [...kQ] : new Array(4).fill(kQ);
  if (loads.length!==4 || !loads.every(x=>Number.isFinite(x) && x>=1e-10 && x<=1e-5)) {
    throw Error('AM32 · неверная нагрузка винта');
  }
  const cfg = profiles[profile], batch = new AbortController();
  const cancel = AbortSignal.any([batch.signal,AbortSignal.timeout(540000),...(signal?[signal]:[])]);
  cancel.throwIfAborted();
  const root = await mkdtemp(join(tmpdir(),'quadro-esc-'));
  const tasks = settings.map(async (line,index) => {
    const dir = join(root,String(index+1));
    await mkdir(dir,{mode:0o700});
    const load = loads[index];
    await writeFile(join(dir,'motor.json'),JSON.stringify({
      motor:{...cfg.motor,load_k_omega2:load}, battery:cfg.battery,
    }), {flag:'wx',mode:0o600});
    let input = line + '\n';
    for (let step=0; step<duration; step++) {
      const frame = driveFrame(throttle(cfg.sequence,step));
      input += frame + ' 20 ' + cfg.battery.voltage + ' ' + load + '\n';
    }
    return () => sample(binary,dir,input,cfg,cancel,
      onProgress ? completed => onProgress((index+completed)/4) : null);
  });
  try {
    // Bound laptop CPU demand by serialising independent bench runs.
    // Each starts with the same virtual clock and a separate supply.
    // Only the OFS co-simulation requires four concurrent processes.
    const recordings = [];
    for (const run of await Promise.all(tasks)) recordings.push(await run());
    return recordings;
  } finally {
    batch.abort();
    await Promise.allSettled(tasks);
    await rm(root,{recursive:true,force:true,maxRetries:4,retryDelay:120});
  }
}
