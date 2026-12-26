// Assertions for the local integration test only. Units on the MSP wire are
// centiamps and centivolts. Never treat a missing row as a zero-current ESC.
import assert from 'node:assert/strict';

export function decodeKiss(row) {
  assert.equal(row.length, 1 + 4 * 13, 'MSP 139 · length');
  assert.equal(row[0], 4, 'MSP 139 · motor count');
  return Array.from({length:4}, (_, i) => {
    const base = 1 + 13 * i;
    return {
      volts:row.readUInt16LE(base + 7) / 100,
      amps:row.readUInt16LE(base + 9) / 100,
    };
  });
}

export function checkMatrix(sample, failed) {
  const {channels,cmd,rpm,batteryA} = sample;
  assert.equal(channels.length, 4);
  assert.equal(cmd.length, 4);
  assert.equal(rpm.length, 4);
  const label = 'Virtual Board · KISS ' + JSON.stringify({failed, ...sample});
  for (const [i, esc] of channels.entries()) {
    assert.ok(Math.abs(cmd[i] - .25) < 1e-4, 'Команда изменилась · ' + label);
    assert.ok(esc.volts > 0 && Number.isFinite(esc.volts), 'Нет напряжения · ' + label);
    assert.ok(Number.isFinite(esc.amps) && (failed.includes(i + 1)
      ? esc.amps === 0 : esc.amps > 0 && rpm[i] > 0), 'Неверный канал M'+(i+1)+' · '+label);
  }
  // The channels are sampled sequentially, not at the instant of GetState.
  // VOID at fixed duty on the ground draws about 0.84 A per live branch.
  const total = channels.reduce((sum,c) => sum + c.amps, 0);
  assert.ok(Number.isFinite(batteryA) && batteryA > 0 && Math.abs(total-batteryA) <= .15,
    'Ток KISS расходится с OFS · ' + label);
}
