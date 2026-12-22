// MSYS2 is a build-time dependency only. Run the exact lockstep target in the
// msys environment, NOT a MinGW shell. Cargo itself runs outside that shell.
import { copyFileSync, existsSync } from 'node:fs';
import { join, win32 } from 'node:path';
import { tmpdir } from 'node:os';

export function preflightDir() {
  const temp = process.env.QUADRO_BUILD_TMP || process.env.RUNNER_TEMP || tmpdir();
  if (!/^[a-z]:[\\/]/i.test(temp) || /[\s"'\r\n]/.test(temp) || !existsSync(temp)) {
    throw Error('Для сборки укажите существующий QUADRO_BUILD_TMP без пробелов, например C:\\quadro-build.');
  }
  return temp;
}

export function prepareWindowsOfs(ofs, changeOnce) {
  const fc = join(ofs, 'crates/ofs-fc/src/sitl/process.rs');
  const cleanup = 'pub fn run_cleanup(argv: &[String]) {';
  changeOnce(fc, cleanup, cleanup + '\n    if std::env::var_os("QUADRO_CHILD_ONLY").is_some() { return; }');
  const command = 'let mut cmd = Command::new(program);';
  changeOnce(fc, command, command +
    '\n    std::os::windows::process::CommandExt::creation_flags(&mut cmd, 0x0800_0000);');
  const src = join(ofs, 'crates/ofs-sim/src');
  copyFileSync(new URL('./windows-job.rs', import.meta.url), join(src, 'quadro_job.rs'));
  const entry = join(src, 'main.rs');
  changeOnce(entry, '#[tokio::main]', 'mod quadro_job;\n\n#[tokio::main]');
  const parse = 'let args = Args::parse();';
  changeOnce(entry, parse, parse + '\n    quadro_job::attach()?;');
}

// Upstream Windows SITL binds wildcard TCP to work around TIME_WAIT on
// fast reboots. Keep loopback-only binds and the exclusive port probe.
// Abort old accepted UART sockets on close so the next SITL can immediately
// reclaim its own ports. Never enable Windows SO_REUSEADDR on the listener.
export function prepareWindowsUart(bf, changeOnce) {
  const marker = '    /* Create client stream */';
  changeOnce(join(bf, 'lib/main/dyad/dyad.c'), marker, `#ifdef __CYGWIN__
    if (sockfd == INVALID_SOCKET) return;
    {
      struct linger resetOnClose = { 1, 0 };
      if (setsockopt(sockfd, SOL_SOCKET, SO_LINGER, &resetOnClose, sizeof(resetOnClose)) != 0) {
        close(sockfd);
        return;
      }
    }
#endif
` + marker);
}

const make = String.raw`
LC_ALL=C make TARGET=SITL OPTIMISATION_BASE="-ffast-math -fmerge-all-constants" \
  EXTRA_FLAGS="-DENABLE_GAZEBO_BRIDGE=0 -DENABLE_SIMULATOR_EXTERNAL_TIME=1 -DUSE_CRSF_LINK_STATISTICS" \
  -j"$QTS_JOBS"
cp obj/main/betaflight_SITL.elf obj/main/betaflight_SITL.exe
stage="$(cygpath -au "$QTS_STAGE")"
notes="$stage/MSYS2-NOTICES"
mkdir -p "$notes"
ldd obj/main/betaflight_SITL.exe > obj/main/linked.txt
if grep -Fi 'not found' obj/main/linked.txt; then exit 1; fi
awk '$3 ~ /^\/usr\/bin\/msys-.*\.dll$/ { print $3 }' obj/main/linked.txt | sort -u > obj/main/msys-dlls.txt
while IFS= read -r lib; do
  cp "$lib" "$stage/bin/"
  pkg="$(pacman -Qoq "$lib")"
  pacman -Q "$pkg" >> "$notes/packages.txt"
  LC_ALL=C pacman -Qi "$pkg" > "$notes/$pkg.txt"
  if [[ -d /usr/share/licenses/$pkg ]]; then cp -RL "/usr/share/licenses/$pkg" "$notes/"; fi
done < obj/main/msys-dlls.txt
test -s "$stage/bin/msys-2.0.dll"
test -s "$stage/bin/msys-gcc_s-seh-1.dll"
if [[ -d /usr/share/licenses/common ]]; then
  cp -RL /usr/share/licenses/common "$notes/"
fi
printf '%s\n' 'MSYS2 runtime and compiler libraries. Exact installed packages in packages.txt.' \
  'Package sources: https://repo.msys2.org/msys/sources/' \
  'Build recipes: https://github.com/msys2/MSYS2-packages/' > "$notes/SOURCES.txt"
`;

export function msys(run, env, dir, stage, jobs) {
  const root = env.QUADRO_MSYS_ROOT || 'C:\\msys64';
  const bash = win32.join(root, 'usr', 'bin', 'bash.exe');
  if (!/^[a-z]:[\\/]/i.test(root) || !existsSync(bash)) {
    throw Error('Требуется MSYS2 (MSYS). Укажите QUADRO_MSYS_ROOT, например C:\\msys64.');
  }
  const test = 'command -v gcc make python3 ldd pacman cygpath; gcc --version; make --version';
  const command = 'export PATH=/usr/bin:/bin LC_ALL=C\n' + (stage ? make : test);
  const vars = { ...env, MSYSTEM:'MSYS', QTS_STAGE:stage || '', QTS_JOBS:String(jobs || 1) };
  for (const key of ['BASH_ENV', 'ENV', 'MSYS2_ARG_CONV_EXCL', 'MSYS2_ENV_CONV_EXCL']) delete vars[key];
  run(bash, ['--noprofile', '--norc', '-euo', 'pipefail', '-c', command], dir, false, vars);
}
