// Test-only MSP v1 client. The caller owns a disposable, disarmed lockstep
// session and must never point this smoke test at a user's EEPROM.
import assert from 'node:assert/strict';
import { withSitl } from './sitl-client.mjs';

const REBOOT = 68, PID = 112, SET_PID = 202, EEPROM_WRITE = 250;

export async function verifyPid({ port, advance, reload, rebootCount = 0 }) {
  const { original, changed } = await withSitl(port, advance, async (request, send) => {
    const original = await request(PID);
    assert.equal(original.length, 15, 'Unexpected MSP_PID layout');
    const changed = Buffer.from(original);
    changed[0] += original[0] >= 200 ? -1 : 1;
    await request(SET_PID, changed);
    await request(EEPROM_WRITE);
    assert.deepEqual(await request(PID), changed, 'PID not applied');

    // Keep the connection alive until the firmware has flushed its reply.
    // The TCP socket may close before the reply arrives. Check the FC itself.
    send(REBOOT);
    for (let i = 0; i < 40; i++) {
      const state = await advance(0.25);
      if (state.fcRestarts === rebootCount + 1) return { original, changed };
    }
    throw new Error('MSP_REBOOT did not restart Betaflight');
  });

  await advance(1);
  const afterReboot = await withSitl(port, advance, request => request(PID));
  assert.deepEqual(afterReboot, changed, 'PID lost after reboot');
  const afterReload = await withSitl(await reload(), advance, async request => {
    const saved = await request(PID);
    assert.deepEqual(saved, changed, 'PID lost after new session');
    await request(SET_PID, original);
    await request(EEPROM_WRITE);
    assert.deepEqual(await request(PID), original, 'Could not restore initial PID');
    return saved;
  });
  return { before: original[0], saved: changed[0], afterReboot: afterReboot[0], afterReload: afterReload[0] };
}
