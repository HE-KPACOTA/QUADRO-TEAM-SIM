// Run from the simulator project. No dependency installation, Git staging or network calls.
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
function fail(reason) {
  console.error(reason);
  process.exit(1);
}
function git(...args) {
  const cmd = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (cmd.error) fail('Не удалось запустить Git. ' + cmd.error.message);
  return cmd;
}

if (!existsSync('package.json') || !existsSync('index.html')) {
  fail('Распакуй архив в корень проекта рядом с package.json и index.html.');
}
if (!['src/ui/MainMenu.js', 'src/start.js', 'src/ui/preflight.html'].every(existsSync)) {
  fail('Нужна предыдущая версия главного меню QUADRO.TEAM SIM. См. docs/quadro-languages/README.md.');
}
const prefix = git('rev-parse', '--show-prefix');
if (prefix.status !== 0 || prefix.stdout.trim()) {
  fail('Запускай установку в корне Git-клона симулятора.');
}
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const hasQA = Boolean(pkg.scripts?.qa && existsSync('tests/browser/simulator.spec.js')
  && existsSync('tests/browser/main-menu.spec.js'));
const paths = ['game'];
if (hasQA) paths.push('qa');
const queue = [];
for (const name of paths) {
  const file = 'docs/quadro-languages/' + name + '.patch';
  if (!existsSync(file)) fail('В архиве отсутствует файл ' + file);
  const check = git('apply', '--check', file);
  if (check.status === 0) queue.push(file);
  else if (git('apply', '--reverse', '--check', file).status === 0) {
    console.log(file + ' уже применён.');
  } else {
    fail(check.stderr + '\nФайлы отличаются от исходной версии. Установщик ничего не изменил. ' +
      'Открой OpenCode в этом проекте и выполни /quadro-languages для адаптации.');
  }
}
if (!hasQA) console.log('Полный комплект тестов FPV не найден. Патч тестов пропущен.');
if (queue.length) {
  const check = git('apply', '--check', ...queue);
  if (check.status !== 0) fail(check.stderr);
  const result = git('apply', ...queue);
  if (result.status !== 0) fail(result.stderr);
}
console.log('Готово. В настройках игры и на паузе доступны Русский / Беларуская / English.');
console.log('Обнови открытую страницу Vite или запусти npm run dev.');
