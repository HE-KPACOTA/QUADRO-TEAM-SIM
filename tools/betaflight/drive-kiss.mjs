// Virtual Board v1. The request travels on the lockstep transport, never on
// the KISS wire. That UART is RX only and its ten-byte payload has no ESC id.
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';

export function prepareKiss(ofs, bf, changeOnce) {
  const sitl = join(bf, 'src/platform/SIMULATOR/sitl.c');
  const bridge = join(ofs, 'crates/ofs-fc/src/sitl/bridge.rs');
  const model = join(ofs, 'crates/ofs-fc/src/sitl/esc_telemetry.rs');
  const vehicle = join(ofs, 'crates/ofs-sim/src/vehicle.rs');

  // motorRequestTelemetry() is called after startEscDataRead() and only by
  // esc_sensor.c. Its vtable callback and extSendReply() run on the main thread.
  changeOnce(sitl, '#define EXT_SERIAL_MAX 512', `#define EXT_SERIAL_MAX 512
static uint8_t qtsEscRequest;  // 0 = idle, otherwise S1..S4
static void qtsRequestTelemetry(unsigned index)
{
    if (index < 4) {
        qtsEscRequest = (uint8_t)(index + 1U);
    }
}`);
  changeOnce(sitl, '    .requestTelemetry = NULL,', `#if ENABLE_SIMULATOR_EXTERNAL_TIME
    .requestTelemetry = qtsRequestTelemetry,
#else
    .requestTelemetry = NULL,
#endif`);
  changeOnce(sitl, '    const int used = tcpSerialTakeTx(reply.serial, EXT_SERIAL_MAX, &dropped);',
    `    const int prefix = qtsEscRequest ? 4 : 0;
    if (prefix) {
        reply.serial[0] = 251;  // private id, u16 LE size, then one selector
        reply.serial[1] = 1;
        reply.serial[2] = 0;
        reply.serial[3] = qtsEscRequest;
        qtsEscRequest = 0;
    }
    const int used = prefix + tcpSerialTakeTx(reply.serial + prefix, EXT_SERIAL_MAX - prefix, &dropped);`);

  // The selector is a per-vehicle, single-use event. No global, wall clock,
  // free-running channel counter, or unsolicited answers during FC startup.
  changeOnce(bridge, 'pub struct SitlBridge {', `pub struct SitlBridge {
    kiss_request: Signal<f64>,`);
  changeOnce(bridge, '            restart_budget: RestartBudget::default(),', `            restart_budget: RestartBudget::default(),
            kiss_request: bus.signal(super::esc_telemetry::REQUEST),`);
  changeOnce(bridge, '                route_reply(&self.cfg.taps, &serial);', `                let request = super::esc_telemetry::decode_request(&serial.blocks, self.cfg.motor_count)?;
                bus.set(self.kiss_request, f64::from(request));
                route_reply(&self.cfg.taps, &serial);`);

  changeOnce(model, 'pub const FRAME_SIZE: usize = 10;', `pub const FRAME_SIZE: usize = 10;
pub const REQUEST: &str = "fc.quadro_kiss_request";

pub fn decode_request(blocks: &[(u8, Vec<u8>)], motors: usize) -> Result<u8, SimError> {
    let mut slot = 0;
    for (id, bytes) in blocks {
        if *id != 251 { continue; }
        if slot != 0 || bytes.len() != 1 || bytes[0] == 0 || bytes[0] > 4 || usize::from(bytes[0]) > motors {
            return Err(SimError::Firmware("invalid KISS selector in SITL reply".into()));
        }
        slot = bytes[0];
    }
    Ok(slot)
}`);
  changeOnce(model, 'pub struct EscTelemetry {', `pub struct EscTelemetry {
    poll: Option<Signal<f64>>,
    samples: Vec<[u8; FRAME_SIZE]>,`);
  changeOnce(model, '            uart,', `            uart,
            poll: None,
            samples: vec![[0; FRAME_SIZE]; motors],`);
  changeOnce(model, 'impl EscTelemetry {', `impl EscTelemetry {
    /// Keep the configured measurement cadence, but release one complete
    /// UART frame only on a fresh FC request. Legacy standalone users of
    /// new() keep their original periodic model and upstream regression tests.
    pub fn polled(mut self, bus: &mut Bus) -> Self {
        self.poll = Some(bus.signal(REQUEST));
        self
    }
`);
  changeOnce(model, '        self.divisor\n    }', `        if self.poll.is_some() { 1 } else { self.divisor }
    }`);
  changeOnce(model, '        let share = self.motors as f64;', `        let share = self.motors as f64;
        if let Some(request) = self.poll {
            if _ctx.tick % u64::from(self.divisor) == 0 {
                for k in 0..self.motors {
                    let rpm = bus.get(self.omega[k]) * 60.0 / (2.0 * std::f64::consts::PI);
                    self.samples[k] = kiss_frame(
                        bus.get(self.temperature[k]).round().clamp(0.0, 255.0) as u8,
                        bus.get(self.voltage), bus.get(self.esc_current[k]),
                        bus.get(self.consumed) / share, rpm * self.pole_pairs,
                    );
                }
            }
            let slot = bus.get(request) as usize;
            if slot != 0 {
                bus.set(request, 0.0);
                if let Some(frame) = self.samples.get(slot - 1) {
                    self.uart.write(frame);
                }
            }
            return Ok(());
        }`);
  changeOnce(vehicle, 'EscTelemetry::new(uart.clone(), motors, cfg.sim.base_hz / e.rate_hz, pp, bus)',
    'EscTelemetry::new(uart.clone(), motors, cfg.sim.base_hz / e.rate_hz, pp, bus).polled(bus)');
  writeFileSync(join(ofs, 'crates/ofs-fc/tests/quadro_kiss.rs'), testSource, { flag: 'wx' });
}

