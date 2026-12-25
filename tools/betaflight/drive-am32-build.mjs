// QUADRO Drive Lab. Build only the pinned AM32 v2.22 host target, never a
// flashable image. Native adapter fragments below are GPL-3.0, like AM32.
// The source archive includes this build recipe and the original source.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

export const AM32_SHA = '3863f9dfd9132cc0f6d42dce5dede49faa72c8ca';

// AM32's "IO.h" collides with UCRT <io.h> on a case-insensitive
// filesystem. Only quoted includes may search the firmware directories.
// Likewise keep Inc/signal.h separate from the C runtime's <signal.h>.
export const firmwareHeaders = Object.freeze(['-iquote', 'Mcu/SITL/Inc', '-iquote', 'Inc']);

// Input is a sequence of complete bidirectional DShot300 frames on a
// private pipe. Every command advances a fixed number of 500 us periods.
// Stock AM32 still decodes edges via DMA, commands phases, commutates
// the simulated BLDC and calculates telemetry. No UDP endpoints are opened.
const qts = String.raw`
#include "motor.h"
#include <math.h>
extern uint32_t desync_happened;

static double mean[8];
static unsigned samples;
static bool paired;
static uint16_t frame_in;
static bool frame_ready;

void qts_step(uint64_t now)
{
    static unsigned left;
    static uint64_t deadline;
    motor_add_signals(mean);
    ++samples;
    if (now < deadline) return;
    if (left == 0) {
        if (deadline != 0) {
            double theta, w, currents[3];
            motor_get_state(&theta, &w, currents);
            printf("Q %llu %.4f %.5f %.6f %u %u %u",
                (unsigned long long)(deadline / 1000), w * (30.0 / 3.141592653589793),
                mean[6] / samples, mean[7] / samples, (unsigned)stats.replies,
                (unsigned)stats.dropped, (unsigned)desync_happened);
            if (paired) printf(" %u %u", qts_levels[0], qts_levels[1]);
            putchar('\n');
            if (fflush(stdout) != 0) _exit(4);
        }
        samples = 0;
        memset(mean, 0, sizeof(mean));
        unsigned word;
        double volts, kq;
        char line[128];
        if (!fgets(line, sizeof(line), stdin)) _exit(feof(stdin) ? 0 : 4);
        if (sscanf(line, "%u %u %lf %lf", &word, &left, &volts, &kq) != 4 ||
            !left || left > 200 || word > 65535 ||
            !(volts >= 1 && volts <= 60 && kq >= 0 && kq <= 0.0001)) _exit(3);
        paired = left == 2;
        qts_levels[0] = qts_levels[1] = 0;
        frame_in = (uint16_t)word;
        sitl_cfg.battery.voltage = (float)volts;
        sitl_cfg.motor.load_k_omega2 = (float)kq;
    }
    --left;
    qts_slot = paired && left == 0 ? 1 : 0;
    deadline += 500000ULL;
    frame_ready = true;
}
`;

const settings = String.raw`
    unsigned timing, pwm, start, brake;
    char line[80];
    if (!fgets(line, sizeof(line), stdin) ||
        sscanf(line, "%u %u %u %u", &timing, &pwm, &start, &brake) != 4 ||
        timing < 10 || timing > 42 || pwm < 16 || pwm > 48 ||
        start < 50 || start > 150 || brake < 1 || brake > 10) exit(3);
    buf.advance_level = (uint8_t)timing;
    buf.auto_advance = 0;
    buf.variable_pwm = 0;
    buf.pwm_frequency = (uint8_t)pwm;
    buf.startup_power = (uint8_t)start;
    buf.driving_brake_strength = (uint8_t)brake;
    bool changed = true;`;

// Emit modified translation units separately. The checkout and its GPL
// license remain pristine for the corresponding-source archive.
function adapter(source, file, sha, apply) {
  const bytes = readFileSync(join(source, 'Mcu/SITL/Src', file));
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== sha) {
    const eol = bytes.includes('\r\n') ? ' · обнаружены CRLF' : '';
    throw Error('AM32 v2.22 · другая версия исходника ' + file + eol +
      ' · SHA-256 ' + actual + ' · ожидался ' + sha);
  }
  const updated = apply(bytes.toString('utf8'));
  const dest = 'qts-' + file;
  writeFileSync(join(source, dest), '// Modified for QUADRO Drive Lab v4 · 2026-12-25\n' + updated, {flag:'wx'});
  return dest;
}

