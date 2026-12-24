# QUADRO.TEAM SIM 1.4.0 · Drive Lab v4

В **Ангаре PRO → Drive Lab** у каждого регулятора появились собственные настройки. Выберите VOID, измените стартовую мощность M2, прогоните четыре канала и сравните разгон в CSV. Кнопка «Оба SITL + OFS» показывает, как на изменение реагирует Betaflight.

![Замкнутый прогон в ангаре](https://raw.githubusercontent.com/HE-KPACOTA/QUADRO-TEAM-SIM/desktop-v1.4.0/docs/desktop/drive/coupled.jpg)

- Стенд использует четыре отдельных процесса AM32 v2.22, модель бесколлекторного двигателя, таблицы CCBlade и физику OFS. Совместное испытание со штатным Betaflight доступно на TYPE‑R и VOID.
- В разделе «Регуляторы» можно изменить опережение, PWM, мощность запуска и торможение. Профиль хранится на этом устройстве. Есть возврат к предыдущей записи.
- Сравнение винтов с 2, 3 и 4 лопастями, измерения UIUC, осевой поток и оценка дисбаланса доступны и на [сайте](https://sim.quadro.team/).
- Для полёта на совместимой пятидюймовой сборке можно включить усреднённую модель привода. Такие полёты тренировочные. Исходная физика по умолчанию сохранена.

![Параметры M2](https://raw.githubusercontent.com/HE-KPACOTA/QUADRO-TEAM-SIM/desktop-v1.4.0/docs/desktop/drive/settings.jpg)

## Как обновиться

Установите **полный клиент 1.4.0** для macOS Apple Silicon (`QUADRO-SIM-arm64.dmg`) или Windows x64 (`QUADRO-SIM-Setup-x64.exe`). В нём обновлён локальный мост. Встроенный редактор работает без внешних программ. Для подключения [AM32 Offline Configurator 2.00](https://github.com/am32-firmware/Offline-Configurator/releases/tag/v2.00) на Apple Silicon нужна Rosetta, на Windows потребуется настроенная виртуальная пара com0com. Сам конфигуратор и драйвер в комплект не входят. Полный расчёт прошивки выполняется по запросу и может идти медленнее полёта.

Сверьте `SHA256SUMS`. Стандартная тестовая сборка macOS имеет локальную подпись без нотарификации Apple. Windows-сборка по умолчанию без подписи издателя. Соблюдайте ограничения ОС.

[Инструкция по Drive Lab](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/blob/desktop-v1.4.0/docs/desktop/DRIVE.md) · [Настройка Betaflight](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/blob/desktop-v1.4.0/docs/desktop/BENCH.md)
