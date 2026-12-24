import { createConnection } from 'node:net';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';

// The Betaflight App sends exactly one native MSP v1/v2 request per binary WS
// message. A byte-stream relay would also pass CLI, RC, motor and DShot data.
// Reject nested/tunnel commands, concatenation and invalid lengths/checksums.
function crc(bytes, v2) {
  let n = 0;
  for (const byte of bytes) {
    n ^= byte;
    if (v2) for (let i = 0; i < 8; i++) n = ((n << 1) ^ (n & 128 ? 0xd5 : 0)) & 255;
  }
  return n;
}
function frame(data) {
  const v2 = data[1] === 88;
  const offset = v2 ? 8 : 5;
  if (data.length <= offset || data[0] !== 36 || (!v2 && data[1] !== 77) || data[2] !== 60) return;
  const size = v2 ? data.readUInt16LE(6) : data[3];
  if (size > 192 || (v2 && data[3]) || size + offset + 1 !== data.length ||
      crc(data.subarray(3, -1), v2) !== data.at(-1)) return;
  const cmd = v2 ? data.readUInt16LE(4) : data[4];
  return { cmd, v2, payload:data.subarray(offset, -1) };
}
function reject({ cmd, v2 }) {
  const body = v2 ? [0, cmd & 255, cmd >> 8, 0, 0] : [0, cmd];
  return Buffer.from([36, v2 ? 88 : 77, 33, ...body, crc(body,v2)]);
}

// MSP 1.48. Reads needed by connection, setup, telemetry, PID Tuning and OSD.
// Never accept MSP_MULTIPLE_MSP or MSP2_CLI_SETTING, even inside v2.
const reads = new Set([
  1,2,3,4,5,10,32,34,36,38,40,42,44,46,48,50,52,54,56,58,59,61,64,70,75,77,79,80,
  84,88,90,92,94,96,101,102,103,104,105,106,107,108,109,110,111,112,116,117,119,120,
  124,125,126,127,128,129,130,131,132,133,135,139,140,145,150,160,164,167,169,170,184,
  189,238,240,241,247,254,0x1009,0x3001,0x3004,0x3005,0x3008,0x300a,0x300c,0x300d,
]);
function allowed(cmd, p, video) {
  if (reads.has(cmd)) return p.length === 0;
  switch (cmd) {
    case 68: return !p.length || (p.length === 1 && p[0] === 0); // regular reboot only
    case 99: return p.length === 1 || p.length === 2;
    case 137: case 138: case 0x3006: return p.length === 1;
    case 142: case 143: case 144: return p.length >= 17 && p.length <= 18; // slider previews
    case 246: return p.length === 6; // RTC
    case 85: // OSD. Do not silently change PAL/HD under an installed camera.
      if (p[0] === 255) return p.length >= 10 && p.length <= 24 && p[1] === (video.hd ? 3 : 1);
      if (p[0] === 254) return p.length === 4 && p[1] < 2;
      return p.length === 3 || p.length === 4;
    case 93: return p.length === 56; // filters
    case 95: return p.length === 61; // PID advanced
    case 141: return p.length === 53; // tuning sliders
    case 183: return p.length === 3 && p[0] <= 1 && p[1] < 4 && p[2] < 4;
    case 202: return p.length === 15 || p.length === 30; // App 2026.12 pads PID to 10 rows
    case 204: return p.length === 24; // rates
    case 210: return p.length === 1 && (p[0] & 127) < 4; // only PID/rate profiles
    case 219: case 250: return !p.length; // reset current PID or write EEPROM
    case 0x3007: // PID/rate profile names and OSD custom messages
      return [3,4,7,8,9,10].includes(p[0]) && p[1] <= 16 && p.length === p[1] + 2;
    default: return false;
  }
}

export function inspectBenchFrame(data, video) {
  const f = frame(data);
  if (!f) return null;
  const { cmd, payload, v2 } = f;
  if (!allowed(cmd, payload, video)) return { rejected:reject(f) };
  // App requests re-enabling arming when it disconnects. Keep the bench
  // disarmed for that round trip too. OFS separately clamps all four motors.
  if (cmd === 99) {
    payload[0] = 1;
    if (payload.length > 1) payload[1] = 0;
    data[data.length - 1] = crc(data.subarray(3, -1), v2);
  }
  const dirty = [85,93,95,141,183,202,204,210,219,250,0x3007].includes(cmd);
  return { data, dirty };
}

// Only a bench may call this function. Never expose the raw TCP address.
export async function openConfigurator(port, video, event, fail) {
  let stopped = false, active = null;
  const hub = new WebSocketServer({
    host:'127.0.0.1', port:0, perMessageDeflate:false, maxPayload:1024,
    verifyClient:({origin,req}) => !stopped && !active && req.url === '/' &&
      origin === 'https://app.betaflight.com' && req.headers.host === '127.0.0.1:' + req.socket.localPort,
  });
  hub.on('connection', ws => {
    const tcp = createConnection({host:'127.0.0.1',port});
    active = { ws, tcp };
    tcp.setNoDelay(true);
    let requested = false, confirmed = false;
    const end = () => {
      if (active?.ws !== ws) return;
      active = null;
      tcp.destroy();
      ws.terminate();
      if (!stopped && confirmed) event('disconnected');
    };
    ws.on('message', (data, binary) => {
      if (active?.ws !== ws || tcp.writableLength > 262144) return end();
      const f = binary && inspectBenchFrame(data, video);
      if (!f || f.rejected) {
        event('blocked');
        if (f && ws.readyState === 1) ws.send(f.rejected);
        else end();
        return;
      }
      requested = true;
      if (f.dirty) event('dirty');
      tcp.write(f.data);
    });
    tcp.on('data', data => {
      if (ws.bufferedAmount > 262144) return end();
      if (active?.ws !== ws || ws.readyState !== 1) return;
      if (requested && !confirmed) {
        confirmed = true;
        event('connected');
      }
      ws.send(data);
    });
    tcp.on('error', end);
    tcp.on('close', end);
    ws.on('error', end);
    ws.on('close', end);
  });
  await once(hub, 'listening');
  hub.on('error', fail);
  return {
    url:'ws://127.0.0.1:' + hub.address().port,
    get active() { return !!active; },
    close() {
      if (stopped) return;
      stopped = true;
      active?.tcp.destroy();
      for (const ws of hub.clients) ws.terminate();
      hub.close();
    },
  };
}
