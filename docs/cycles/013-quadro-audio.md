# 013 · Обновление звука QUADRO.TEAM SIM: интро и звуки меню

**Статус** PENDING · **Дата** 2026-12-17 · **Ветка / исходный HEAD** main / `ad3dc41` (рабочее дерево — неоткоммиченные правки циклов 002–012) · **Уже имевшиеся правки** — сохранены: 15 изменённых отслеживаемых файлов и неотслеживаемые каталоги (`src/music/` со Slipstream, `src/flight/`, `tests/`, `docs/`); `git diff --cached` пуст до конца сессии.

## Plan

Исходное поведение:

- Музыка меню — один петляющий `<audio>` с `src/music/Slipstream.wav` (`src/music/music.js`, ключ `quadro.menu.music.v1`, 18 % по умолчанию), один проигрыватель `#qm-music-track`, регуляторы `#qm-music-*` в настройках меню и `#pause-music-*` на паузе.
- `src/start.js:2` — `import { installMusic } from './music/music.js';`, строка 34 — `installMusic();` единственный вызов.
- В `index.html` нет `<video>`, отдельного саундтрека полёта (`src/soundtrack/score.js`) нет — на паузе должна возвращаться музыка меню, а не приглушённый трек полёта.
- Интро при запуске отсутствует: главное меню `#start-overlay` видно сразу.

Что требуется:

- Установить комплект `docs/quadro-audio/` штатным установщиком: `node docs/quadro-audio/install.mjs --check` → `install.mjs` → повтор `--check`.
- Итог: папка `src/quadroAudio/` (интро MP4 30 с, три MP3-трека, 12 WAV-эффектов UI, модули), ровно один вызов `installMusic()` из `./quadroAudio/index.js` в `src/start.js`, скрытие меню до запуска интро через `qa-boot` в `index.html`, профиль Playwright без интро (`quadro.intro.enabled.v1=0`) и обновлённые браузерные тесты (включая `tests/browser/quadro-audio.spec.js`, `quadro-audio-ui.spec.js`).
- `src/music/` (Slipstream) остаётся для отката и как четвёртый трек через мост `src/quadroAudio/legacy.js`.
- Без коммита, push и публикации. Физика, карты, пульта, настройки дронов, OSD, графика не меняются.

Точки интеграции (из `install.mjs`, функция `edits`):

- `src/start.js` — замена строки импорта `installMusic` на `./quadroAudio/index.js`; вызов `installMusic();` остаётся один.
- `index.html` — `<style id="qa-boot">` до `</head>`, `#start-overlay{visibility:hidden!important}` до запуска интро.
- `playwright.config.js` — `storageState` с `quadro.intro.enabled.v1=0` в блоке `use`.
- `tests/browser/flight-choice.spec.js` — ожидание `Contour-Lines.*\.mp3` и отдельный выбор `slipstream`.

Что остаётся прежним: физика 1/240 с и Quad, раскладка клавиатуры, P-старт, RC AETR/CH5/CH6/инверсии TX16S, стандартный геймпад, камеры C, PID/рейты, карты (Промзона/Спринт/Савок 3.0), seed, `localStorage` (профили, настройки `fpvsim.settings.v1`), `window.__sim`.

| ID | Действие | Ожидается | Метод проверки | Факт и доказательство | Статус |
|---|---|---|---|---|---|
| A | Установка штатным установщиком | `--check` проходит до и после; `installed.json` для отката | `node docs/quadro-audio/install.mjs --check` / `install.mjs` / повтор | `--check`: «Проверка пройдена. Изменений нет. Файлов в плане — 27.» → `install.mjs`: «Интро, музыка и звуки интерфейса установлены.» → повтор `--check`: «Обновление уже установлено и проверено.» Конфликтов нет, ручная адаптация не потребовалась; `installed.json` (version 1, 4 edits + dirs) записан установщиком сам | PASS |
| B | Итоговый diff | `src/quadroAudio/`, один вызов `installMusic()`, `qa-boot`, профиль теста без интро, тесты | `git status --short`, `git diff`, grep вызова | `src/quadroAudio/` (5 модулей + 3 MP3 + intro.mp4 + 12 WAV + legacy.js), `src/start.js:2` импорт из `./quadroAudio/index.js`, строка 34 — единственный `installMusic();`; `index.html` — `<style id="qa-boot">`; `playwright.config.js` — `storageState` с `quadro.intro.enabled.v1=0`; `flight-choice.spec.js` — `Contour-Lines.*\.mp3` + выбор `slipstream`; новые `quadro-audio.spec.js`, `quadro-audio-ui.spec.js`. `src/music/` (Slipstream) нетронут; `hasFlightScore=false` — отдельного саундтрека полёта нет | PASS |
| C | Полный QA | `npm test`, сборка, Playwright на 127.0.0.1:4173 | `npm run qa` | `npm test` 55/55; `vite build` — сборка успешна; Playwright — 52/52 (в т.ч. `quadro-audio.spec.js` 7 сценариев: Space/Esc с удержанием без нажатий в меню, исходное видео 1920×1080 30 с, смена в конце песни, «По очереди», повтор интро, сохранение, запрет автозапуска, полный запрет плеера, недоступный MP4; `quadro-audio-ui.spec.js` 3 сценария: 12 эффектов, взлёт/пауза/возврат без повторного интро, языки и узкое окно). `flight-choice.spec.js` (4 трек + громкость после перезагрузки) и все прежние сценарии — зелёные | PASS |
| D | `node --test map-editor/tests/*.test.js` | Все тесты редактора карт | команда | 41/41 | PASS |
| E | Интро: конец ролика, Space/Esc по отдельности, кнопка «Пропустить», повтор, отключение, удержание не активирует меню | Поведение по README | браузер (Playwright/dev) | — | PENDING |
| F | Музыка: все 4 трека, «По очереди», повтор, громкость после перезагрузки, тихая вкладка, запрет автозапуска | Звук по нажатию, пропуск всегда доступен | браузер | — | PENDING |
| G | Кадры RU/BE/EN; без музыки меню в интро и полёте; пауза без отдельного саундтрека | Никакого наложения | осмотр кадров | — | PENDING |
| H | Откат `--undo --check` | Валиден; установка остаётся | команда | — | PENDING |

## Build

## Test

## Review

## Report
