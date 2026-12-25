// SPDX-License-Identifier: GPL-3.0-or-later
//! QUADRO Drive Lab. Two mutually exclusive owners of the shaft:
//! averaged R-L and duty dynamics for realtime, or one real AM32 process
//! per motor on the timed lab stand. OFS alone owns pack voltage, inertia
//! reactions on the airframe, wind, faults, thermal and inertial sensors.
use crate::vehicle::Drivetrain;
use ofs_config::QuadConfig;
use ofs_core::{names, Bus, Model, Signal, SimError, StepCtx};
use std::f64::consts::TAU;
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdout, Command, Stdio};

type Result<T> = std::result::Result<T, SimError>;
fn bad(msg: impl std::fmt::Display) -> SimError {
    SimError::InvalidArgument(format!("Drive Lab: {msg}"))
}
struct Aero {
    kt: f64, // N / (rad/s)^2
    kq: f64, // N m / (rad/s)^2
    advance: [[f64; 2]; 86],
}
static TABLE: [Aero; 3] = [/*TABLE*/];

impl Aero {
    fn coefficients(&self, omega: f64, inflow: f64) -> (f64, f64) {
        // OFS's positive inflow is DESCENT. CCBlade's positive advance
        // is climb. Extrapolation beyond the computed J range is disabled.
        if inflow > 0.0 {
            // Descent: use a bounded OFS windmilling approximation. The
            // firmware stand accepts resistive, non-negative loads only.
            let j = inflow * TAU / (omega.abs().max(1.0) * 0.127);
            return (self.kt, self.kq * (1.0 - j).max(-1.0));
        }
        let x = (-inflow * TAU * 100.0 / (omega.abs().max(1.0) * 0.127)).clamp(0.0, 85.0);
        let i = (x as usize).min(84);
        let lerp = |k: usize| {
            let a = self.advance[i][k];
            a + (self.advance[i+1][k] - a) * (x - i as f64)
        };
        (self.kt * lerp(0), self.kq * lerp(1))
    }
}

pub struct Profile {
    blades: usize,
    settings: [[u8; 4]; 4],
    firmware: Option<PathBuf>,
    work: PathBuf,
    payload: String,
    charged: f64,
}

pub fn load(cfg: &QuadConfig) -> Result<Option<Profile>> {
    let Some(dir) = std::env::var_os("QUADRO_DRIVE_WORK") else { return Ok(None) };
    let work = PathBuf::from(dir);
    let payload = match fs::read_to_string(work.join("drive4.in")) {
        Ok(v) => v,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(bad(e)),
    };
    let words: Vec<u8> = payload.split_whitespace().map(|x| x.parse().map_err(bad)).collect::<Result<_>>()?;
    if words.len() != 18 || words[0] != 4 || !(2..=4).contains(&words[1])
        || cfg.frame.motor_positions_frd_m.len() != 4 || cfg.sim.base_hz != 8000
        || cfg.props.iter().any(|p| (p.diameter_m - 0.127).abs() > 2.54e-6) {
        return Err(bad("expected 4-channel 5in profile at 8 kHz"));
    }
    let mut settings = [[0u8; 4]; 4];
    for (m, bytes) in settings.iter_mut().zip(words[2..].chunks_exact(4)) {
        m.copy_from_slice(bytes);
        if !(10..=42).contains(&m[0]) || !(16..=48).contains(&m[1]) ||
            !(50..=150).contains(&m[2]) || !(1..=10).contains(&m[3]) {
            return Err(bad("invalid ESC settings"));
        }
    }
    let firmware = std::env::var_os("QUADRO_DRIVE_AM32").map(PathBuf::from);
    Ok(Some(Profile { blades: words[1] as usize, settings, firmware, work, payload, charged: f64::from(cfg.battery.cells) * 4.2 }))
}

