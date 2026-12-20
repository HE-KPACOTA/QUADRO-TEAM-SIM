// Install from the project root without staging or committing any changes.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
const args = process.argv.slice(2);
const dryRun = args.length === 1 && args[0] === '--check';
if (args.length && !dryRun) fail('Запусти node docs/quadro-controller/install.mjs [--check]');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function git(...args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.error) fail('Не удалось запустить Git. ' + result.error.message);
  return result;
}

function conflict(details) {
  fail(details.trim() + '\nПроверка остановлена до записи изменений. ' +
    'Для адаптации патча к местным правкам выполни /quadro-controller в OpenCode.');
}

if (!['package.json', 'index.html', 'src/main.js', 'src/ui/Menu.js'].every(existsSync)) {
  fail('Распакуй архив в корень проекта рядом с package.json, index.html и src/.');
}
const prefix = git('rev-parse', '--show-prefix');
if (prefix.status !== 0 || prefix.stdout.trim()) {
  fail('Установщик должен лежать в docs/quadro-controller/ в корне Git-клона симулятора.');
}

let pkg, html;
try {
  pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  html = readFileSync('index.html', 'utf8');
} catch (error) {
  fail('Не удалось прочитать файлы проекта. ' + error.message);
}

// Check the actual integration. An unpacked QUADRO-Pause archive alone
// does not mean that the previous update has been applied.
if (!existsSync('src/ui/Pause.js') || !existsSync('src/ui/pause.css') || !html.includes('pause-board')) {
  const next = existsSync('docs/quadro-pause/install.mjs')
    ? 'Сначала установи QUADRO-Pause командой node docs/quadro-pause/install.mjs.'
    : 'Сначала распакуй и установи предыдущий комплект QUADRO-Pause.';
  fail('Меню паузы QUADRO.TEAM SIM не найдено или установлено частично. ' + next +
    '\nЗатем повтори установку настройки пульта. Если меню уже переделано вручную, ' +
    'выполни /quadro-controller в OpenCode.');
}

const version = existsSync('src/i18n/index.js') ? 'localized'
  : existsSync('src/start.js') && existsSync('src/ui/MainMenu.js') ? 'menu' : 'stock';
const hasQA = Boolean(pkg.scripts?.qa &&
  (pkg.devDependencies?.['@playwright/test'] || pkg.dependencies?.['@playwright/test']) &&
  existsSync('playwright.config.js') && existsSync('tests/browser/simulator.spec.js'));
const names = { stock: 'исходная игра', menu: 'QUADRO-Menu', localized: 'QUADRO-Languages' };
console.log('Обнаружена версия «' + names[version] + '» с QUADRO-Pause.');
if (!hasQA) console.log('Полный комплект автотестов FPV не найден. Обновляется только игра.');

// Treat each patch independently so installing the tests later is supported.
// Reverse mode is a read-only check for changes that are already present.
const queue = [];
for (const name of hasQA ? [version, 'qa'] : [version]) {
  const file = 'docs/quadro-controller/' + name + '.patch';
  if (!existsSync(file)) fail('Отсутствует ' + file + '. Проверь распаковку архива.');
  const check = git('apply', '--check', file);
  if (check.status === 0) queue.push(file);
  else if (git('apply', '--reverse', '--check', file).status === 0) {
    console.log(file + ' уже применён.');
  } else {
    conflict(check.stderr);
  }
}

// Validate all pending changes together, then use a single git apply.
if (queue.length) {
  const check = git('apply', '--check', ...queue);
  if (check.status !== 0) conflict(check.stderr);
  if (!dryRun) {
    const result = git('apply', ...queue);
    if (result.status !== 0) {
      fail(result.stderr + '\nПроверь git status и выполни /quadro-controller в OpenCode.');
    }
  }
}
if (dryRun) console.log('Проверка пройдена. Файлы не изменены.');
else console.log('Настройка пульта доступна. Обнови вкладку или запусти npm run dev. ' +
  'В полёте нажми Esc и выбери «Настройка пульта».');
