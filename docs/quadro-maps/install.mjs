// Optional integration. Run from a clone with the QUADRO main menu installed.
// Paths are relative to the project root. No package install, staging or commit.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
const args = process.argv.slice(2);
const checkOnly = args.length === 1 && args[0] === '--check';
if (args.length && !checkOnly) stop('Допустим единственный параметр --check.');

function stop(message) {
  console.error(message);
  process.exit(1);
}

function git(...args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.error) stop('Не удалось запустить Git. ' + result.error.message);
  return result;
}

const repo = git('rev-parse', '--show-prefix');
if (repo.status !== 0 || repo.stdout.trim()) {
  stop('Распакуй папки map-editor и docs в корень Git-клона симулятора.');
}
for (const path of ['map-editor/index.html', 'index.html', 'vite.config.js', 'src/ui/main-menu.css', 'src/ui/MainMenu.js']) {
  if (!existsSync(path)) stop('Не найден файл ' + path + '. Проверь наличие главного меню QUADRO и распаковку архива.');
}

const patches = ['docs/quadro-maps/menu.patch'];
if (existsSync('tests/browser/main-menu.spec.js')) patches.push('docs/quadro-maps/qa-menu.patch');
const pending = [];
for (const path of patches) {
  if (!existsSync(path)) stop('Файл ' + path + ' отсутствует. Проверь распаковку архива.');
  const result = git('apply', '--check', path);
  if (!result.status) {
    pending.push(path);
  } else if (!git('apply', '--reverse', '--check', path).status) {
    console.log(path + ' уже применён.');
  } else {
    stop(result.stderr.trim() + '\nПроверка остановлена до изменения файлов. Объедини отличия в меню, настройках Vite или тестах вручную. Редактор можно открыть через npm run dev по адресу /map-editor/index.html.');
  }
}
if (pending.length) {
  const check = git('apply', '--check', ...pending);
  if (check.status !== 0) stop(check.stderr.trim());
  if (!checkOnly) {
    const apply = git('apply', ...pending);
    if (apply.status !== 0) stop(apply.stderr.trim());
  }
}
console.log(checkOnly ? 'Проверка пройдена. Файлы не изменены.' :
  'В главном меню доступна ссылка «Редактор карт». Перезапусти npm run dev или собери обе страницы командой npm run build.');
