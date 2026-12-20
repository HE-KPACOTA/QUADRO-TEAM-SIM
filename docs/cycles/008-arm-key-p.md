# 008 · Arm-дисарм на клавиатуре перенесён с F на P

**Статус** DONE · **Дата** 2026-12-17 · **Ветка / исходный HEAD** main / `ad3dc41` (рабочее дерево — неоткоммиченные правки циклов 001–007) · **Уже имевшиеся правки** сохранены: до изменения `git diff --cached` пуст, изменённые отслеживаемые файлы — 13 из циклов 001–006; в этом сеансе изменён один отслеживаемый файл (`src/input/keyboard.js`) и файлы в неотслеживаемых каталогах `src/i18n/`, `tests/`, `map-editor/`.

## Plan

Сейчас: arm/disarm на клавиатуре — `KeyF` (`src/input/keyboard.js:17`), подсказка `keyActions` в трёх языках (`src/i18n/ru|be|en.js:32`, показывается в `preflight.html`), аналогичная раскладка в полёте редактора карт: `map-editor/src/native.js` (`actions = { KeyF: 'arm', ... }`, `hint`, статус «F старт», словарь `map-editor/src/i18n.js:225,231`). Пользователь уточнил: заменить F на P, не оставлять F.

Что остаётся прежним: стики W/S/A/D/стрелки, RC-тумблер CH5 (armAxis) и CH6, стандартный геймпад (кнопка A), инверсии, формат `fpvsim.settings.v1`, физика (`src/physics/Quad.js`, `src/config.js` не тронуты), таймеры, seed, `window.__sim`. Инструмент редактора карт `F = focus()` (`map-editor/src/editor.js:517`) — не арм дрона, при полёте не активен (editor.js:491) — не меняется.

| ID | Действие | Ожидается | Метод проверки | Факт и доказательство | Статус |
|---|---|---|---|---|---|
| A1 | Arm по P в игре | P включает/выключает моторы, F не действует | `tests/browser/simulator.spec.js` (press KeyP → ARMED), осд-тест (`quad.armed`) | 26/26 Playwright, в т.ч. simulator и osd | PASS |
| A2 | Подсказка в подготовке | «P — запуск и остановка» (ru/be/en) | строки `src/i18n/*.js:32`, данные в `preflight.html` | сверено grep-ом, строки обновлены | PASS |
| A3 | Полёт редактора карт по P | Статус «P старт», арм по P, гонка | `node map-editor/tests/accept.mjs`, `race-accept.mjs` против dev-сервера 5173 | «Исходное состояние ANGLE · P старт» → «После P ANGLE · 0%» → PASS; «Native flight through 3 Launch gates · 00:02.627» → PASS | PASS |
| A4 | Регрессия | Весь набор без сбоев | `npm test`, `node --test map-editor/tests/*.test.js`, `npm run build`, `npx --no-install playwright test` | 33/33, 41/41, OK, 26/26 (3.1 мин) | PASS |
| A5 | Ввод RC не затронут | CH5/CH6, AETR, инверсии | `controller.spec.js`, `wizard.spec.js`, `pause.spec.js`, unit input | 26/26 и 33/33, в `src/config.js`/`gamepad.js`/`InputManager.js` сессии изменений нет | PASS |

## Build

- `src/input/keyboard.js` — `case 'KeyF'` → `case 'KeyP'` (1 строка; единственный отслеживаемый файл сессии).
- `src/i18n/ru.js`, `be.js`, `en.js` — `keyActions`: F → P.
- `map-editor/src/native.js` — `KeyP: 'arm'` в session-карте клавиш, `hint` «P моторы · …», статус «… · P старт».
- `map-editor/src/i18n.js` — сегменты словаря «P моторы…|P рухавікі…|P motors…» и «P старт|P старт|P start» (ru/be/en).
- Тесты: `tests/browser/simulator.spec.js`, `osd.spec.js`, `pause.spec.js` (KeyF → KeyP), `flight-race.spec.js` (2× 'f' → 'p'), `main-menu.spec.js` (KeyF → KeyP в наборе игровых клавиш, которые меню должно игнорировать); `map-editor/tests/accept.mjs` (press + лог «После P»), `race-accept.mjs` (2× press).
- `F = focus()` в редакторе карт (`editor.js:517`) сохранён — это инструмент, а не арм; во время полёта обработчик редактора не получает клавиши (editor.js:491).

## Test

Условия: Vite 6.x, headless Chromium (Playwright 1.62.1), 127.0.0.1. `playwright test` поднял собственный preview на 4173 (остановлен штатно). Сценарии редактора (`accept.mjs`, `race-accept.mjs`) прогнаны против уже работающего dev-сервера пользователя на 5173 (HMR применил изменения); чужие процессы не тронуты.

- `npm test` — 33/33. `node --test map-editor/tests/*.test.js` — 41/41. `npm run build` — OK. `npx --no-install playwright test` — 26/26.
- Сценарий редактора: тестовый полёт и гонка на карте — арм по P, подсказка «P старт», «Native flight through 3 Launch gates · 00:02.627».
- Эмуляция пульта не применялась в этом цикле; RC-поведение подтверждено прежними спеками (`controller`, `wizard`, `pause`, RC-имитация в `simulator`) без изменений.
- Ограничения: PNG не осматривались моделью; физический пульт и FPS не проверялись (не затронуты). Пропусков нет.

## Review

Самопроверка (агент): `git diff --check` — чисто; `git diff --cached` — пуст (Git-индекс не тронут); reset/clean/restore/add/commit/push не выполнялись. Отслеживаемый diff сессии — 1 строка в `src/input/keyboard.js`; остальные правки в неотслеживаемых каталогах (`src/i18n/`, `tests/browser/`, `map-editor/`) — сверены grep-ом (KeyP/P-строки на месте, `KeyF` остался только в `editor.js:517` как focus-инструмент). Физика, конфиг, геймпад, карты, таймеры и `fpvsim.settings.v1` не изменены. Замечаний нет.

## Report

Для игрока: включение/выключение моторов на клавиатуре — клавиша **P** (power). F больше не армирует. Подсказка в «Подготовке к полёту» и в полёте редактора карт — «P …» (ru/be/en). Управление пулом TX16S (тумблер CH5) и стандартным геймпадом (кнопка A) без изменений; инструмент редактора F (фокус на объекте) работает как раньше.

Подтверждено: A1–A5 (таблица), 33/33 unit, 41/41 редактор, 26/26 Playwright, оба сценария приёмки редактора против dev-сервера.

Риски: нет. Откат — вернуть `KeyF` в `src/input/keyboard.js` и `map-editor/src/native.js` и строки подсказок (F-варианты сохранены в этой карточке); коммиты/push не выполнялись.

Одно следующее действие: ничего — цикл завершён.
