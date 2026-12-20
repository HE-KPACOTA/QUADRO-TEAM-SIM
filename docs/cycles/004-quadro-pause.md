# 004 · Меню паузы QUADRO.TEAM SIM

**Статус** DONE · **Дата** 2026-12-16 · **Ветка / исходный HEAD** main / `ad3dc41` (рабочее дерево содержит неоткоммиченные правки циклов 002–003: `index.html`, `package.json`/`package-lock.json`, `src/main.js`, `src/style.css`, `src/ui/HUD.js`, `src/ui/Menu.js` + поставленные `src/i18n/`, `src/start.js`, `src/ui/MainMenu.js`, `src/ui/main-menu.css`, `src/ui/preflight.html`, `src/assets/`, `tests/`, `playwright.config.js`) · **Уже имевшиеся правки** сохранены, патч применяется поверх них через `node docs/quadro-pause/install.mjs`

## Plan

Состояние до изменения (цикл 003): пауза — прозрачный оверлей `#menu` (div) с тремя секциями (Полёт / Вход / Графика) и кнопками «Продолжить (Esc)» / «Сбросить (R)», устройство — строка `#set-device` без иконки, переключатель языка над сеткой, ползунки со step 0,05, шапка без логотипа. Требуется по `docs/quadro-pause/README.md`: диалог `<dialog id="menu">` на исходном макете 1774 × 887 (`src/assets/menu/quadro-pause.webp` как набор декоративных частей в `src/ui/pause.css`), шапка с логотипом, три колонки «Полёт» (режим + RC Rate/Super Rate/Expo step 0,01 + наклон/угол в градусах), «Вход» (иконка пульта, имя устройства, подсказка профиля, инверсии), «Графика» (качество, звук, силуэт дрона), кнопки «Продолжить Esc» и «Сбросить дрон R», автосохранение с заметкой `#pause-save`, горячие клавиши Esc/R в `src/ui/Pause.js` (capture, один R — один сброс), `menu.sync()` после чтения ввода в `src/main.js` для hot-plug во время паузы, 15 новых ключей i18n (ru/be/en), адаптивность узкого окна.

Что остаётся прежним: физика (`src/physics/`, шаг 1/240, `quad.step`), ввод (`src/input/`, раскладка AETR, CH5/CH6, инверсии, опрос Gamepad API), формат `fpvsim.settings.v1` (ключ не меняется), seed, `window.__sim`, стартовый экран и главное меню (002), языки (003), звук, WebP 002 без изменений. Файл `src/assets/menu/quadro-pause.webp` — новый ресурс, SHA-256 `8e42b9465a71bcc09bf7a97cc09247e3198dd0b2e4634e48dc43e1c13d4d6a8b`, без пересжатия.

Версия установщика: `localized` (есть `src/i18n/index.js`), комплект FPV-автотестов найден (package.json `qa`, `@playwright/test`, `playwright.config.js`, `tests/browser/simulator.spec.js`) — очередь: `localized.patch` + `qa-localized.patch`. Проверка `node docs/quadro-pause/install.mjs --check` прошла до записи, поэтому ручная адаптация не понадобилась.

