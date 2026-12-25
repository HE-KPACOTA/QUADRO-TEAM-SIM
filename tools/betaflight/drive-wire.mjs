// GPL-3.0-or-later. Virtual Board · offline four-firmware stand only.
// Build the pinned Betaflight decoders into the simulator translation unit.
// Keep their exact GCR/checksum and integer-period rounding behaviour.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function extract(bf, file, name) {
  const src = readFileSync(join(bf, 'src/main/drivers', file), 'utf8');
  const signature = 'static uint32_t ' + name + '(';
  const start = src.indexOf(signature);
  const end = src.indexOf('\n}', start);
  if (start < 0 || end < 0 || src.indexOf(signature, start + 1) !== -1) throw Error('Virtual Board · '+name);
  return src.slice(start, end + 2).replaceAll('DSHOT_TELEMETRY_INVALID','0xffffU')
    .replace(name,'qts_'+name);
}

export function telemetrySource(bf) {
  const decode = extract(bf,'dshot_bitbang_decode.c','decode_bb_value');
  const period = extract(bf,'dshot.c','dshot_decode_eRPM_telemetry_value');
  return `
${decode}
#undef iv
${period}

// Two non-overlapping 500 us response slots per ESC per simulator ms.
// Stats cover the last 100 ms. Silence counts as a missing response.
// No EDT negotiation in this fixed bench. Reject extended response types.
static uint8_t qts_bad[4][200], qts_age[4];
static uint16_t qts_window, qts_count, qts_lost[4];
static bool qts_active[4], qts_wire;
static int qts_error(unsigned m) {
    return qts_count ? (int)((10000U * qts_lost[m] + qts_count / 2) / qts_count) : 0;
}
static void qts_capture(const uint8_t *bytes) {
    qts_wire = true;
    for (unsigned slot = 0; slot < 2; ++slot) {
        for (unsigned m = 0; m < 4; ++m) {
            unsigned k = 4U * (2U*m + slot);
            uint32_t levels = (uint32_t)bytes[k] | ((uint32_t)bytes[k+1] << 8)
                | ((uint32_t)bytes[k+2] << 16) | ((uint32_t)bytes[k+3] << 24);
            uint32_t data = levels >= 0x100000 && levels < 0x200000
                ? qts_decode_bb_value(levels ^ (levels >> 1), NULL, 0, 0) : 0xffffU;
            uint32_t rpm = (data > 4095 || (data >= 512 && !(data & 256)))
                ? 0xffffU : qts_dshot_decode_eRPM_telemetry_value((uint16_t)data);
            bool invalid = rpm >= 0xffffU;
            qts_lost[m] -= qts_bad[m][qts_window];
            qts_bad[m][qts_window] = invalid;
            qts_lost[m] += invalid;
            if (!invalid) {
                extErpm[m] = (uint16_t)rpm;
                qts_age[m] = 0;
                qts_active[m] = true;
            } else if (qts_age[m] < 20 && ++qts_age[m] >= 20) {
                // Bench policy: expire after ten ms, without stopping the motor.
                extErpm[m] = 0;
                qts_active[m] = false;
            }
        }
        if (qts_count < 200) ++qts_count;
        qts_window = (qts_window + 1) % 200;
    }
    extErpmValid = true;
}
`;
}

export function prepareWire(ofs, bf, changeOnce) {
  const src = join(bf,'src/platform/SIMULATOR/sitl.c');
  const rust = join(ofs,'crates/ofs-fc/src/sitl/bridge.rs');
  changeOnce(src,'static bool extErpmValid = false;', 'static bool extErpmValid = false;\n'+telemetrySource(bf));
  changeOnce(src,'        if (uart == 250) {',`        if (uart == 252) {
            if (n == 32) qts_capture(&p[i]);
            i += n;
            continue;
        }
        if (uart == 250 && !qts_wire) {`);
  changeOnce(src,'UNUSED(motorIndex); return extErpmValid;',
    'return extErpmValid && (!qts_wire || (motorIndex < 4 && qts_active[motorIndex]));');
  changeOnce(src,'int16_t getDshotTelemetryMotorInvalidPercent(uint8_t motorIndex) { UNUSED(motorIndex); return 0; }',
    'int16_t getDshotTelemetryMotorInvalidPercent(uint8_t motorIndex) { return motorIndex < 4 && qts_wire ? qts_error(motorIndex) : 0; }');
  changeOnce(rust,'    erpm: Vec<Signal<f64>>,','    erpm: Vec<Signal<f64>>,\n    qts_lines: Option<Vec<Signal<f64>>>,');
  changeOnce(rust,'        let erpm = cfg.erpm.clone();',`        let erpm = cfg.erpm.clone();
        let qts_lines = std::env::var_os("QUADRO_DRIVE_AM32").map(|_| {
            (0..4).map(|i| bus.signal::<f64>(&format!("quadro.bdshot.{i}"))).collect::<Vec<_>>()
        });`);
  changeOnce(rust,'            erpm,\n            pole_pairs,','            erpm,\n            qts_lines,\n            pole_pairs,');
  changeOnce(rust,'SERIAL_SECTION_MAX - (SERIAL_BLOCK_HEADER + 8);','SERIAL_SECTION_MAX - (SERIAL_BLOCK_HEADER + 32);');
  changeOnce(rust,`            let omega: Vec<f64> = self.erpm.iter().map(|s| bus.get(*s)).collect();
            serial.push((EXT_ERPM_BLOCK_ID, erpm_block_payload(&omega, &self.pole_pairs).to_vec()));`,`            if let Some(lines) = &self.qts_lines {
                let mut data = Vec::with_capacity(32);
                for line in lines {
                    let pair = bus.get(*line) as u64;
                    for shift in [0, 21] {
                        data.extend_from_slice(&(((pair >> shift) & 0x1fffff) as u32).to_le_bytes());
                    }
                }
                serial.push((252, data));
            } else {
                let omega: Vec<f64> = self.erpm.iter().map(|s| bus.get(*s)).collect();
                serial.push((EXT_ERPM_BLOCK_ID, erpm_block_payload(&omega, &self.pole_pairs).to_vec()));
            }`);
}
