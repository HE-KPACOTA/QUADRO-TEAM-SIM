// Only the UART of the local OFS session that the caller owns.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createConnection } from 'node:net';

const FC_VARIANT = 2, BOARD_INFO = 4;

function xor(bytes) {
  return bytes.reduce((sum, byte) => sum ^ byte, 0);
}

export async function withSitl(port, advance, run) {
  assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, 'Invalid MSP port');
  const tcp = createConnection({ host: '127.0.0.1', port });
  let input = Buffer.alloc(0), failure;
  tcp.setNoDelay(true);
  tcp.on('error', error => { failure = error; });
  tcp.on('data', chunk => {
    if (chunk.length + input.length > 8192) tcp.destroy(new Error('Oversized MSP reply'));
    else input = Buffer.concat([input, chunk]);
  });

  function send(command, payload = []) {
    const body = Buffer.from([payload.length, command, ...payload]);
    tcp.write(Buffer.concat([Buffer.from('$M<'), body, Buffer.from([xor(body)])]));
  }

  async function request(command, payload) {
    if (failure || tcp.destroyed) throw failure ?? new Error('MSP disconnected');
    send(command, payload);
    // SITL cannot process UART bytes while simulated time stands still.
    for (let i = 0; i < 500; i++) {
      await advance(0.01);
      while (input.length >= 6) {
        // Betaflight 2026.6.2 returns MSP_OSD_CONFIG as a v1 jumbo frame.
        const jumbo = input[3] === 255;
        if (jumbo && input.length < 8) break;
        const size = jumbo ? input.readUInt16LE(5) + 8 : input[3] + 6;
        if (input.length < size) break;
        const frame = input.subarray(0, size);
        input = input.subarray(size);
        assert.equal(frame.toString('ascii', 0, 2), '$M', 'Invalid MSP header');
        assert.equal(xor(frame.subarray(3)), 0, 'Invalid MSP checksum');
        if (frame[4] !== command) continue;
        assert.equal(frame[2], 62, 'MSP rejected command ' + command);
        return frame.subarray(jumbo ? 7 : 5, size - 1);
      }
      if (failure || tcp.destroyed) throw failure ?? new Error('MSP disconnected');
    }
    throw new Error('MSP timeout for command ' + command);
  }

  try {
    await once(tcp, 'connect', { signal: AbortSignal.timeout(5000) });
    assert.equal((await request(FC_VARIANT)).toString('ascii'), 'BTFL');
    assert.equal((await request(BOARD_INFO)).toString('ascii', 0, 4), 'SITL');
    return await run(request, send);
  } finally {
    tcp.destroy();
  }
}