| ID | Действие | Ожидается | Метод проверки | Факт и доказательство | Статус |
|---|---|---|---|---|---|
| A | Запуск, Esc в полёте | `<dialog>` виден, физика заморожена, `#pause-heading` «ПАУЗА», профиль (acro/low/tilt 31) восстановлен, Super Rate 0,72, step 0,01 | Playwright `pause.spec.js` | Диалог виден, `simTime` заморожен (равен до и после всех действий теста), «пауза», `acro`/`low`/`31`, `step=0.01`, `super=0.72`, оффлайн-подпись | PASS |
| B | Esc с фокусом на ползунке | Диалог закрывается, полёт продолжается (R/Esc не глотаются контролами) | Playwright `pause.spec.js` (Escape с фокусного слайдера) | `menu` скрыт, `simTime` продолжает расти | PASS |
| C | Сброс через R и через кнопку | Однократный сброс: `flightTime` → 0, `armed` false, меню закрыто; один нажатый R — один сброс | Playwright `pause.spec.js` (key/button) | Оба пути: меню закрыто, `flightTime` 0, `armed` false, повторного сброса нет | PASS |
| D | Изменение ползунка и автосохранение | `camera.fpvTilt` в конфиге и в `fpvsim.settings.v1` обновлён, подпись с «°», заметка `#pause-save` | Playwright `pause.spec.js` + `simulator.spec.js` | `config.camera.fpvTilt` и `localStorage` оба `32`, подпись `32°`; `#pause-save` «Налады захаваны» / «settings saved» (simulator) | PASS |
| E | Hot-plug пульта во время паузы | Имя/индикатор `#set-device` меняется без повторного открытия меню, инверсии из активного профиля, отключение возвращает оффлайн-подсказку; `quad.time` заморожен | Playwright `pause.spec.js` (имитация Gamepad API) | `TX16S` появляется и исчезает в открытом диалоге, оффлайн-текст возвращается, время не движется | PASS |
| F | Узкое окно 390×844 | Без горизонтального скролла у `#menu`, `.pause-board`, `.panel`; действия внизу доступны | Playwright `pause.spec.js` (scrollWidth ≤ clientWidth+1) | Три элемента без переполнения, кнопки в вьюпорте | PASS |
| G | Регрессии 002/003: главное меню, языки, HUD, сброс из `simulator.spec.js` | Прежние сценарии проходят с новыми подписями («Працягнуць Esc», «Геймпад не обнаружен») | `npm run qa` (весь набор) | 11/11 браузерных тестов, включая эталон меню 1672×941 до пикселя и смену языков | PASS |
| H | Физический TX16S на Mac: подключение/отключение в паузе, инверсии, полёт после продолжения | Имя, значок и профиль инверсий корректны; управление после Resume | Ручная проверка, `docs/QA.md` раздел 3 | Имитация Gamepad API не закрывает пункт; доступа к физическому пульту нет | PENDING |

## Build