const testSource = `use ofs_core::{names, Bus, Model, StepCtx, Wire};
use ofs_fc::sitl::esc_telemetry::{decode_request, kiss_frame, EscTelemetry, REQUEST};

#[test]
fn rejects_stale_colliding_or_out_of_range_selectors() {
    assert_eq!(decode_request(&[(4, vec![1, 2])], 4).unwrap(), 0);
    for bytes in [vec![], vec![0], vec![5], vec![2, 1]] {
        assert!(decode_request(&[(251, bytes)], 4).is_err());
    }
    assert!(decode_request(&[(251, vec![2]), (251, vec![1])], 4).is_err());
    assert!(decode_request(&[(251, vec![3])], 2).is_err());
}

#[test]
fn all_24_permutations_reply_once_to_the_selected_motor_even_after_a_lost_reply() {
    let mut runs = 0;
    for a in 0..4 {
        for b in 0..4 {
            for c in 0..4 {
                if a == b || a == c || b == c { continue; }
                let amps = [a, b, c, 6 - a - b - c].map(|n| 2.0 * (n + 1) as f64);
                let mut bus = Bus::new();
                let uart = Wire::new(64);
                let mut esc = EscTelemetry::new(uart.clone(), 4, 80, 7.0, &mut bus).polled(&mut bus);
                let cmd = bus.signal::<f64>(REQUEST);
                let voltage = bus.signal::<f64>(names::BATTERY_VOLTAGE);
                bus.set(voltage, 24.6);
                for (i, &current) in amps.iter().enumerate() {
                    let i_sig = bus.signal::<f64>(&names::esc_bus_current(i));
                    let t_sig = bus.signal::<f64>(&names::esc_temp(i));
                    let w_sig = bus.signal::<f64>(&names::motor_omega(i));
                    bus.set(i_sig, current);
                    bus.set(t_sig, 25.0 + i as f64);
                    bus.set(w_sig, (i + 1) as f64 * 100.0);
                }
                let mut sum = 0u32;
                for (tick, id) in [0u8, 3, 0, 4, 1, 0, 2, 3].into_iter().enumerate() {
                    if id > 0 {
                        let decoded = decode_request(&[(251, vec![id]), (3, vec![4])], 4).unwrap();
                        bus.set(cmd, f64::from(decoded));
                    }
                    esc.step(&StepCtx { tick: tick as u64, time_s: tick as f64 / 8000.0, dt_s: 1.0 / 8000.0 }, &mut bus).unwrap();
                    assert_eq!(bus.get(cmd), 0.0);
                    if id == 0 { assert!(uart.is_empty()); continue; }
                    let data = uart.take(64);
                    let k = usize::from(id - 1);
                    let erpm = f64::from(id) * 100.0 * 7.0 * 60.0 / std::f64::consts::TAU;
                    assert_eq!(data.as_slice(), &kiss_frame(25 + id - 1, 24.6, amps[k], 0.0, erpm));
                    if tick != 1 { sum += u32::from(u16::from_be_bytes([data[3], data[4]])); }
                }
                assert_eq!(sum, 2000);
                runs += 1;
            }
        }
    }
    assert_eq!(runs, 24);
}
`;
