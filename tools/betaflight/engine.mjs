import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { once } from 'node:events';
import grpc from '@grpc/grpc-js';
import loader from '@grpc/proto-loader';
import { profileIssues } from '../../src/betaflight/workshopProfile.js';
import { videoProfile } from '../../src/betaflight/videoProfile.js';
import { ensureHd, videoStorage } from './hd-profile.mjs';
import { nativeEnv } from './paths.mjs';
import { prepareQuad, profileInfo, workshopStem } from './profiles.mjs';
import { prepareWorld } from './world.mjs';
import { modelId, mspPort, neutral } from './contract.mjs';
import { accepts, parseDrive } from '../../src/hangar/driveConfig.js';
import { FlightDamage } from './damage.mjs';
import { EnergyAccount, parseEnergy } from './energy.mjs';

// This is an allow-list, not a way to select native commands or paths.
// Every OFS process gets a private cwd. Rewrite only while idle, between loads.
export function driveInput(id, build, drive) {
  if (drive == null) return null;
  const profile = parseDrive(drive);
  if (!accepts(id,build,profile.blades)) throw Error('Drive Lab · проверьте диаметр и число лопастей');
  const values = profile.motors.flatMap(m => [m.timing,m.pwm,m.start,m.brake]);
  const payload = [4, profile.blades, ...values].join(' ');
  return {profile, payload};
}

// One owned OFS server. The renderer never chooses executable paths or gRPC methods.
export class Engine {
  constructor(paths) {
    this.paths = paths;
    this.streams = new Set();
    this.calls = new Set();
  }

