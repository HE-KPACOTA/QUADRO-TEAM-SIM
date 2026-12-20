// Run from the project root. Only git apply writes to the working tree.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
const dryRun = process.argv[2] === '--check';
if (process.argv.length > 2 + Number(dryRun)) {
  fail('Использование: node docs/quadro-pause/install.mjs [--check]');
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
function git(...args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.error) fail('Не удалось запустить Git. ' + result.error.message);
  return result;
}

if (!['package.json', 'index.html', 'src/main.js', 'src/ui/Menu.js'].every(existsSync)) {
  fail('Распакуй архив в корень проекта рядом с package.json, index.html и src/.');
}
const prefix = git('rev-parse', '--show-prefix');
if (prefix.status !== 0 || prefix.stdout.trim()) {
  fail('Установщик должен лежать в docs/quadro-pause/ в корне Git-клона симулятора.');
}

let pkg;
try {
  pkg = JSON.parse(readFileSync('package.json', 'utf8'));
} catch (error) {
  fail('Не удалось прочитать package.json. ' + error.message);
}

// Use the original entry point and translation module to distinguish the three
// builds, including uncommitted copies of the previous QUADRO updates.
const version = existsSync('src/i18n/index.js') ? 'localized'
  : existsSync('src/start.js') && existsSync('src/ui/MainMenu.js') ? 'menu' : 'stock';
const hasQA = Boolean(pkg.scripts?.qa &&
  (pkg.devDependencies?.['@playwright/test'] || pkg.dependencies?.['@playwright/test']) &&
  existsSync('playwright.config.js') && existsSync('tests/browser/simulator.spec.js'));
const names = { stock: 'исходная игра', menu: 'QUADRO-Menu', localized: 'QUADRO-Languages' };
console.log('Обнаружена версия «' + names[version] + '».');
if (!hasQA) console.log('Полный комплект автотестов FPV не найден. Обновляется только игра.');

function conflict(details) {
  fail(details.trim() + '\nПроверка не пройдена. Исходники и тесты не изменены. ' +
    'Для адаптации патча к местным правкам выполни /quadro-pause в OpenCode.');
}

const queue = [];
for (const name of hasQA ? [version, 'qa-' + version] : [version]) {
  const path = 'docs/quadro-pause/' + name + '.patch';
  if (!existsSync(path)) fail('Отсутствует ' + path + '. Проверь распаковку архива.');
  const check = git('apply', '--check', path);
  if (check.status === 0) queue.push(path);
  else if (git('apply', '--reverse', '--check', path).status === 0) {
    console.log(path + ' уже применён.');
  } else {
    conflict(check.stderr);
  }
}

// Validate the full set before any write. Reverse mode is only used to check
// for a previous installation. The index and local commits are never touched.
if (queue.length) {
  const check = git('apply', '--check', ...queue);
  if (check.status !== 0) conflict(check.stderr);
  if (!dryRun) {
    const result = git('apply', ...queue);
    if (result.status !== 0) fail(result.stderr + '\nПроверь git status и выполни /quadro-pause в OpenCode.');
  }
}
if (dryRun) console.log('Проверка пройдена. Файлы не изменены.');
else console.log('Меню паузы установлено. Обнови вкладку или запусти npm run dev. В полёте нажми Esc.');
