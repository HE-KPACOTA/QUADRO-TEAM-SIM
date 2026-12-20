// Run from the game root. Only files in arm-osd.patch are touched.
// Check both directions first. Never use --reject, --index or --3way.
import { readFileSync, realpathSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const dir = fileURLToPath(new URL('.', import.meta.url));
const root = realpathSync(resolve(dir, '../..'));
const patch = resolve(dir,'arm-osd.patch');
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const signature = '44d61d67544e17229fb28b013411b94c1a6ce6ed013120ddee2590d10c6996c9';
const typeface = '350c8e8993c8afbac73c8830eb26424c3a26774cc0a60fc155240963eb399a5a';
const required = ['package.json','index.html','src/main.js','src/osd/flight.js','src/input/keyboard.js'];
function requireThat(ok, message) { if (!ok) throw new Error(message); }
function git(args, input) {
  const cmd = spawnSync('git', args, { cwd:root, encoding:'utf8', input });
  if (cmd.error) throw cmd.error;
  return cmd;
}
function main() {
  const args = process.argv.slice(2);
  requireThat(args.length===0 || (args.length===1 && ['--check','--undo'].includes(args[0])),
    'Используйте install.mjs, install.mjs --check или install.mjs --undo');
  requireThat(realpathSync('.')===root && required.every(file=>existsSync(resolve(root,file))),
    'Откройте корень проекта QUADRO.TEAM SIM с установленным редактором OSD.');
  requireThat(digest(patch)===signature, 'Изменён файл arm-osd.patch. Проверьте комплект.');
  const where = git(['rev-parse','--show-prefix']);
  const prefix = where.status===0 ? where.stdout.trimEnd().replace(/\/$/,'') : '';
  // Some local builds used P instead of F. Preserve that original case
  // in the hunk context for both install and undo. Never add P twice.
  let diff = readFileSync(patch, 'utf8');
  const keyboard = readFileSync('src/input/keyboard.js','utf8');
  const oldP = "        case 'KeyP': this.edges.arm = true; break;";
  const addedF = "        case 'KeyF':\n" + oldP;
  if (keyboard.includes(oldP) &&
      (!keyboard.includes("case 'KeyF':") || keyboard.includes(addedF))) {
    diff = diff.replace("+        case 'KeyP':\n         case 'KeyF': this.edges.arm = true; break;",
      "+        case 'KeyF':\n " + oldP);
  }
  const apply = (...flags) => git(['apply','--binary','--whitespace=nowarn',
    ...(prefix ? ['--directory='+prefix] : []),...flags,'-'],diff);
  const files = apply('--numstat');
  requireThat(files.status===0 && files.stdout.trim().split('\n').length===15,
    files.stderr || 'Git не видит все 15 файлов патча. Проверьте текущий каталог.');
  const check = () => apply('--check');
  const reverseCheck = () => apply('--reverse','--check');
  const installed = () => reverseCheck().status===0 && existsSync('src/osd/pixel/quadro-osd.woff') &&
    digest('src/osd/pixel/quadro-osd.woff')===typeface;
  const before = check();
  if (before.status!==0) {
    requireThat(installed(), 'Конфликт. Изменения не применены.\n'+before.stderr);
    if (args[0]==='--undo') {
      const undo = apply('--reverse');
      requireThat(undo.status===0 && check().status===0, undo.stderr || 'Проверьте обратный патч.');
      console.log('Изменения ARM и OSD отменены.');
    } else console.log('Патч уже установлен. Проверены обратное применение и шрифт.');
    return;
  }
  if (args[0]==='--undo') { console.log('Патч не установлен.'); return; }
  if (args[0]==='--check') { console.log('Патч совместим. Изменений нет.'); return; }
  const done = apply();
  requireThat(done.status===0,done.stderr);
  requireThat(installed(),'Проверьте файлы после применения. Не удалось подтвердить обратный патч и WOFF.');
  console.log('Установлено. ARM по P и F, пиксельный OSD. Проверена контрольная сумма шрифта.');
}
try { main(); } catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
