// Local, deterministic wire codecs for the virtual bench only. No OS I/O.
export const hex = (n, digits = 2) => n.toString(16).toUpperCase().padStart(digits, '0');
export const dump = bytes => Array.from(bytes, b => hex(b)).join(' ');
const range = (n, max) => Math.round(Math.max(0, Math.min(max, n)));
export function crc8(bytes, polynomial) {
  let c = 0;
  for (const byte of bytes) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = ((c << 1) ^ (c & 128 ? polynomial : 0)) & 255;
  }
  return c;
}

export function crsf(roll, throttle) {
  // AETR. Auxiliary switches stay low. The test has no arming authority.
  const ch = [range(992 + 800 * roll, 1792), 992, range(192 + 1600 * throttle, 1792), 992,
    192, 192, 192, 192, ...Array(8).fill(992)];
  const out = new Uint8Array(26);
  out.set([0xc8, 24, 0x16]);
  for (let n = 0; n < 176; n++) {
    out[3 + (n >> 3)] |= ((ch[Math.floor(n / 11)] >> (n % 11)) & 1) << (n % 8);
  }
  out[25] = crc8(out.subarray(2, 25), 0xd5);
  return out;
}

export function receiveCrsf(b) {
  if (b.length !== 26 || b[0] !== 0xc8 || b[1] !== 24 || b[2] !== 0x16 ||
      b[25] !== crc8(b.slice(2, 25), 0xd5)) return null;
  const ch = Array(16).fill(0);
  for (let n = 0; n < 176; n++) ch[Math.floor(n / 11)] |= (b[3 + (n >> 3)] >> (n % 8) & 1) << (n % 11);
  return {roll:(ch[0] - 992) / 800, throttle:(ch[2] - 192) / 1600, ch};
}

const checksum = x => ~(x ^ (x >>> 4) ^ (x >>> 8)) & 15;
export function dshot(u, request = false) {
  const cmd = u <= 0 ? 0 : 48 + range(1999 * u, 1999);
  const x = cmd << 1 | Number(request);
  return x << 4 | checksum(x);
}

// Active-low widths in nanoseconds, rounded from 37.5/75% of a 300 kbit/s slot.
export const pulses = word => Array.from({length:16}, (_, k) => word & (1 << (15-k)) ? 2500 : 1250);
export function capture(widths) {
  let word = 0;
  if (widths.length !== 16) return null;
  for (const width of widths) {
    if (!(width >= 900 && width <= 2900) || Math.abs(width - 1875) < 225) return null;
    word = (word << 1) | Number(width > 1875);
  }
  const cmd = word >> 5;
  if ((word & 15) !== checksum(word >> 4) || (cmd > 0 && cmd < 48)) return null;
  return {u:cmd ? (cmd - 48) / 1999 : 0, request:!!(word & 16)};
}

const gcr = [25,27,18,19,29,21,22,23,26,9,10,11,30,13,14,15];
// One leading level and 20 differential bits. EDT not negotiated on the bench.
export function response(periodUs, flip = 0) {
  const period = periodUs > 0 ? Math.max(1, range(periodUs, 65535)) : 65535;
  let shift = 0;
  while ((period >> shift) > 511) shift++;
  const data = (shift << 9) | (period >> shift);
  const word = data << 4 | checksum(data);
  let bits = 0;
  for (const n of [12, 8, 4, 0]) bits = bits << 5 | gcr[(word >> n) & 15];
  bits ^= flip & 0xfffff;
  let levels = 1;
  for (let i = 19; i >= 0; i--) levels = (levels << 1) | ((levels ^ (bits >> i)) & 1);
  return levels;
}

export function decodeResponse(levels, pairs) {
  if (!Number.isInteger(levels) || levels < 0 || levels > 0x1fffff || !(pairs > 0)) return null;
  const bits = (levels ^ (levels >> 1)) & 0xfffff;
  let word = 0;
  for (const n of [15, 10, 5, 0]) {
    const value = gcr.indexOf((bits >> n) & 31);
    if (value < 0) return null;
    word = word << 4 | value;
  }
  const data = word >>> 4;
  if (checksum(data) !== (word & 15) || !data) return null;
  const us = (data & 511) << (data >>> 9);
  if (!us) return null;
  return {bits, rpm:data === 0xfff ? 0 : Math.round(Math.round(600000 / us) * 100 / pairs)};
}

