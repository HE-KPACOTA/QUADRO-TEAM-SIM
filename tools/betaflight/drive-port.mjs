// The serial endpoint owns four *drafts*. Never forwards packets to the
// Betaflight bench or to connected hardware. ESC Config Tool v2.00 uses MSP
// v1 and BLHeli 4-way. Profile offsets follow AM32 v2.22, EEPROM layout v4.
// Protocol reference https://github.com/am32-firmware/AM32/tree/master/Mcu/SITL
import { spawn } from 'node:child_process';
import { isAbsolute, win32 } from 'node:path';

const fields = {
  timing:[23,10,42], pwm:[24,16,48], start:[25,50,150], brake:[42,1,10],
};
const imageLength = 1024;
const page = 0x7e00;
const reject = 0x0f;

function checked(motor) {
  const clean = {};
  for (const [key,[,lo,hi]] of Object.entries(fields)) {
    const n = motor?.[key];
    if (!Number.isInteger(n) || n < lo || n > hi) throw Error('Invalid ESC field: ' + key);
    clean[key] = n;
  }
  return clean;
}

// Virtual, read-only identification. Same memory layout as the G071 simulation
// with quarter-addressed EEPROM. Settings outside the four documented fields
// must round-trip unmodified. Keep the motor tab and flash region inaccessible.
const devInfo = Buffer.alloc(64);
Buffer.from('dae32559d963b84e343731142b060603301b0200108010007e0c7e','hex').copy(devInfo);
const name = Buffer.alloc(32);
name.write('QUADRO_AM32_SIM');

function imageFor(motor) {
  const buf = Buffer.alloc(imageLength, 255);
  buf.set([
    1,4,20,2,22,160,4,0,10,100,0,50,2,0,0,49,
    32,0,0,0,1,0,1,16,24,100,55,14,0,0,5,0,
    128,128,128,50,0,50,0,0,15,10,10,141,102,6,1,0,
  ]);
  for (const [key,[offset]] of Object.entries(fields)) buf[offset] = motor[key];
  return buf;
}

function crc16(data) {
  let sum = 0;
  for (const byte of data) {
    sum ^= byte << 8;
    for (let i=0; i<8; ++i) sum = ((sum << 1) ^ ((sum & 0x8000) ? 0x1021 : 0)) & 0xffff;
  }
  return sum;
}

function fourReply(cmd,addr,data=[0],status=0) {
  const buf = Buffer.from([0x2e,cmd,addr>>>8,addr&255,data.length&255,...data,status,0,0]);
  buf.writeUInt16BE(crc16(buf.subarray(0,-2)),buf.length-2);
  return buf;
}

const xor = bytes => bytes.reduce((v,b) => v^b,0);
function mspReply(cmd,bytes=[]) {
  const buf = Buffer.from([36,77,62,bytes.length,cmd,...bytes,0]);
  buf[buf.length-1] = xor(buf.subarray(3));
  return buf;
}