impl Profile {
    // Hub mass is unknown. Use the existing 3-blade inertia as an anchor,
    // with identical scale in the motor and the body momentum equations.
    pub fn prop_scale(&self) -> f64 { self.blades as f64 / 3.0 }
    pub fn unit(&self, index: usize, d: Drivetrain, bus: &mut Bus) -> Result<Drive> {
        let inertia = d.motor.rotor_inertia_kgm2 + d.prop_inertia_kgm2 * self.prop_scale();
        let data = &TABLE[self.blades - 2];
        let tune = self.settings[index];
        let stand = self.firmware.as_ref().map(|exe| Stand::new(
            exe, self.work.join(format!("drive-m{}", index+1)), tune, &d, inertia, data.kq, self.charged,
        )).transpose()?;
        if index == 3 { fs::write(self.work.join("drive4.out"), &self.payload).map_err(bad)?; }
        let fault = bus.signal(&names::fault_motor_scale(index));
        let prop = bus.signal(&names::fault_prop_thrust_scale(index));
        bus.set(fault, 1.0);
        bus.set(prop, 1.0);
        Ok(Drive {
            name: format!("drive_lab.{index}"), stand, data, tune, inertia,
            ke: 60.0 / (TAU * d.motor.kv_rpm_per_v), d, fault, prop,
            i: 0.0, duty: 0.0, w: 0.0, theta: 0.0,
            levels: bus.signal(&format!("quadro.bdshot.{index}")),
            cmd: bus.signal(&names::motor_cmd(index)),
            vbus: bus.signal(names::BATTERY_VOLTAGE),
            flow: bus.signal(&names::prop_inflow(index)),
            torque: bus.signal(&names::prop_torque(index)),
            thrust: bus.signal(&names::prop_thrust(index)),
            speed: bus.signal(&names::motor_omega(index)),
            accel: bus.signal(&names::motor_omega_dot(index)),
            position: bus.signal(&names::motor_theta(index)),
            phases: bus.signal(&names::motor_current(index)),
            ibus: bus.signal(&names::esc_bus_current(index)),
            output: bus.signal(&names::esc_duty(index)),
        })
    }
}

pub struct Drive {
    name: String, data: &'static Aero, d: Drivetrain, tune: [u8; 4], stand: Option<Stand>,
    inertia: f64, ke: f64, i: f64, duty: f64, w: f64, theta: f64,
    levels: Signal<f64>,
    fault: Signal<f64>, prop: Signal<f64>, cmd: Signal<f64>, vbus: Signal<f64>,
    flow: Signal<f64>, torque: Signal<f64>, thrust: Signal<f64>, speed: Signal<f64>,
    accel: Signal<f64>, position: Signal<f64>, phases: Signal<f64>, ibus: Signal<f64>, output: Signal<f64>,
}

impl Drive {
    // Approximate BLDC terminal-equivalent R-L dynamics, explicitly *not*
    // cycle-accurate firmware. Assume 8 uH per phase in a two-phase path.
    fn averaged(&mut self, dt: f64, cmd: f64, pack: f64, load: f64, health: f64) -> f64 {
        let [timing, pwm, start, brake] = self.tune.map(f64::from);
        let tau = self.d.esc.response_tau_s + 0.0005 / pwm; // half a PWM period
        self.duty += (cmd - self.duty) * (1.0 - (-dt / tau).exp());
        let r = self.d.motor.resistance_ohm;
        let l = 16.0e-6;
        // Approximate the lag compensated by electrical advance. Use
        // the SAME effective constant for BEMF and torque (energy balance).
        let advance = ((timing - 10.0) * 0.9375).to_radians();
        let phase = (7.0 * self.w * l / r).atan().min(0.524);
        let ke = self.ke * (phase - advance).cos();
        let drive = self.duty * pack;
        let no_load = pack / self.ke;
        let startup = (1.0 - self.w / (no_load * 0.12).max(1.0)).clamp(0.0, 1.0);
        let limit = self.d.esc.current_limit_a;
        let forward = limit * (1.0 - startup * (1.0 - start / 150.0));
        let desired = ((drive - self.w * ke) / r).clamp(-limit * brake / 10.0, forward) * health;
        self.i += (desired - self.i) * (1.0 - (-r * dt / l).exp());
        if health == 0.0 || pack <= 0.0 { self.i = 0.0; }
        let friction = self.ke * self.d.motor.no_load_current_a * (self.w / 20.0).min(1.0);
        self.w = (self.w + dt * (ke * self.i - friction - load) / self.inertia).max(0.0);
        self.duty * self.i
    }
}

