// A bench never owns a world, a Pilot stream, a stick source or a damage log.
// The real FC runs on a private copy of this board's firmware directory. A
// crash, timeout or Back before verification leaves the flight EEPROM intact.
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { videoProfile } from '../../src/betaflight/videoProfile.js';
import { Engine } from './engine.mjs';
import { mspPort, neutral } from './contract.mjs';
import { ensureHd, firmwareKey, videoStorage } from './hd-profile.mjs';
import { prepareQuad, workshopStem } from './profiles.mjs';
import { previousTuning, exportTuning, fileFor, portable } from './bench-transfer.mjs';
import { BF_TAG } from './paths.mjs';
import { withSitl } from './sitl-client.mjs';

export class BenchError extends Error {}

async function memory(dir) {
  const name = join(dir,'eeprom.bin');
  try {
    if (!(await lstat(dir)).isDirectory()) throw new BenchError('Проверьте папку памяти контроллера.');
    const stat = await lstat(name);
    if (!stat.isFile() || stat.size !== 32768) throw new BenchError('Не удалось прочитать полный образ памяти платы.');
    const bytes = await readFile(name);
    if (bytes.length !== stat.size) throw new BenchError('Размер памяти изменился. Повторите проверку.');
    return bytes;
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}
async function atomic(name, bytes) {
  const temp = name + '.' + randomUUID();
  await writeFile(temp, bytes, {flag:'wx', mode:0o600, flush:true});
  try { await rename(temp, name); }
  finally { await rm(temp, {force:true}); }
}

// MSP 1.48. Snapshot every byte in the active tuning/OSD groups for the
// reboot comparison. Decode the displayed values with their real field widths.
async function snapshot(request, video) {
  const version = await request(3);
  const api = await request(1);
  if (version.subarray(4,4+version[3]).toString() !== BF_TAG || api[1] !== 1 || api[2] !== 48) {
    throw new BenchError('Версия Betaflight несовместима с этим стендом.');
  }
  const status = await request(150);
  const pid = await request(112), rates = await request(111), filters = await request(92);
  const advanced = await request(94), sliders = await request(140);
  const osd = await request(84), canvas = await request(189);
  let profile = 10 + osd[7] * 2;
  profile += 1 + osd[profile]; // statistics
  profile += 1 + osd[profile] * 2; // timers
  profile += 8; // warning masks, warning count, number of OSD profiles
  if (status.length < 15 || (status[6] & 1) || pid.length !== 15 || rates.length !== 24 ||
      filters.length !== 56 || advanced.length !== 61 || sliders.length !== 53 || !osd[profile] ||
      osd[1] !== (video.hd ? 3 : 1) || canvas[0] !== video.cols || canvas[1] !== video.rows) {
    throw new BenchError('Проверьте профиль платы и формат OSD. Стенд остановлен.');
  }
  const profiles = {pid:status[10]+1, rates:status[14]+1, osd:osd[profile]};
  const values = {
    'Профиль PID':profiles.pid, 'Профиль Rates':profiles.rates, 'Профиль OSD':profiles.osd,
    'Тип Rates':['Betaflight','Raceflight','KISS','Actual','Quick'][rates[22]] ?? rates[22],
  };
  for (const [i,axis] of ['Roll','Pitch','Yaw'].entries()) {
    for (const [k,name] of ['P','I','D'].entries()) values[axis+' '+name] = pid[i*3+k];
    values[axis+' FF'] = advanced.readUInt16LE(32+i*2);
    values[axis+' D Max'] = advanced[39+i];
    values[axis+' Expo'] = (rates[[1,13,10][i]] / 100).toFixed(2);
    const rc = rates[[0,12,11][i]], max = rates[2+i];
    if (rates[22] === 3) {
      values[axis+' Center'] = rc*10+' °/с';
      values[axis+' Max'] = max*10+' °/с';
    } else {
      values[axis+' RC Rate'] = (rc/100).toFixed(2);
      values[axis+' Rate'] = (max/100).toFixed(2);
    }
    values[axis+' Limit'] = rates.readUInt16LE(16+i*2)+' °/с';
  }
  for (const [name, offset] of Object.entries({
    'Yaw LPF':3,'D-term LPF 1':1,'D-term LPF 2':26,'Gyro LPF 1':20,'Gyro LPF 2':22,
    'Gyro LPF Min':29,'Gyro LPF Max':31,'D-term LPF Min':33,'D-term LPF Max':35,
    'Dyn Notch Min':41,'Dyn Notch Max':45,
  })) values[name] = filters.readUInt16LE(offset)+' Гц';
  values['RPM Min'] = filters[44]+' Гц';
  values['PID Master'] = sliders[1]+' %';
  values['TPA'] = advanced[58]+' %';
  values['Throttle Limit'] = rates[15]+' %';
  values['Throttle Expo'] = (rates[7]/100).toFixed(2);
  const groups = {PID:pid, Rates:rates, Filters:filters, 'PID Advanced':advanced, Sliders:sliders, OSD:osd};
  return { profiles, values, groups };
}
function equal(a,b) {
  return Object.keys(a.groups).every(k => a.groups[k].equals(b.groups[k])) &&
    a.profiles.pid === b.profiles.pid && a.profiles.rates === b.profiles.rates;
}
function summary(now, previous, video) {
  const values = Object.entries(now.values).map(([name,value]) => ({name,value}));
  const changes = values.filter(({name,value}) => previous.values[name] !== value)
    .map(({name,value}) => ({name,before:previous.values[name] ?? '—',after:value}));
  const groups = Object.keys(now.groups).filter(k => !now.groups[k].equals(previous.groups[k]));
  if (groups.includes('OSD')) {
    const n = Math.min(now.groups.OSD[7],previous.groups.OSD[7]);
    let changed = 0;
    for (let i=0; i<n; i++) {
      const offset = 10 + i*2;
      if (now.groups.OSD.readUInt16LE(offset) !== previous.groups.OSD.readUInt16LE(offset)) changed++;
    }
    if (changed) changes.push({name:'OSD · изменено элементов',before:0,after:changed});
  }
  // Bytes that don't have a UI label are still compared. Never imply that an
  // unchanged visible subset means all settings stayed the same.
  if (!changes.length && groups.length) changes.push({name:groups.join(', '),before:'Исходные',after:'Изменено'});
  return { firmware:BF_TAG, profiles:now.profiles, video:video.hd ? 'HD' : 'PAL', backup:true, values, changes, groups };
}

export class BenchController {
  constructor(paths, selected) {
    this.paths = paths;
    this.selected = selected;
    this.video = videoProfile(selected.id, selected.build?.hd);
  }
  async start() {
    await mkdir(this.paths.data, {recursive:true, mode:0o700});
    const {id,build} = this.selected;
    const data = await realpath(this.paths.data);
    const stem = build ? workshopStem(id,build) : 'quadro-'+id;
    const { dir, palSeed } = build ? {dir:join(data,'models','workshop',stem)} : await videoStorage(data,id);
    this.stage = await mkdtemp(join(data,'.bench-'));
    const key = firmwareKey(dir,id,stem);
    this.live = join(data,key);
    this.copy = join(this.stage,key);
    this.quadPath = await prepareQuad({dir, palSeed, build, ofs:this.paths.ofs, droneId:id});
    this.original = await memory(this.live);
    this.expected = this.original;
    if (this.original) {
      await mkdir(this.copy, {mode:0o700});
      await writeFile(join(this.copy,'eeprom.bin'), this.original, {mode:0o600});
      const seed = await readFile(join(this.live,'betaflight.diff'));
      await writeFile(join(this.copy,'betaflight.diff'), seed, {mode:0o600});
    }
    this.before = await this.boot();
    this.backup = await memory(this.copy);
    if (!this.backup) throw new BenchError('Не удалось получить резервную копию. Изменения заблокированы.');
    await atomic(join(this.stage,'original.bin'),this.backup);
    const out = summary(this.before,this.before,this.video);
    // An existing target profile always wins. Only offer migration to a new seed.
    if (build && !this.original) {
      this.source = await previousTuning(data, build);
      if (this.source) {
        const changed = Object.keys(portable).filter(k=>!this.source.groups[k].equals(this.before.groups[k]));
        if (changed.length) out.transfer = {from:this.source.from,changed};
        else this.source = null;
      }
    }
    return out;
  }
  async boot() {
    if (this.cancelled) throw new BenchError('Стенд закрыт.');
    if (!this.engine) {
      this.engine = new Engine({...this.paths,data:this.stage});
      await this.engine.connect();
    }
    const engine = this.engine;
    const reply = await engine.call('load', {quadPath:this.quadPath, mode:1, seed:42, keepAlive:true},75000);
    engine.loaded = true;
    this.port = mspPort(reply.configuratorAddress);
    // OFS reserves a different EEPROM suffix per simultaneous local simulator.
    // Refuse to publish a temporary -sN to a different flight slot.
    if (this.port !== 5761) throw new BenchError('Основной слот Betaflight занят. Закройте второй симулятор и повторите.');
    await engine.call('setSticks',neutral());
    for (let motor=0; motor<4; motor++) await engine.call('injectFault',{motorFailure:{motor,scale:0}});
    const state = await this.advance(4.5);
    if (this.video.hd && await ensureHd({ id:this.selected.id, port:this.port, advance:this.advance,
      state, video:this.video })) await this.advance(3.5);
    return this.read();
  }
  advance = async seconds => {
    const state = await this.engine.call('run',{seconds},seconds > 1 ? 45000 : 10000);
    if (state.running || [state.motorCmd,state.motorRpm].some(a => a.length !== 4 || a.some(n => n !== 0))) {
      throw new BenchError('Контроль остановки моторов не пройден. Стенд отключён.');
    }
    return state;
  };
  read() {
    return withSitl(this.port,this.advance,request => snapshot(request,this.video));
  }
  async transfer() {
    if (!this.source || this.original || this.verified) throw new BenchError('Перенос недоступен для этой платы.');
    const { groups } = this.source;
    const current = await this.read();
    if (!equal(current,this.before)) throw new BenchError('Параметры уже менялись. Перезапустите стенд для переноса.');
    await withSitl(this.port,this.advance,async request=>{
      for (const [key,[cmd]] of Object.entries(portable)) await request(cmd,groups[key]);
      await request(250);
    });
    const target = await this.read();
    for (const key of Object.keys(portable)) {
      if (!groups[key].equals(target.groups[key])) throw new BenchError('Настройки несовместимы. Перенос отменён.');
    }
    return this.verify();
  }
  async remember(snapshot) {
    const build = this.selected.build;
    if (!build || this.cancelled) return;
    try { await atomic(fileFor(this.paths.data,build),exportTuning(build,snapshot)); }
    catch { console.warn('[bench] No portable settings copy, verified EEPROM is unaffected.'); }
  }
  async verify() {
    await this.advance(.5);
    const wanted = await this.read();
    const actual = await this.boot(); // Reload from EEPROM, never trust a Save notification.
    if (!equal(wanted, actual)) {
      const error = new BenchError('После перезапуска значения отличаются. Исходная память сохранена. Откройте стенд и нажмите Save в Betaflight.');
      error.unsaved = true;
      throw error;
    }
    const image = await memory(this.copy);
    if (!image) throw new BenchError('Память платы недоступна после повторного запуска.');
    await this.publish(image);
    this.verified = actual;
    await this.remember(actual);
    return summary(actual,this.before,this.video);
  }
  async restore() {
    await this.shutdown();
    const backup = await readFile(join(this.stage,'original.bin'));
    if (!backup.equals(this.backup)) throw new BenchError('Копия повреждена. Восстановление отменено.');
    await atomic(join(this.copy,'eeprom.bin'),backup);
    const actual = await this.boot();
    if (!equal(this.before,actual)) throw new BenchError('Сверка с копией не прошла. Исходная память сохранена.');
    if (this.verified) await this.publish(this.original || backup);
    if (this.verified) await this.remember(actual);
    return summary(actual,this.verified || this.before,this.video);
  }
  async publish(bytes) {
    const current = await memory(this.live);
    if (this.expected ? !this.expected.equals(current || Buffer.alloc(0)) : current !== null) {
      throw new BenchError('Настройки этой сборки уже изменены другим процессом. Откройте стенд заново.');
    }
    if (this.cancelled || current?.equals(bytes)) return;
    if (!current) {
      await mkdir(this.live,{recursive:true,mode:0o700});
      await atomic(join(this.live,'betaflight.diff'),await readFile(join(this.copy,'betaflight.diff')));
    }
    if (!this.verified) await atomic(join(this.live,'pre-bench.bin'),this.original || this.backup);
    if (this.cancelled) return;
    await atomic(join(this.live,'eeprom.bin'),bytes);
    this.expected = bytes;
  }
  cancel() { this.cancelled = true; this.engine?.cancel(); }
  async shutdown() {
    await this.engine?.close();
    this.engine = null;
  }
  async close() {
    await this.shutdown();
    if (this.stage) await rm(this.stage, {recursive:true, force:true});
  }
}
