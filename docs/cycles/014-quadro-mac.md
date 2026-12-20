# 014 · Локальный клиент QUADRO-SIM-arm64.dmg для Mac Apple Silicon

**Статус** DONE · **Дата** 2026-12-17 · **Ветка / исходный HEAD** main / `ad3dc41` (рабочее дерево — неоткоммиченные правки циклов 002–013) · **Уже имевшиеся правки** — сохранены: 15 изменённых отслеживаемых файлов, неотслеживаемые каталоги (`desktop-mac/`, `docs/`, `tests/` и др.); `git diff --cached` пуст до конца сессии.

## Plan

Исходное состояние:

- В `desktop-mac/` лежат исходники клиента (`app/*.cjs`), тесты (`tests/`), сборщик (`scripts/package-mac.sh`), `package.json` (electron 45.8.1, scripts `test`/`smoke`/`smoke:game`/`dmg`) и `package-lock.json`. Папки `release/` и `node_modules/` ещё нет — это первая сборка.
- В корне игры `package.json`, `index.html` (заголовок `QUADRO.TEAM SIM`, `id="start-overlay"` — строки 7 и 49), `src/main.js`. Vite установлен в корне (`node_modules/vite`) — его использует `smoke:game`.
- Игровой сервер игрока уже работает: два процесса Vite слушают `127.0.0.1:5173` и `[::1]:5173` (PID 5936, 68698). Их не останавливаем; отдельная проверка через `npm run smoke -- http://localhost:5173/`.
- Окружение: macOS 27.2.1, `Darwin arm64` (Apple Silicon), нативный Node v26.15.0 arm64 (≥22.12), npm 11.21.3, `lipo` из Command Line Tools — требования README выполнены.

Что требуется:

- Выполнить из `desktop-mac` (`npm prefix` → `…/desktop-mac`): `npm ci --include=dev --ignore-scripts --no-audit --no-fund` → `npm test` → `npm run smoke` → `npm run smoke:game` → `npm run dmg` → `npm run dmg -- --verify`.
- Итог: `release/QUADRO-SIM-arm64.dmg` и `release/QUADRO-SIM-arm64.dmg.sha256`, ad hoc подпись, только arm64, образ проверен смонтированным (только чтение). При успехе показать файл в Finder через `open -R`.
- Заголовок/`start-overlay` в игре соответствуют проверке `desktop-mac/app/window.cjs` (строка 122) — адаптация не нужна. Проверка чужого проекта на том же порту (сценарий `wrong`) сохраняется.

Что остаётся прежним: исходники симулятора, физика 1/240 с, карты, профили, раскладка TX16S/CH5/CH6/инверсии, сервер и конфигурация Vite, глобальные настройки Mac, `server.json` игрока. Без коммита, push и публикации. Клиент в `/Applications` не ставится; Gatekeeper и карантин не меняются.

| ID | Действие | Ожидается | Метод проверки | Факт и доказательство | Статус |
|---|---|---|---|---|---|
| A | `npm ci` в `desktop-mac` | exit 0, electron 45.8.1 по lock-файлу | команда, код выхода | «added 13 packages in 3s», exit 0; `npm prefix` → `…/desktop-mac` | PASS |
| B | `npm test` (юнит-тесты config) | Все тесты зелёные | `node --test tests/*.test.cjs` | 7/7 pass, exit 0 (повторно после правки smoke.cjs) | PASS |
| C | `npm run smoke` (тестовая страница) | Подключение, изоляция, WebGL 2, Gamepad API, клавиши, полный экран | Electron + временный профиль | «QUADRO · проверка Electron пройдена», exit 0; предупреждение `sandbox_extension_issue_file` — известное безобидное для macOS, тест не прерывает; ERR_CONNECTION_REFUSED на map-editor — ожидаемый офлайн-сценарий после закрытия тестового сервера | PASS |
| D | `npm run smoke:game` (Vite, временный порт) | Меню, свободный полёт, Control+Command+F, моторы, пауза и возврат | Vite из корня, порт 5196+ | Первый запуск упал: «Время ожидания истекло — моторы» — в цикле 008 arm-клавиша игры перенесена с F на P, а тест ждал F. Исправлен `tests/smoke.cjs:124` (`key('F')` → `key('P')`) и `README.md:25` (таблица управления). Повтор: «Главное меню и настройки игры доступны» + «Проверены свободный полёт, моторы, пауза и продолжение», exit 0 | PASS |
| E | `npm run smoke -- http://localhost:5173/` (сервер игрока) | То же, что D, на реальном порту | без остановки процессов | Все сценарии на живом Vite (PID 5936/68698 не тронуты), exit 0 | PASS |
| F | `npm run dmg` | `release/QUADRO-SIM-arm64.dmg` + `.sha256`, arm64, ad hoc, образ смонтирован и проверен | скрипт, hdiutil | «Готово — …/release/QUADRO-SIM-arm64.dmg», hdiutil «checksum … is VALID», «valid on disk» / «satisfies its Designated Requirement» на смонтированном образе, exit 0. Первый запуск: сохранение предыдущей версии не потребовалось (release/ была пуста) | PASS |
| G | `npm run dmg -- --verify` | Сумма, образ, архитектура, подпись — без изменений | `--verify` | «Контрольная сумма, образ, архитектура и подпись приложения проверены.», exit 0 | PASS |
| H | Показ в Finder | Открыта папка `release`, файл выделен | `open -R` | команда выполнена из `desktop-mac`, exit 0 | PASS |
| I | Физический Mac: картинка, звук, USB-пульт TX16S, установка в /Applications | Поведение по разделу «Проверка после установки» desktop-mac/README | ручная | — | PENDING |