impl Model for Drive {
    fn name(&self) -> &str { &self.name }
    fn rate_divisor(&self) -> u32 { 1 }
    fn step(&mut self, ctx: &StepCtx, bus: &mut Bus) -> Result<()> {
        let dt = ctx.dt_s;
        let cmd = bus.get(self.cmd).clamp(0.0, 1.0);
        let v = bus.get(self.vbus).max(0.0);
        let health = bus.get(self.fault).clamp(0.0, 1.0);
        let scale = bus.get(self.prop).clamp(0.0, 1.0);
        let old = self.w;
        let (kt, kq) = self.data.coefficients(old, bus.get(self.flow));
        let q = scale * if self.stand.is_some() { kq.max(0.0) } else { kq };
        let ibus = if let Some(stand) = &mut self.stand {
            // Step two × 500 us DShot frames per FC exchange. Launch the four native
            // processes before collecting any reply, then interpolate the
            // shaft trajectory through the 8 kHz rigid-body ticks. This is
            // a 1 kHz coupling bench, not a phase-accurate flight mode.
            match ctx.tick % 8 {
                0 => stand.send(cmd * health, v, q)?,
                1 => {
                    let levels = stand.collect(old)?;
                    bus.set(self.levels, levels);
                    self.w += stand.delta;
                },
                _ => self.w += stand.delta,
            }
            self.duty = cmd;
            // Phase RMS is not available in this stream. Winding current
            // below is a bounded diagnostic estimate, not fed to the pack.
            let lim = self.d.esc.current_limit_a;
            self.i = (stand.amps / cmd.max(0.05)).clamp(-lim, lim);
            stand.amps
        } else {
            self.averaged(dt, cmd, v, q * old * old, health)
        };
        self.theta = (self.theta + self.w * dt).rem_euclid(TAU);
        bus.set(self.thrust, kt * scale * self.w.abs() * self.w);
        bus.set(self.torque, q * self.w.abs() * self.w);
        bus.set(self.speed, self.w);
        bus.set(self.accel, (self.w - old) / dt);
        bus.set(self.position, self.theta);
        bus.set(self.phases, self.i);
        bus.set(self.ibus, ibus);
        bus.set(self.output, self.duty);
        Ok(())
    }
}

