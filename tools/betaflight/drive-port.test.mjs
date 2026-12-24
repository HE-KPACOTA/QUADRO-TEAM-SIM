import test from 'node:test';
import assert from 'node:assert/strict';
import { closeSync, constants, mkdtempSync, openSync, readFileSync, readSync, rmSync, writeSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { driveProtocol, openDrivePort, pairFromEnv } from './drive-port.mjs';

const hex = data => Buffer.from(data, 'hex');
const connect = hex('244d3c006868244d3c00f5f5');
const selectM2 = hex('2f3700000101b821');
const read = hex('2f3a7e0001305f06');
const close = hex('2f340000010046d2244d3c004444');
const motors = Array.from({ length:4 }, (_,i) => ({ timing:16, pwm:24, start:100+i, brake:10 }));
function packet(command, address, data) {
  const b = Buffer.from([47,command,address >> 8,address & 255,data.length & 255,...data]);
  let sum = 0;
  for (const byte of b) {
    for (let bit = 7; bit >= 0; bit--) {
      const msb = (sum >> 15) ^ ((byte >> bit) & 1);
      sum = (sum << 1) & 0xffff;
      if (msb) sum ^= 0x1021;
    }
  }
  return Buffer.concat([b,Buffer.from([sum >> 8,sum & 255])]);
}
const write = (address,data) => packet(0x3b,address,data);
function settings(p) {
  const b = p.feed(read);
  assert.equal(b.length,56);
  assert.equal(b[53],0);
  return Buffer.from(b.subarray(5,53));
}

test('AM32 Config Tool v2 · fragmented MSP and 4-way, virtual M2-only write, close', () => {
  const changes = [];
  const p = driveProtocol(motors,(state,i) => changes.push([i,state]));
  assert.equal(p.feed(connect.subarray(0,4)).length,0);
  assert.deepEqual(p.feed(connect.subarray(4)),hex('244d3e1068e803e803e803e803000000000000000078244d3e01f504f0'));
  assert.equal(p.snapshot().connected,true);
  assert.deepEqual(p.feed(selectM2),hex('2e37000004062b1406009220'));
  assert.equal(p.feed(hex('2f3a002301401e28')).length,72);
  assert.match(p.feed(hex('2f3a108001208de5')).subarray(5,37).toString(),/QUADRO_AM32_SIM/);
  const bytes = settings(p);
  assert.equal(bytes[25],101);
  bytes[25] = 112;
  const w = write(0x7e00,bytes);
  for (const byte of w.subarray(0,-1)) assert.equal(p.feed(Buffer.from([byte])).length,0);
  assert.equal(p.feed(w.subarray(-1)).at(-3),0);
  assert.equal(changes[0][0],1);
  assert.deepEqual(changes[0][1].map(m=>m.start),[100,112,102,103]);
  changes[0][1][1].start = 93;
  assert.equal(settings(p)[25],112);
  assert.equal(motors[1].start,101);
  assert.deepEqual(p.feed(close),hex('2e3400000100004263244d3e01440045'));
  assert.equal(p.snapshot().connected,false);
  assert.notEqual(p.feed(read).at(-3),0);
  assert.equal(p.snapshot().writes,1);
});

test('Qt EEPROM transaction · partial or reordered chunks, unsupported options and invalid CRC never commit', () => {
  const p = driveProtocol(motors);
  p.feed(connect);
  p.feed(selectM2);
  const base = settings(p);
  const a = Buffer.alloc(256,255);
  a.set(base);
  a[25] = 112;
  const tail = i => write(0x7e00+i*64,Buffer.alloc(256,255));
  const ok = data => assert.equal(p.feed(data).at(-3),0);
  const bad = data => assert.notEqual(p.feed(data).at(-3),0);
  ok(write(0x7e00,a));
  ok(tail(1));
  assert.equal(p.snapshot().writes,0);
  bad(tail(3));
  assert.equal(p.snapshot().motors[1].start,101);
  ok(write(0x7e00,a));
  for (const i of [1,2,3]) ok(tail(i));
  assert.equal(p.snapshot().writes,1);
  assert.equal(settings(p)[25],112);
  for (const [pos,value] of [[17,1],[23,43],[24,60],[25,151],[42,0],[47,1],[0,0]]) {
    const invalid = Buffer.from(base);
    invalid[pos] = value;
    bad(write(0x7e00,invalid));
  }
  for (const cmd of [0x38,0x39,0x3b]) bad(packet(cmd,0x1000,[1]));
  bad(packet(0x37,0,[4]));
  bad(write(0x7e00,base));
  ok(selectM2);
  bad(write(0x7e00,base)); // requires read
  settings(p);
  const corrupt = write(0x7e00,base);
  corrupt[11] ^= 1;
  bad(corrupt);
  assert.equal(p.snapshot().writes,1);
  assert.equal(p.snapshot().motors[1].start,112);
});

test('A rejected draft leaves all four virtual ESCs unchanged', () => {
  const p = driveProtocol(motors, () => { throw Error('unavailable storage'); });
  p.feed(connect);
  p.feed(selectM2);
  const bytes = settings(p);
  bytes[25] = 112;
  assert.notEqual(p.feed(write(0x7e00,bytes)).at(-3),0);
  assert.equal(p.snapshot().writes,0);
  assert.equal(p.snapshot().rejected,1);
  assert.equal(settings(p)[25],101);
});

test('Serial pair and firmware settings input guards', () => {
  for (const value of ['COM7,COM7','COM0,COM1','/dev/tty0','COM1,COM2;x','COM1 COM2','COM2,COM3\n',undefined]) {
    assert.throws(() => pairFromEnv(value));
  }
  assert.deepEqual(pairFromEnv('COM7,COM8'),['COM7','COM8']);
  assert.throws(() => driveProtocol(motors.slice(1)));
  assert.throws(() => driveProtocol(motors.map(m=>({...m,timing:1.2}))));
});

test('Transport requires a private helper or verified Windows pair', async t => {
  if (process.platform !== 'win32') {
    await assert.rejects(openDrivePort({motors,helper:'relative'}), /ESC_PORT_UNAVAILABLE/);
    const dir = mkdtempSync(join(tmpdir(),'quadro-missing-'));
    t.after(() => rmSync(dir,{recursive:true,force:true}));
    await assert.rejects(openDrivePort({motors,helper:join(dir,'missing')}), /ESC_PORT_UNAVAILABLE/);
    return;
  }
  // Exercise the shipped Windows PowerShell parser on hosted CI, even when
  // a com0com pair is absent. Parse only, no serial access in this test.
  const source = readFileSync(new URL('./drive-port.mjs',import.meta.url),'utf8');
  const ps = source.split('const relayWindows = String.raw`')[1].split('`')[0];
  const exe = join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  execFileSync(exe,['-NonInteractive','-NoProfile','-Command',
    "$ErrorActionPreference='Stop'; [ScriptBlock]::Create([Console]::In.ReadToEnd()) | Out-Null"],
    {input:ps, timeout:15000});
  if (!process.env.QUADRO_ESC_PAIR) await assert.rejects(openDrivePort({motors}), /ESC_PAIR_REQUIRED/);
});

test('Native PTY · per-session endpoint, real bidirectional transport and shutdown', {
  skip: process.platform === 'win32' && !process.env.QUADRO_ESC_PAIR ? 'Dedicated com0com pair not configured' : false,
  timeout:30000,
}, async t => {
  if (process.platform === 'win32') {
    // The port lookup itself checks the active driver and matching pair.
    const client = await openDrivePort({motors});
    try { assert.equal(client.path,pairFromEnv(process.env.QUADRO_ESC_PAIR)[1]); }
    finally { client.close(); }
    return;
  }
  const dir = mkdtempSync(join(tmpdir(),'quadro-port-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const helper = join(dir,'drive-port');
  const src = fileURLToPath(new URL('./drive-port.rs',import.meta.url));
  execFileSync('rustc',['--edition','2021',src,'-o',helper],{timeout:15000});
  let closed = 0;
  const port = await openDrivePort({motors,helper,onClose:() => { closed++; }});
  t.after(() => port.close());
  const fd = openSync(port.path,constants.O_RDWR|constants.O_NONBLOCK|constants.O_NOCTTY);
  try {
    const bytes = Buffer.concat([connect,selectM2,read,close]);
    const expected = driveProtocol(motors).feed(bytes);
    assert.equal(writeSync(fd,bytes),bytes.length);
    const buf = Buffer.alloc(expected.length);
    let offset = 0;
    for (let i=0; i<200 && offset<buf.length; i++) {
      await wait(10);
      try { offset += readSync(fd,buf,offset,buf.length-offset,null); }
      catch (err) { if (err.code !== 'EAGAIN') throw err; }
    }
    assert.equal(offset,expected.length);
    assert.deepEqual(buf,expected);
    assert.equal(port.snapshot().reads,1);
  } finally { closeSync(fd); }
  await port.close();
  await port.close();
  assert.equal(closed,1);
  assert.equal(port.snapshot().closed,true);
});