- Исходное поведение зафиксировано в карточке 003 (`npm run qa` 10/10, артефакты `qa-artifacts/run-2026-12-16T15-13-54.956Z`); `npm test` перед установкой — 10/10.
- `git diff --check` и `git diff --cached` до изменения — чистые; рабочие правки 002–003 (неоткоммиченные) сохранены и являются базой патча.
- Версия `localized`, QA-комплект найден; `node docs/quadro-pause/install.mjs --check` прошёл, затем `node docs/quadro-pause/install.mjs` — оба патча (`localized.patch`, `qa-localized.patch`) применены `git apply` без ручных правок, без принудительного применения, без commit/стэйджинга/сети, без изменения OpenCode.
- Изменено/добавлено патчем игры:
  - `src/assets/menu/quadro-pause.webp` — новый: 103 741 байт (103.74 kB в `dist`), SHA-256 `8e42b9465a71bcc09bf7a97cc09247e3198dd0b2e4634e48dc43e1c13d4d6a8b` — совпадает с README, без пересжатия.
  - `src/ui/Pause.js` — новый (41 стр.): `paintRange` (заполнение дорожки `--fill`, подпись в градусах или `decimal(x, 2)`, `aria-valuetext`), `bindPauseKeys` (клик «Продолжить»/«Сбросить дрон», capture-хендлер Esc/R на window: игнор модификаторов и IME, пропуск пока виден стартовый оверлей, `event.repeat` → одно нажатие R — один сброс, `preventDefault`/`stopPropagation`; у диалога `stopPropagation` keydown — полётные клавиши не уходят в игру, нативная навигация range/select/radio сохранена; `cancel` диалога → `hide()`).
  - `src/ui/pause.css` — новый (289 стр.): WebP как sprite-лист (`--art`), контейнер `cqw` на `.pause-board`, `#menu::backdrop`, `:focus-visible`, адаптивная сетка колонок.
  - `index.html` — `<div id="menu">` заменён на `<dialog id="menu">`: `pause-header` (логотип + `#pause-heading`), колонки `pause-flight` (режим Acro/Angle/Hover; RC Rate, Super Rate, Expo — `step=0.01`; наклон и FOV — в градусах), `pause-controls` (SVG-иконка `pause-pad` с перечёркиванием оффлайна, `#pause-device-name` + `#pause-device-hint`, инверсии), `pause-graphics` (качество, звук, `pause-drone`), кнопки `btn-resume` (`<kbd>Esc</kbd>`) и `btn-reset` (`<kbd>R</kbd>`), `#pause-save` в футере.
  - `src/ui/Menu.js` — импорт `bindPauseKeys`/`paintRange`; удалены собственный `toggle` по Esc и keydown-фильтр (заменены логикой диалога); `_syncDevice` → `sync(force)` (имя устройства, подсказка профиля RC/геймпад, класс `online`, инверсии активного пресета, синхронизация `#set-mode` с `quad.mode`, ранний выход без изменений); `show()` → `sync(true)` + `showModal()`, `hide()` → `close()` + фокус на `#view`; `quadro:language` → `sync(true)`.
  - `src/main.js` — одна строка: `if (menu.open) menu.sync();` сразу после `input.update(dt)` в `frame()` — hot-plug читает тот же сэмпл, что и симулятор.
  - `src/style.css` — удалено старое оформление оверлея `#menu`/`.menu-grid`/`.menu-buttons`; `src/ui/main-menu.css` — удалены оверрайды `#menu .language-*`.
  - `src/i18n/ru.js`, `be.js`, `en.js` — по 15 новых ключей `pause*` (состав словарей ровный, проверено unit-тестом).
- Изменено патчем тестов: `tests/browser/pause.spec.js` (новый, 97 стр., 1 сценарий), `tests/browser/simulator.spec.js` — подписи «Працягнуць Esc» и «Геймпад не обнаружен».
- Не затронуто: `src/physics/`, `src/input/`, `src/world/`, `src/drone/`, `src/cameras/`, `src/render/`, `src/audio/`, `src/config.js`, `src/start.js`, `src/ui/MainMenu.js`, `src/ui/preflight.html`, `src/i18n/index.js`, `src/ui/HUD.js` (только правки 003), `src/assets/menu/quadro-team.webp`, seed, `window.__sim`, формат `fpvsim.settings.v1`, раскладка AETR/CH5/CH6/инверсии, профиль OpenCode, сеть.

## Test

Условия: headless Chromium (Playwright 1.62.1, `chromium_headless_shell-1234`), чистый профиль, DPR 1, качество Low и звук выключены инициализацией тестов, сервер `vite preview` на `127.0.0.1:4173`.

- `npm test` — 10/10 (ввод 5, физика 3, i18n 2; состав трёх словарей после добавления ключей сохранился).
- `npm run build` — OK, 51 модуль (было 49 в 003: добавлены `Pause.js`/`pause.css`); `quadro-pause-BDZo_haU.webp` 103.74 kB в `dist`. Предупреждение о чанке >500 kB — прежнее, не новая регрессия.
- `npm run qa` — 11/11 браузерных тестов (3 languages + 5 main-menu + 1 pause + 2 simulator), ~1.5 мин, без ошибок страниц (`errors` в pause-тесте пусто).
- Повторный запуск `node docs/quadro-pause/install.mjs --check` — «localized.patch уже применён», «qa-localized.patch уже применён», дублей нет.
- Артефакты: `qa-artifacts/run-2026-12-16T15-49-17.565Z/` (`results.json`, `cases/`), снимки:
  - `cases/pause-Пауза-QUADRO-TEAM-SI-92629-…/pause-desktop.png` — пауза на 1440×720, профиль acro/low, оффлайн-подпись;
  - `cases/pause-…/pause-narrow-rc.png` — узкое окно 390×844 с имитацией TX16S;
  - `cases/simulator-…/03-menu.png`, `03-pause-be.png` — обновлённая пауза в сценариях 003;
  - `cases/main-menu-Эталон-1672×941-…/quadro-home.png` — эталон главного меню без изменений (до пикселя).