// Offline, explicit developer test only. No shell, no sockets. The executable
// comes from the signed app's runtime manifest, never from a pilot profile.
// Input 0 = disarm, 1..47 are reserved DShot commands and never emitted.
fn dshot(cmd: f64) -> u16 {
    let v = if cmd <= 0.0 { 0 } else { 48 + (1999.0 * cmd.clamp(0.0,1.0)).round() as u16 };
    let bits = v << 1;
    (bits << 4) | (!(bits ^ (bits >> 4) ^ (bits >> 8)) & 15)
}
struct Stand {
    child: Child,
    pipe: BufReader<ChildStdout>,
    micros: u64,
    delta: f64,
    amps: f64,
    report: PathBuf,
    supply: f64,
}
impl Drop for Stand {
    fn drop(&mut self) {
        self.child.stdin.take();
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
impl Stand {
    fn new(exe: &Path, work: PathBuf, tune: [u8;4], d: &Drivetrain, inertia: f64, kq: f64, volts: f64) -> Result<Self> {
        if !exe.is_absolute() { return Err(bad("absolute AM32 runtime path required")); }
        fs::create_dir_all(&work).map_err(bad)?;
        let [timing, pwm, start, brake] = tune;
        let motor = &d.motor;
        let (l, b) = (8e-6, 5e-7);
        let json = format!(r#"{{
            "motor":{{"kv":{},"poles":14,"resistance":{},"inductance":{l},"inertia":{inertia},
            "damping":{b},"static_friction":0.002,"load_k_omega2":{kq}}},
            "battery":{{"voltage":{volts},"resistance":0,"capacitance":0}},
            "esc":{{"rds_on":0.006,"diode_vf":0.7,"temperature_c":38,"commutation_transfer":1.0}},
            "sim":{{"comparator_hysteresis_mv":0,"comparator_noise_mv":5,
                   "comparator_phase_rc_ns":800,"comparator_neutral_rc_ns":800}}
        }}"#, motor.kv_rpm_per_v, motor.resistance_ohm * 0.5);
        fs::write(work.join("motor.json"), json).map_err(bad)?;
        let mut process = Command::new(exe);
        process.current_dir(&work)
            .args(["--config", "motor.json", "--speedup", "0", "--eeprom", "data.bin"])
            .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::inherit());
        #[cfg(windows)]
        std::os::windows::process::CommandExt::creation_flags(&mut process, 0x0800_0000);
        let mut child = process.spawn().map_err(bad)?;
        let pipe = BufReader::new(child.stdout.take().ok_or_else(||bad("stdout"))?);
        let mut s = Self { child, pipe, micros:0, delta:0.0, amps:0.0, supply:volts, report:work.join("status.txt") };
        writeln!(s.child.stdin.as_mut().unwrap(), "{timing} {pwm} {start} {brake}").map_err(bad)?;
        Ok(s)
    }
    fn send(&mut self, cmd: f64, volts: f64, kq: f64) -> Result<()> {
        let v = if self.micros == 0 && volts < 1.0 { self.supply } else { volts };
        if !(1.0..=60.0).contains(&v) || !(0.0..=1e-4).contains(&kq) {
            return Err(bad("AM32 bench voltage or load outside validated domain"));
        }
        let input = self.child.stdin.as_mut().unwrap();
        writeln!(input, "{} 2 {v:.6} {kq:.14}", dshot(cmd)).map_err(bad)
    }
    fn collect(&mut self, old: f64) -> Result<f64> {
        let mut line = String::new();
        self.pipe.read_line(&mut line).map_err(bad)?;
        self.micros += 1000;
        let cols: Vec<_> = line.split_whitespace().collect();
        if cols.len() != 10 || cols[0] != "Q" || cols[1].parse::<u64>().map_err(bad)? != self.micros {
            return Err(bad("AM32 clock mismatch"));
        }
        let rpm = cols[2].parse::<f64>().map_err(bad)?;
        self.amps = cols[4].parse::<f64>().map_err(bad)?;
        if !rpm.is_finite() || !self.amps.is_finite() { return Err(bad("non-finite AM32 sample")); }
        self.delta = (rpm * TAU / 60.0 - old) / 7.0;
        let first = cols[8].parse::<u64>().map_err(bad)?;
        let second = cols[9].parse::<u64>().map_err(bad)?;
        if first >= (1 << 21) || second >= (1 << 21) { return Err(bad("invalid AM32 line sample")); }
        if self.micros % 100000 == 0 { fs::write(&self.report, cols[..8].join(" ")).map_err(bad)?; }
        // 42 bits fit exactly in the scalar signal on the OFS bus.
        Ok((first | (second << 21)) as f64)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dshot_disarm_and_range() {
        assert_eq!(dshot(0.0), 15);
        for (u,n) in [(0.00001,48), (1.0,2047)] {
            let frame = dshot(u);
            assert_eq!(frame >> 5, n);
            assert_eq!((frame ^ (frame >> 4) ^ (frame >> 8) ^ (frame >> 12)) & 15, 15);
        }
    }
    #[test]
    fn coefficients_and_flow_sign() {
        for p in &TABLE {
            assert_eq!(p.coefficients(500.0,0.0), (p.kt,p.kq));
            assert!(p.coefficients(500.0,-5.0).0 < p.kt);
            assert!(p.coefficients(500.0,20.0).1 < 0.0);
            assert!(p.coefficients(0.0,-100.0).0.is_finite());
        }
    }
}
