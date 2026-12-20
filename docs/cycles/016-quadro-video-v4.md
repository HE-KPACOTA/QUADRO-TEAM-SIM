# 016 · Установка QUADRO.TEAM SIM VideoLink v4 (патч)

**Статус** DONE · **Дата** 19.12.2026 · **Ветка / исходный HEAD** ad3dc41 · **Уже имевшиеся правки** — локальная MSP-диагностика в bridge/engine (QUADRO_BF_DEBUG), часть payload v4 уже была на месте (osd.js, videoProfile.js, Renderer.js, hd-profile.mjs)

## Plan

- Патч v4 не наложился автоматом: `tools/betaflight/bridge.mjs` и `engine.mjs` отличались от эталона (локальная диагностика, только добавления).
- Требовалось: трёхстороннее слияние с сохранением локальных правок, точные копии затронутых файлов и список новых — отдельно от проекта, сверка с video-v4.patch.
- Ожидание: mост объявляет `quadro-workshop/2`, сохранённый VADER летит через SITL с PAL 30×16 50 Гц, заводской — HDZero 53×20, HDZero-эффект один drawDigital на кадр, OSD поверх видео.

| ID | Действие | Ожидается | Метод проверки | Факт и доказательство | Статус |
|---|---|---|---|---|---|
| A | Слияние bridge.mjs / engine.mjs | Патч + локальная диагностика, без конфликтов | git merge-file, diff с обеих сторон, node --check | 1 конфликт в bridge (ready-блок) разрешён вручную: сохранены dbg-строки и `send('ready', ..., workshopProtocol)`; engine чисто | DONE |
| B | Остальные 9 файлов + 4 новых | Байты payload, LF, 0644 | sha256 против manifest after | 15/17 файлов == after; 2 слиянных намер != after | DONE |
| C | ВADER через SITL | PAL 30×16, 893,4 г, ARM/DISARM | tests/video-link/workshop-v4.mjs | 3 цикла ARM/DISARM, 893,4 г PAL и 900 г HDZero | DONE |
| D | Полный QA | Все сценарии | npm run qa | 73/74, один флэки luzhniki, повтор — OK (см. Test) | DONE |

## Build

До изменения: хэш-аудит всех 17 файлов манифеста (11 — база, 4 — уже after, 2 — локальные правки, 4 — отсутствуют). Точная копия 11 файлов и список 4 новых — в резервной копии вне проекта. Изменены: src/betaflight/{choice,digitalSnow,flight,workshopProfile}.js, src/flight/picker.js, tests/browser/{hd-snow.spec.js,vader-analog.spec.js}, tests/unit/{bf-video.test.js,workshop-sitl.test.js}, tests/video-link/{status-v4.mjs,workshop-v4.mjs}, tools/betaflight/{bridge.mjs,engine.mjs,profiles.mjs,workshop-load.mjs}. Контрольные суммы установщика и комплект не тронуты.

## Test

- npm test: 175/175. npm run build: OK.
- workshop-v4.mjs / verify.mjs / range.mjs: OK (реальный SITL 2026.6.2).
- 6 профильных браузерных сценариев: 9/9 (vader-analog — реальные моторные выходы, глифы, PAL).
- npm run qa (полный, 17,4 мин, run-2026-12-19T19-38-01.975Z): 73/74. Провал luzhniki.spec.js (ARM не подтвердился за 20 с при P) — флэки: прошёл в полном прогоне до установки (run-17-57-13.085Z, 0 фейлов), прошёл повтором после (42,7 с), factory-путь моста не изменён (`engine.load(id, world, true)`). Тест не ослаблялся.
- Снимки vader-analog-bridge.png / vader-analog-airborne.png сохранены в run-19-38-01.975Z; качество картинки не оценивалось (модель не отображает изображения).

## Review

Самопроверка агентом: diff слияния сверен с video-v4.patch по каждому hunk (bridge — 4, engine — 2), обратные diff (project→merged, payload→merged) подтверждают, что добавлено только патч-изменения и только локальная диагностика.

## Report

Для игрока: сохранённая сборка (включая VAIDER) летит с согласованной видео-парой через SITL; устаревший мост блокирует сборку до перезапуска сервера с предложением обновиться; HDZero — новый эффект, OSD поверх видео. Риски: на http://localhost:5173/ до перезапуска отвечает старый сервер с мостом без workshopProtocol — клиент корректно откажет в запуске. Следующее действие: пользователь останавливает старые процессы Vite (PID 5936, 68698, запущены 16.12 из прошлого сеанса OpenCode) и запускает `npm run dev -- --host localhost --port 5173 --strictPort`.