// KISS telemetry is big-endian and has no channel id. Attribution belongs to
// the open request on the wire, never to the position in a concatenated packet.
export function kiss({temp, volts, amps, usedMah, erpm}) {
  const b = new Uint8Array(10);
  b[0] = range(temp, 255);
  const v = new DataView(b.buffer);
  [volts * 100, amps * 100, usedMah, erpm / 100].forEach((n, k) => v.setUint16(1 + 2*k, range(n, 65535)));
  b[9] = crc8(b.subarray(0,9), 7);
  return b;
}

export class TelemetryPort {
  current = null;
  channels = Array(4).fill(null);
  request(index, ns) {
    if (!Number.isInteger(index) || index < 0 || index > 3 || !Number.isSafeInteger(ns) ||
        this.current && ns <= this.current.end) return false;
    this.current = {index, start:ns, end:ns + 1500000};
    this.channels[index] = null;
    return true;
  }
  receive(b, ns) {
    const q = this.current;
    this.current = null;
    if (!q || !(ns >= q.start + uartNs(10,115200) && ns <= q.end) ||
        b.length !== 10 || crc8(b.slice(0,9),7) !== b[9]) return null;
    const value = i => (b[i] << 8) | b[i+1];
    const record = {temp:b[0], volts:value(1)/100, amps:value(3)/100, usedMah:value(5), erpm:value(7)*100, ns};
    this.channels[q.index] = record;
    return record;
  }
  total() {
    return this.channels.every(Boolean) ? this.channels.reduce((a,b) => a + b.amps, 0) : null;
  }
}

export const uartNs = (n, baud) => Math.ceil(n * 1e10 / baud); // 8N1
const xor = bytes => bytes.reduce((v,b) => v ^ b, 0);
export function displayPacket(payload) {
  const body = [payload.length, 182, ...payload];
  return Uint8Array.from([36,77,62, ...body, xor(body)]);
}
export class Display {
  back = '';
  front = '';
  receive(b) {
    if (b[0] !== 36 || b[1] !== 77 || b[2] !== 62 || b.length !== b[3]+6 ||
        b[4] !== 182 || xor(b.slice(3)) !== 0) return false;
    if (b[5] === 2 && b[3] === 1) this.back = '';
    else if (b[5] === 3 && b[3] >= 5) this.back = String.fromCharCode(...b.slice(9,-1));
    else if (b[5] === 4 && b[3] === 1) this.front = this.back;
    else return false;
    return true;
  }
}


// One text span of MAX7456 display memory. An aborted SPI transfer can
// leave a partial update. The analog path has no MSP checksum or DRAW.
export function analogSpan(title) {
  const b = [4,1, 5,0, 6,65]; // auto increment, row 2 column 5 (30 columns)
  for (const c of title) b.push(7,c.charCodeAt(0));
  return Uint8Array.from([...b,7,255,4,0]);
}
export function readSpan(bytes) {
  const memory = new Uint8Array(30 * 16);
  let increment = false, address = 0;
  for (let k=0;k+1<bytes.length;k+=2) {
    const value = bytes[k+1];
    switch(bytes[k]) {
      case 4: increment = !!(value & 1); break;
      case 5: address = (address & 255) | ((value & 1)<<8); break;
      case 6: address = (address & 256) | value; break;
      case 7:
        if (increment && value===255) increment = false;
        else {
          if (address < memory.length) memory[address] = value;
          if (increment) address++;
        }
        break;
    }
  }
  return String.fromCharCode(...memory.slice(65,90)).split('\0')[0];
}
export function queryAnalog(tramp) {
  if (tramp) {
    const b = new Uint8Array(16);
    b[0] = 15; b[1] = 118; b[14] = b[1];
    return {packet:b, ns:uartNs(b.length,9600)};
  }
  const header = [170,85,3,0];
  const packet = Uint8Array.from([...header,crc8(header,0xd5)]);
  return {packet, ns:Math.ceil(packet.length*11e9/4800)}; // SmartAudio 8N2
}