export function driveProtocol(motors, onChange = () => {}) {
  if (!Array.isArray(motors) || motors.length !== 4) throw Error('Expected 4 ESCs');
  const current = Array.from(motors,checked);
  let input = Buffer.alloc(0), target = -1, pass = false, didRead = false;
  let reads = 0, writes = 0, rejected = 0, pending = null;
  const copy = () => current.map(m => ({...m}));
  const clear = () => { target = -1; didRead = false; pending = null; };
  function msp(cmd) {
    clear();
    pass = cmd === 245;
    if (cmd === 104) return mspReply(cmd,[232,3,232,3,232,3,232,3,0,0,0,0,0,0,0,0]);
    return mspReply(cmd,pass?[4]:[0]);
  }
  function commit(buf) {
    const state = {};
    for (const [key,[offset]] of Object.entries(fields)) state[key] = buf[offset];
    // Only the four explicitly supported bytes are writable.
    if (!imageFor(state).subarray(0,buf.length).equals(buf)) return false;
    try {
      const previous = current[target];
      current[target] = checked(state);
      writes++;
      try {
        onChange(copy(),target); // immediate snapshot must include this draft
      } catch {
        current[target] = previous;
        writes--;
        return false;
      }
      return true;
    } catch { return false; }
  }
  function handle(frame) {
    const cmd = frame[1], addr = frame.readUInt16BE(2);
    const data = frame.subarray(5,-2);
    const send = bytes => fourReply(cmd,addr,bytes);
    function fail(code=reject) {
      rejected++;
      pending = null;
      return fourReply(cmd,addr,[0],code);
    }
    if (crc16(frame.subarray(0,-2)) !== frame.readUInt16BE(frame.length-2)) {
      clear();
      return fail(3);
    }
    if (!pass) return fail();
    if (cmd === 0x34) {
      clear();
      pass = false;
      return send();
    }
    if (cmd === 0x37) {
      clear();
      if (addr !== 0 || data.length !== 1 || data[0] > 3) return fail(2);
      target = data[0];
      return send([6,43,20,6]);
    }
    if (cmd === 0x30) return send();
    if (target < 0) return fail();
    const offset = (addr-page)*4;
    if (cmd === 0x3a && data.length === 1) {
      pending = null;
      const n = data[0] || 256;
      if (addr === 0x23 && n === 64) return send(devInfo);
      if (addr === 0x1080 && n === 32) return send(name);
      if (offset >= 0 && offset+n <= imageLength) {
        if (offset === 0 && n >= 48) { didRead = true; reads++; }
        return send(imageFor(current[target]).subarray(offset,offset+n));
      }
      return fail();
    }
    if (cmd !== 0x3b || !didRead) return fail(2);
    // Qt v2.00 preserves the entire EEPROM in four writes. A partial set
    // must not change the ESC if a client disconnects mid-write.
    if (offset === 0 && data.length === 48) {
      pending = null;
      return commit(data) ? send() : fail();
    }
    if (data.length !== 256) return fail();
    if (!offset) pending = Buffer.alloc(0);
    if (!pending || pending.length !== offset || offset+256 > imageLength) return fail();
    pending = Buffer.concat([pending,data]);
    if (pending.length < imageLength) return send();
    const full = pending;
    pending = null;
    return commit(full) ? send() : fail();
  }
  return {
    snapshot: () => ({ motors:copy(), connected:pass, reads, writes, rejected, selected:target+1 }),
    feed(bytes) {
      input = Buffer.concat([input,bytes]);
      const replies = [];
      while (input.length) {
        if (input[0] === 36 && (input.length < 2 || input[1] === 77)) {
          if (input.length < 6) break;
          if (input[2] === 60 && input[3] === 0 && [104,245,68].includes(input[4]) &&
              input[5] === input[4]) {
            replies.push(msp(input[4]));
            input = input.subarray(6);
            continue;
          }
        }
        if (input[0] !== 47) { input = input.subarray(1); continue; }
        if (input.length < 5) break;
        const length = 7 + (input[4] || 256);
        if (input.length < length) break;
        replies.push(handle(input.subarray(0,length)));
        input = input.subarray(length);
      }
      return Buffer.concat(replies);
    },
  };
}

// No driver installation or arbitrary serial paths. Both endpoints must be
// present, enabled, and owned by the SAME virtual com0com pair. Check the
// live serial map too so a stale PnP name cannot select a hardware device.
export function pairFromEnv(value) {
  if (!/^COM[1-9]\d{0,2},COM[1-9]\d{0,2}$/.test(value || '')) throw Error('ESC_PAIR_REQUIRED');
  const [a,b] = value.split(',');
  if (a === b) throw Error('ESC_PAIR_REQUIRED');
  return [a,b];
}
const relayWindows = String.raw`
$ErrorActionPreference='Stop'
$ports = @($env:QUADRO_ESC_PAIR -split ',')
$nodes = @(Get-CimInstance -ClassName Win32_PnPEntity -Filter 'ConfigManagerErrorCode=0' |
  Where-Object { $_.DeviceID -match '^com0com\\port\\CNC[AB][0-9]+$' -and $_.Status -eq 'OK' })
$map = Get-Item -LiteralPath 'HKLM:\HARDWARE\DEVICEMAP\SERIALCOMM'
$ids = @()
foreach ($p in $ports) {
  $live = @($map.GetValueNames() | Where-Object { $map.GetValue($_) -eq $p })
  if ($live.Count -ne 1 -or $live[0] -notmatch '^\\Device\\com0com[0-9]+$') { throw 'not virtual' }
  $matchesPnp = @($nodes | Where-Object { $_.Name -like ('*('+$p+')') })
  if ($matchesPnp.Count -ne 1) { throw 'missing' }
  $id = $matchesPnp[0].DeviceID.Split('\')[-1]
  $prefix = if ($id[3] -eq 'A') { '1' } else { '2' }
  if ($live[0] -ne ('\Device\com0com'+$prefix+$id.Substring(4))) { throw 'map' }
  $ids += $id
}
if ($ids[0].Substring(4) -ne $ids[1].Substring(4) -or $ids[0] -eq $ids[1]) { throw 'pair' }
$serial = [IO.Ports.SerialPort]::new($ports[0],115200,[IO.Ports.Parity]::None,8,[IO.Ports.StopBits]::One)
$serial.WriteTimeout = 500
$serial.ReadTimeout = 50
$in = [Console]::OpenStandardInput()
$out = [Console]::OpenStandardOutput()
$a = New-Object byte[] 4096
$b = New-Object byte[] 4096
try {
  $serial.Open()
  $hdr = [Text.Encoding]::ASCII.GetBytes($ports[1]+[char]10)
  $out.Write($hdr,0,$hdr.Length)
  $out.Flush()
  $task = $in.ReadAsync($a,0,$a.Length)
  while ($serial.IsOpen) {
    if ($task.IsCompleted) {
      $n = $task.GetAwaiter().GetResult()
      if ($n -lt 1) { break }
      $serial.Write($a,0,$n)
      $task = $in.ReadAsync($a,0,$a.Length)
    }
    if ($serial.BytesToRead -gt 0) {
      $n = $serial.Read($b,0,$b.Length)
      $out.Write($b,0,$n)
      $out.Flush()
    } else { [Threading.Thread]::Sleep(2) }
  }
} finally { $serial.Dispose() }
`;