## Build

Все команды выполнены из `desktop-mac` (`npm prefix` → `…/desktop-mac`). В корне игры `npm ci` не запускался; зависимости, исходники и конфигурация симулятора не менялись.

- `npm ci --include=dev --ignore-scripts --no-audit --no-fund` — exit 0, 13 пакетов (electron 45.8.1 по lock-файлу).
- Ошибка `smoke:game` на этапе «моторы»: воспроизведена (exit 1, тайм-аут ожидания смены `osd-arm`). Причина — расхождение с игрой: `src/input/keyboard.js:17` — arm на `KeyP` (цикл 008), тест `desktop-mac/tests/smoke.cjs:124` ждал `KeyF`.
- Правки (только в `desktop-mac`):
  - `tests/smoke.cjs:124` — `key('F')` → `key('P')` (тест арм-состояния в реальном сценарии).
  - `README.md:25` — строка таблицы «| F | Игровая клавиша моторов |» → «| P | …».
  - Сочетание Control+Command+F (клиентский `app/config.cjs:55`) и его тесты не тронуты — это не игровая клавиша.
- `npm run dmg` — сборка: arm64-проверка каждого бинарника (`lipo`), ad hoc `codesign` (сначала хелперы/фреймворки, затем приложение), `hdiutil create -format UDZO`, проверка смонтированного образа только для чтения, `.sha256` рядом с образом.

## Test

- `npm test` — 7/7 (после правки smoke.cjs повторно).
- `npm run smoke` — exit 0: подключение/ошибка «чужой проект на том же порту»/повтор, изоляция (`require`/`process` не видны), WebGL 2, Gamepad API, Control+Command+F (экран), пропуск клавиш в игру, Cmd+Q, офлайн-сценарий.
- `npm run smoke:game` — exit 0: Vite из корня (временный порт 5196+, временный кэш), меню и настройки, выбор дрона Sprint, свободный полёт, Control+Command+F без арм-эффекта, арм по P, пауза Esc и возврат.
- `npm run smoke -- http://localhost:5173/` — exit 0 на сервере игрока (два Vite: 127.0.0.1 и ::1); процессы не остановлены, `server.json` не изменён (проверка шла через временный профиль клиента).
- `npm run dmg` / `npm run dmg -- --verify` — exit 0, см. таблицу F/G.
- Замечания среды: предупреждение `sandbox_extension_issue_file … Operation not permitted` (Chromium-песочница macOS, тесты не прерывает); депрекационные предупреждения `hdiutil create/attach/detach` — скрипт использует штатные вызовы, на результат не влияет.

## Review

Самопроверка (агент). Итоговый diff сессии:

- `desktop-mac/tests/smoke.cjs` — 1 строка (`key('F')` → `key('P')`, только ветка реального сценария; проверка прохода обычных клавиш на строках 99–101 и клиентские сочетания не тронуты).
- `desktop-mac/README.md` — 1 строка таблицы управления.
- `docs/cycles/014-quadro-mac.md` — новая карточка.
- `git status` — список изменённых отслеживаемых файлов идентичен начальному (15 файлов циклов 002–013), индекс не тронут (`git diff --cached` пуст); commit/push не выполнялись.
- `release/`: `QUADRO-SIM-arm64.dmg` (130314809 байт, 20:12) + `QUADRO-SIM-arm64.dmg.sha256` (`d1be12d20dfc9338b6f203ab3fa84e384687c14ffd862a7ddcb76ca8df27a1a7`); временных `.pack.*` не осталось; `previous.*` нет (первый образ).
- Архитектура и подпись подтверждены скриптом на смонтированном образе: arm64 для всех бинарников, ad hoc, «valid on disk» / «satisfies its Designated Requirement».
- Риски: ad hoc подпись и отсутствие нотаризации — при первом запуске на этом Mac Gatekeeper запросит «Открыть» через правый клик (внешний дистрибутив не публиковался). Имитация Gamepad API не подтверждает конкретный пульт.

## Report

Для игрока: в `desktop-mac/release/QUADRO-SIM-arm64.dmg` — клиент **QUADRO.TEAM SIM** (arm64, Electron 45.8.1) для этого Mac. Установка: открыть образ, перетащить приложение в «Программы»; для каждой сессии запустить `npm run dev` в корне симулятора (или `npm run dev -- --host localhost --port 5173 --strictPort`) и открыть клиент. Клиент хранит профиль и `server.json` в `~/Library/Application Support/QUADRO.TEAM SIM/` — отдельно от браузера; при смене адреса/порта создаётся новый набор данных.

Подтверждено: A–H (таблица) — зависимости, юнит-тесты, smoke (тестовая страница, Vite-сценарий, живой сервер 5173), сборка, `--verify`, показ в Finder.

Осталось ручным (I): установка из «Программ» при остановленном/запущенном сервере, картинка на весь экран, громкость интро и меню, физический USB-пульт TX16S (CH5/CH6, инверсии), возврат из паузы, сохранение настройки после перезапуска, переключение окна без запуска моторов. Пункты QA §3/§4 (замеры FPS, осмотр PNG) не выполнялись — для клиента они не требуются до ручного прогона.

Одно следующее действие: ручная приёмка по разделу «Проверка после установки» `desktop-mac/README.md` на этом Mac с физическим пультом.