export function buildAM32({source, output, env = process.env}) {
  const host = process.platform;
  const win = host === 'win32';
  const mac = host === 'darwin';
  const main = adapter(source, 'sitl_main.c', 'e6eb3eb5c5256dc5800e2353b1bfe6f4bd90f015f695e8f0bf42cdf49a83f4e4',
    x => x.replace('bool changed = false;', settings)
      .replace('sitl_config_init(argc, argv);', `sitl_config_init(argc, argv);
    sitl_cfg.can_uri = "none";
    sitl_cfg.state_port = 0;
    sitl_cfg.input_port = 0;
    sitl_cfg.input_type = 1;
    sitl_cfg.exit_on_reset = true;`));
  // Use AM32's existing firmware progress hooks as cooperative yield points.
  // An intercepted register read costs 100 ns, a main-loop tick 2 us by
  // default. Keep the 500 ns physics steps and nested NVIC dispatch. This
  // host-specific timing model avoids suspending another OS thread in an
  // arbitrary instruction. It does not predict actual MCU cycle timings.
  const scheduler = adapter(source, 'sitl_sched.c', 'f0149d740db762a51a281db47482df51a7fe7de3069d508609d3492a62623412',
    x => x.replace('sitl_state_step(sim_time_ns_v);', 'extern void qts_step(uint64_t); qts_step(sim_time_ns_v);')
      .replace('void sitl_fw_progress(void)\n{', 'static void qts_run(uint32_t ns);\nstatic bool qts_active;\nvoid sitl_fw_progress(void)\n{\n    qts_run(sitl_cfg.sim.isr_read_ns);')
      .replace('void sitl_fw_loop_tick(void)\n{', 'void sitl_fw_loop_tick(void)\n{\n    qts_run(sitl_cfg.sim.loop_time_ns);')
      .replace('return pthread_equal(pthread_self(), sim_thread_id);', 'return qts_active;')
      .replace(/void sitl_start_sim_thread\(void\)\s*\{[\s\S]*$/, `
static void qts_run(uint32_t ns)
{
    static uint32_t remainder;
    if (qts_active) return;
    qts_active = true;
    remainder += ns;
    while (remainder >= sitl_cfg.sim.physics_dt_ns) {
        remainder -= sitl_cfg.sim.physics_dt_ns;
        sim_step_once();
        watchdog_check();
        run_pending_irqs();
    }
    qts_active = false;
}

void sitl_start_sim_thread(void)
{
    sitl_cfg.sim.fw_lag_max_ns = 0;
    sitl_cfg.speedup = 0;
}`));
  const input = adapter(source, 'sitl_input.c', '960f4d7001e7b8959c250cd5d74077cac0ff409273c612a008d0740fabaf1134',
    x => x.replace('static struct sockaddr_in last_sender;\nstatic bool have_sender;', '')
      .replace('static uint8_t last_type = SITL_INPUT_DSHOT300;', '')
      // Sample the 21 physical line levels before the host's own decoder.
      // No reply leaves the corresponding slot at zero. Never synthesize RPM.
      .replace('void sitl_input_send_reply(void)\n{', `static unsigned qts_levels[2], qts_slot;
void sitl_input_send_reply(void)
{
    unsigned levels = 0;
    for (int j = 1; j <= 21; ++j) {
        levels = (levels << 1) | (gcr[buffer_padding + j] != 0);
    }
    qts_levels[qts_slot] = levels;`)
      .replace(/} else if \(fd >= 0 && have_sender\) \{[\s\S]*?stats\.replies\+\+;/,
        '} else {\n        stats.replies++;')
      .replace(/void sitl_input_poll\(void\)\s*\{\s*if \(fd < 0\) \{\s*return;\s*}/, qts + '\nvoid sitl_input_poll(void)\n{')
      .replace(/    \/\/ header \(6 bytes\)[\s\S]*?    stats\.frames\+\+;/,
        `    if (!frame_ready) return;
    frame_ready = false;
    pin_floating = false;
    pin_idle_level = 1;
    stats.frames++;`)
      .replace('synth_frame(pkt.type, pkt.data);', 'synth_frame(SITL_INPUT_DSHOT300, frame_in);'));
  const dirs = ['Src', 'Mcu/SITL/Src', 'Mcu/SITL/sim', 'Src/DroneCAN',
    'Src/DroneCAN/dsdl_generated/src', 'Src/DroneCAN/libcanard'];
  const files = dirs.flatMap(dir => readdirSync(join(source, dir)).sort()
    .filter(x => x.endsWith('.c') && ![main, input, scheduler].includes('qts-' + x))
    .map(x => dir + '/' + x));
  const ucrt = join(env.QUADRO_MSYS_ROOT || 'C:\\msys64', 'ucrt64', 'bin');
  const cc = win ? join(ucrt, 'gcc.exe') : 'cc';
  if (win && !existsSync(cc)) throw Error('Установите mingw-w64-ucrt-x86_64-gcc в MSYS2.');
  const args = ['-DAM32_MCU="SITL"', '-DAM32_SITL_CAN', ...firmwareHeaders, '-IMcu/SITL/sim',
    '-D_GNU_SOURCE', '-DCANARD_64_BIT=(__SIZEOF_POINTER__ == 8)', '-funsigned-char',
    '-O2', '-fno-strict-aliasing', '-pthread', '-ISrc/DroneCAN', '-ISrc/DroneCAN/libcanard',
    '-ISrc/DroneCAN/dsdl_generated/include', '-o', resolve(output),
    ...(!mac ? ['-fsingle-precision-constant'] : []), ...files, main, input, scheduler,
    '-lm', ...(win ? ['-static', '-static-libgcc', '-lws2_32'] : ['-ldl'])];
  const compilerEnv = {...env};
  if (win) {
    for (const key of Object.keys(compilerEnv)) if (key.toLowerCase() === 'path') delete compilerEnv[key];
    compilerEnv.PATH = ucrt + ';' + (env.PATH || env.Path || '');
  }
  const r = spawnSync(cc, args, {cwd:source, windowsHide:true, env:compilerEnv, stdio:'inherit', timeout:180000});
  if (r.error || r.status !== 0) throw Error('AM32 SITL · ошибка сборки ' + (r.error?.message || r.status));
}