function startRelay(helper) {
  const options = { windowsHide:true, shell:false, stdio:['pipe','pipe','ignore'] };
  if (process.platform === 'win32') {
    const pair = pairFromEnv(process.env.QUADRO_ESC_PAIR);
    const system = process.env.SystemRoot || 'C:\\Windows';
    const sys32 = win32.join(system,'System32');
    const ps = win32.join(sys32,'WindowsPowerShell','v1.0','powershell.exe');
    options.env = {
      PATH:sys32+';'+system, SystemRoot:system, WINDIR:system,
      PSModulePath:win32.join(sys32,'WindowsPowerShell','v1.0','Modules'),
      QUADRO_ESC_PAIR:pair.join(','), USERPROFILE:process.env.USERPROFILE,
      TMP:process.env.TMP, TEMP:process.env.TEMP,
    };
    return spawn(ps,['-NoLogo','-NonInteractive','-NoProfile','-Command',relayWindows],options);
  }
  if (!['darwin','linux'].includes(process.platform) || typeof helper !== 'string' || !isAbsolute(helper)) {
    throw Error('ESC_PORT_UNAVAILABLE');
  }
  return spawn(helper,[],{...options,env:{PATH:'/usr/bin:/bin'}});
}

function isExpected(path) {
  if (process.platform === 'win32') return path === pairFromEnv(process.env.QUADRO_ESC_PAIR)[1];
  return process.platform === 'darwin' ? /^\/dev\/tty[A-Za-z0-9]+$/.test(path) : /^\/dev\/pts\/\d+$/.test(path);
}

export async function openDrivePort({ motors, helper, onChange, onClose }) {
  const protocol = driveProtocol(motors,onChange);
  const child = startRelay(helper);
  const stopped = new Promise(done => child.once('close',done));
  return new Promise((resolve,rejectStart) => {
    let path, closed = false, header = Buffer.alloc(0);
    const startup = setTimeout(() => close('startup'),15000);
    const expiry = setTimeout(() => close('timeout'),600000);
    function close(reason='closed') {
      if (closed) return stopped;
      closed = true;
      clearTimeout(startup);
      clearTimeout(expiry);
      child.stdin.destroy();
      child.stdout.destroy();
      if (child.exitCode == null && child.signalCode == null) child.kill();
      if (!path) {
        rejectStart(Error(process.platform === 'win32' ? 'ESC_PAIR_UNAVAILABLE' : 'ESC_PORT_UNAVAILABLE'));
      } else {
        onClose?.(reason);
      }
      return stopped;
    }
    const fail = () => close('lost');
    child.once('error',fail);
    child.once('exit',fail);
    child.stdin.on('error',fail);
    child.stdout.on('error',fail);
    child.stdout.on('data',bytes => {
      if (closed) return;
      if (!path) {
        header = Buffer.concat([header,bytes]);
        const end = header.indexOf(10);
        if (end < 0 && header.length <= 128) return;
        if (end < 1 || end > 128) return fail();
        const value = header.toString('utf8',0,end);
        if (!isExpected(value)) return fail();
        path = value;
        bytes = header.subarray(end+1);
        header = null;
        clearTimeout(startup);
        resolve({
          path, close,
          snapshot() {
            const state = protocol.snapshot();
            return {...state,path,closed,connected:!closed && state.connected};
          },
        });
      }
      if (!bytes.length) return;
      const reply = protocol.feed(bytes);
      if (reply.length && !child.stdin.write(reply)) {
        child.stdout.pause();
        child.stdin.once('drain',() => child.stdout.resume());
      }
    });
  });
}