  async connect() {
    const { data, sim, proto } = this.paths;
    await mkdir(data, { recursive:true, mode:0o700 });
    this.work = await mkdtemp(join(data, 'run-'));
    const portFile = join(this.work, 'port');
    const env = {...nativeEnv(this.paths), QUADRO_DRIVE_WORK:this.work};
    // Only the isolated local stand can supply this nativePaths flag. The
    // normal bridge never takes it from a renderer or network request.
    if (this.paths.driveFirmwareStand === true) env.QUADRO_DRIVE_AM32 = this.paths.am32;
    const child = this.child = spawn(sim, [
      '--listen', '127.0.0.1:0', '--port-file', portFile, '--data-dir', data,
    ], { cwd:this.work, windowsHide:true, env, stdio:['ignore','ignore','pipe'] });
    this.onExit = () => { if (child.exitCode == null) child.kill('SIGTERM'); };
    process.once('exit', this.onExit);
    child.stderr.on('data', chunk => { this.lastLog = ((this.lastLog || '') + chunk).slice(-2000); });
    child.on('error', e => { this.error = e; });
    child.once('exit', code => {
      this.error ??= new Error('ofs-sim closed (' + code + ') ' + (this.lastLog || ''));
    });
    let port;
    for (let i=0; i<200; i++) {
      if (this.cancelled) throw new Error('Pilot left');
      if (this.error) throw this.error;
      port = Number(await readFile(portFile, 'utf8').catch(() => ''));
      if (port) break;
      await sleep(50);
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('ofs-sim port timeout');
    const { Sim } = grpc.loadPackageDefinition(loader.loadSync(proto, {
      defaults:true, longs:Number, enums:Number, keepCase:false,
    })).ofs.v1;
    this.client = new Sim('127.0.0.1:' + port, grpc.credentials.createInsecure(), { 'grpc.enable_http_proxy':0 });
    const hello = await this.call('handshake', {protocolVersion:18});
    if (hello.protocolVersion !== 18) throw new Error('Expected OFS protocol 18');
    return hello;
  }

  call(name, message = {}, ms = 10000) {
    // OFS clears *all* overrides when the USB controller returns.
    // Re-apply permanent damage serially before resuming the stick stream.
    if (name === 'clearFaults' && this.damage) return this.syncDamage(true);
    return this.request(name, message, ms);
  }

  request(name, message = {}, ms = 10000) {
    if (this.cancelled && name !== 'unload') return Promise.reject(new Error('Pilot left'));
    return new Promise((resolve, reject) => {
      const rpc = this.client[name](message, {deadline:Date.now()+ms}, (err, result) => {
        this.calls.delete(rpc);
        if (err) reject(err);
        else resolve(result);
      });
      this.calls.add(rpc);
    });
  }

  syncDamage(clear = false) {
    const active = this.damage.faults();
    const pending = [];
    if (clear) this.applied = {};
    for (const [k, item] of Object.entries(active)) {
      const signature = JSON.stringify(item);
      if (this.applied[k] === signature) continue;
      this.applied[k] = signature;
      pending.push(item);
    }
    if (!pending.length && !clear) return;
    this.updating = (this.updating || Promise.resolve()).then(async () => {
      if (clear) await this.request('clearFaults');
      for (const item of pending) await this.request('injectFault', item);
    });
    return this.updating;
  }

  sampleDamage(state, failed) {
    if (!this.damage) return;
    this.damage.tick(state);
    if (this.damage.energy) state.energy = this.damage.energy.snapshot();
    this.syncDamage()?.catch(failed);
    const stamp = this.damage.snapshot();
    if (stamp) state.hangar = stamp;
  }

  cancel() {
    this.cancelled = true;
    for (const rpc of this.calls) rpc.cancel();
    this.stopStreams();
  }

  // A distinct entry point prevents older engines with a three-argument load()
  // from silently discarding an installed camera/VTX and starting factory HD.
  async loadWorkshop({ id, build, energy }, world, realtime = true) {
    if (!build || build.id !== id) throw Error('SITL · missing Workshop build');
    const boot = await this.load(id, world, realtime, build, energy);
    const issues = profileIssues(build, boot.profile);
    if (issues.length) throw Error('SITL · profile mismatch · ' + issues.join(', '));
    // Check an actual FC sample, not just the requested video setting. An
    // explicitly disabled OSD need not produce a frame during calibration.
    const frame = await this.call('getOsd');
    const { cols, rows } = boot.profile;
    if (frame.present && (frame.cols !== cols || frame.rows !== rows ||
        frame.cells?.length !== cols * rows)) {
      throw Error('SITL · OSD ' + frame.cols + '×' + frame.rows + ' ≠ ' + cols + '×' + rows);
    }
    return boot;
  }

  async load(id, data, realtime = true, build, energy) {
    this.stopStreams();
    if (this.updating) await this.updating;
    const droneId = modelId(id);
    const drive = driveInput(droneId, build, data.driveLab);
    const stand = this.paths.driveFirmwareStand === true;
    const pack = parseEnergy(energy,build);
    if (stand && pack) throw Error('Energy Lab · личная АКБ недоступна на стенде прошивки');
    let account = this.damage?.energy;
    if (this.damage && JSON.stringify(account?.pack) !== JSON.stringify(pack)) {
      throw Error('Energy Lab · замена АКБ требует нового вылета');
    }
    if (pack) account ??= new EnergyAccount(pack);
    if (stand && (realtime || !drive || !this.paths.am32)) throw Error('AM32 · требуется автономный стенд');
    for (const name of ['drive4.in','drive4.out']) await rm(join(this.work, name), {force:true});
    if (drive) await writeFile(join(this.work,'drive4.in'), drive.payload, {flag:'wx', mode:0o600});
    const video = this.video = videoProfile(droneId, build?.hd);
    const { dir, palSeed } = build
      ? {dir:join(this.paths.data, 'models', 'workshop', workshopStem(droneId, build)), palSeed:false}
      : await videoStorage(this.paths.data, droneId);
    await mkdir(dir, {recursive:true, mode:0o700});
    const worldPath = await prepareWorld({dir, data});
    const quadPath = await prepareQuad({dir, palSeed, build, energy:account?.model(), ofs:this.paths.ofs, droneId, groundOffset:data.groundOffset});
    const reply = await this.call('load', {
      quadPath, worldPath, seed:42, mode:realtime ? 2 : 1, overrunPolicy:1,
      openLoopFc:false, stabilize:false, keepAlive:true,
    }, 75000);
    this.loaded = true;
    if (drive && await readFile(join(this.work,'drive4.out'),'utf8').catch(() => '') !== drive.payload) {
      throw Error('Drive Lab · OFS не подтвердил профиль ESC');
    }
    const port = mspPort(reply.configuratorAddress); // no serial endpoint means no SITL
    await this.call('setSticks', neutral());
    // Start the sim clock disarmed. Do not spend race countdown time booting the FC.
    let state;
    const advance = async seconds => {
      if (!stand) return (state = await this.call('run', {seconds}, 45000));
      // Yield regularly during an offline run for cancellation and feedback.
      let ticks = Math.round(seconds * 8000);
      do {
        const batch = Math.min(ticks, 2000);
        state = await this.call('run',{seconds:batch / 8000},45000);
        this.paths.driveProgress?.(state.timeS);
        ticks -= batch;
      } while (ticks > 0);
      return state;
    };
    if (video.hd) {
      await advance(3.5);
      const rebooted = await ensureHd({ id:droneId, port, advance, state, video });
      // Keep ordinary lockstep runs exactly 4.5s, including MSP exchanges.
      const rest = rebooted ? 3.5 : 4.5 - state.timeS;
      if (rest > 0) await advance(rest);
    } else await advance(4.5);
    if (state.motorCmd.length !== 4 || !state.radio?.linkUp) throw new Error('FC or CRSF not ready');
    if (build?.hangar?.enabled) {
      // The socket validates an immutable airframe. A new spawn is not a
      // repair, and calibration time must not contribute to component wear.
      this.damage ??= new FlightDamage(build,account);
      this.damage.start(state);
      this.hangar = this.damage.hangar;
      this.applied = {};
      await this.syncDamage();
      state.hangar = this.damage.snapshot(true);
      if (account) state.energy = account.snapshot();
    } else {
      this.hangar = this.damage = undefined;
    }
    const profile = profileInfo(droneId, build);
    if (pack) profile.energy = pack;
    if (drive) profile.driveLab = drive.profile;
    return {port, state, hz:reply.baseHz, profile};
  }

  stream(method, request, receive, failed) {
    const stream = request ? this.client[method](request) : this.client[method]();
    this.streams.add(stream);
    stream.on('data', value => { if (this.streams.has(stream)) receive(value); });
    stream.on('error', e => { if (this.streams.delete(stream)) failed(e); });
    stream.on('end', () => { if (this.streams.delete(stream)) failed(new Error(method+' stream ended')); });
    return stream;
  }

  listen(receive, failed) {
    this.stream('watch', {}, e => {
      if (this.damage?.collision(e)) this.syncDamage()?.catch(failed);
      if (e.kind === 3) failed(new Error(e.message));
      else if ([2,4,5,13].includes(e.kind)) receive('event', e);
    }, failed);
    this.stream('streamOsd', {rateHz:this.video.hz}, frame => receive('osd', frame), failed);
    this.pilot = this.stream('pilot', null, state => {
      this.sampleDamage(state, failed);
      receive('state', state);
    }, failed);
    this.pilot.write({sticks:neutral(), stateRateHz:120});
  }

  sticks(sticks) {
    if (this.pilot && !this.pilot.destroyed && !this.pilot.writableNeedDrain) this.pilot.write({sticks});
    else if (process.env.QUADRO_BF_DEBUG) {
      import('node:fs').then(fs => {
        try { fs.appendFileSync(process.env.QUADRO_BF_DEBUG_FILE || '/tmp/quadro-dbg-sitl.log',
          JSON.stringify({ wall:Date.now(), k:'drop', th:+(sticks.throttle ?? 0).toFixed(4), arm:sticks.aux?.[0] }) + '\n'); } catch {}
      });
    }
  }

  stopStreams() {
    for (const stream of this.streams) {
      this.streams.delete(stream);
      stream.cancel();
    }
    this.pilot = null;
  }

  async close() {
    this.stopStreams();
    if (this.loaded) await this.call('unload', {}, 4000).catch(() => {});
    this.client?.close();
    const child = this.child;
    if (child?.pid && child.exitCode == null && !child.signalCode) {
      const stopped = once(child, 'exit').catch(() => {});
      child.kill('SIGTERM');
      const timeout = setTimeout(() => child.kill('SIGKILL'), 5000);
      await stopped;
      clearTimeout(timeout);
    }
    if (this.onExit) process.off('exit', this.onExit);
    if (this.work) await rm(this.work, {force:true, recursive:true});
  }
}