- Ограничения: модель текущего сеанса не принимает изображения — содержимое PNG не осматривалось (попытка чтения `pause-desktop.png` — «this model does not support image input»); программные проверки (DOM, геометрия, состояния, хранилище) выполнены и прошли. Имитация Gamepad API не подтверждает физический TX16S. FPS не измерялось.

## Review

Самопроверка (агент): `git diff --check` — чисто; `git diff --cached` — пуст. `git apply -R --check` обоих установленных патчей проходит — в дереве ровно изменения патчей без дублей; отмена возможна тем же обратным применением. `git status --short` — изменены только `index.html`, `src/main.js`, `src/style.css`, `src/ui/Menu.js` (+ правки 002/003: `package.json`, `package-lock.json`, `src/ui/HUD.js` сохранены); новые файлы — `src/ui/Pause.js`, `src/ui/pause.css`, `src/assets/menu/quadro-pause.webp`, `tests/browser/pause.spec.js` и карточка. Логика: `menu.sync()` вызывается каждый кадр только при открытом диалоге и выходит рано при неизменённых `name`/`preset` — нет лишних перерисовок; R в capture-фазе с `stopPropagation` до `KeyboardInput`, `event.repeat` исключает повторные сбросы; фокус после `hide()` возвращается на `#view`; `cancel` диалога (Esc у фокусного контрола) закрывает меню штатно. Ключи `profileRC`/`profilePad` для подсказок уже есть в трёх словарях (003), формат `fpvsim.settings.v1` не менялся — старые профили читаются без потери `extra`/`custom`-ключей (тест 4 main-menu). Ослаблений критериев нет: тесты тронуты только патчем (два обновлённых ожидания — новые подписи), эталонный тест WebP 002 сохранён и прошёл.

## Report

Для игрока: пауза (Esc) теперь в оформлении QUADRO.TEAM SIM — макет 1774 × 887, логотип, три колонки «Полёт / Вход / Графика», иконка пульта со статусом подключения, RC Rate/Super Rate/Expo с шагом 0,01 (Super Rate 0,72 без округления), углы в градусах, кнопки «Продолжить Esc» и «Сбросить дрон R», переключатель языка в шапке настроек; узкое окно — без горизонтального скролла. Во время паузы физика заморожена, подключение/отключение пульта отражается в открытом меню без перезапуска, настройки автосохраняются с заметкой.

Подтверждено автоматически: A–G (таблица выше), `npm test` 10/10, `npm run qa` 11/11, сборка OK, идемпотентность установщика, SHA-256 WebP совпадает с README, HEAD `ad3dc41`, дата 2026-12-16.

Риски / PENDING:
- H — физический TX16S на MacBook: не проверено, имитация не закрывает. Шаги — `docs/QA.md` раздел 3, пункт 3 README (имя и значок, инверсии профиля RC, отключение в паузе, управление после Resume).
- Визуальный осмотр PNG человеком (макет паузы, обрезки спрайтов, шрифты macOS vs Chromium) — не проводился (модель не видит изображения). Посмотреть: `npm run qa:report` либо `qa-artifacts/run-2026-12-16T15-49-17.565Z/cases/pause-…/`.
- FPS на целевом Mac — не измерялось: в загрузку добавлен WebP 103.74 kB (кэшируется), отрисовка паузы — CSS без canvas-эффектов. Померить вручную: `npm run dev`, Esc, замер во время паузы и в полёте.

Итог: DONE по автопроверкам; одно следующее действие — ручной осмотр кадров и TX16S (H). Коммит/push не выполнялись, пользовательские данные не тронуты.
