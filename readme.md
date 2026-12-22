# QUADRO.TEAM SIM

**FPV-симулятор с настоящим Betaflight SITL.** Соберите дрон, настройте пульт и пройдите трассу на время в «Лужниках» или во дворах «Савка».

[Открыть в браузере](https://sim.quadro.team/) · [Скачать клиент](#download) · [Все функции](docs/desktop/OPTIONS.md) · [Разработчикам](#dev) · [Сообщить об ошибке](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/issues)

![Главное меню QUADRO.TEAM SIM](docs/desktop/gallery/home.jpg)

<a id="download"></a>

## Скачать игру

| Платформа | Установщик из последнего выпуска | Как запустить |
|---|---|---|
| macOS · Apple Silicon | [Скачать DMG · arm64](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/releases/latest/download/QUADRO-SIM-arm64.dmg) | Откройте образ, перенесите игру в Applications и запустите из папки программ. |
| Windows 11 · x64 | [Скачать Setup · x64](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/releases/latest/download/QUADRO-SIM-Setup-x64.exe) | Установите для текущего пользователя. Откройте QUADRO.TEAM SIM в меню «Пуск». |

**Статус бета-версии.** Ссылки заработают после первой успешной публикации обоих клиентов в [Releases](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/releases). Пока выпуск собирается, используйте [сайт](https://sim.quadro.team/). В стандартной тестовой сборке Mac применяется локальная подпись без нотарификации Apple, в Windows нет подписи издателя. Система может заблокировать запуск. Проверяйте [SHA256SUMS](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/releases/latest/download/SHA256SUMS) и сведения конкретного выпуска. Не отключайте защиту ОС.

**В приложении** полётный контроллер и физика работают на компьютере пилота. Для гостевого полёта Интернет не нужен. Когда сеть доступна, вход в «Профиль пилота» подключает общие сервисы [sim.quadro.team](https://sim.quadro.team/). Серверный слот полёта при штатном локальном запуске остаётся свободным. При смене устройства локальные проекты и настройки автоматически не переносятся.

**На сайте** полёт требует подтверждённого профиля. У текущего сервера один одновременный сеанс SITL. Соревнования и таблицы результатов поддерживают заезды в разное время. Совместного полёта нескольких игроков в одной сцене пока нет.

## Первый круг

1. Подключите пульт в режиме USB Joystick. В настройках пульта откалибруйте оси и проверьте газ. Можно начать с клавиатуры.
2. Выберите **Полёт → Лужники → Точка гонки «Тройной каскад», 200 мм**. В ангаре выберите TYPE-R или VOID.
3. Дождитесь готовности Betaflight. На нулевом газе включите моторы клавишей `P` или назначенным каналом пульта. Подлетите к старту и нажмите пробел, когда появится приглашение.
4. Пройдите ворота в указанном порядке. Сравните время и отсечки. Для паузы нажмите `Esc`.

| Действие | Mac | Windows |
|---|---|---|
| Найти функцию | ⌘ K | Ctrl K |
| Полный экран | ⌃ ⌘ F | F11 |
| Показать server.json | ⌘ , | Ctrl , |
| Выйти с подтверждением | ⌘ Q | Alt F4 |

## Что можно делать

| Раздел | Возможности |
|---|---|
| [Полёты и гонки](docs/desktop/OPTIONS.md#races) | Свободный полёт, стартовые позиции, 24 трассы на двух картах, классы 75, 130, 200 и 330 мм, отсечки и рекорды. |
| [Ангар](docs/desktop/OPTIONS.md#fleet) | MOTH26, PYRO, VOID, TYPE-R, VADER и учебный «Соловей». Сравнивайте массу, запас энергии и допуск к гонкам. |
| [Мастерская](docs/desktop/OPTIONS.md#lab) | Комплектующие, собственные детали, версии сборки, разводка проводов, пайка, проверка совместимости и экспорт списков CSV. |
| [Ангар PRO](docs/desktop/OPTIONS.md#hangar) | Детали карбоновой рамы, стойки, 3D-печать STL, примерка обвеса, крепления камеры, антенн и LED, диагностика и обслуживание. |
| [FPV и связь](docs/desktop/OPTIONS.md#lens) | Оптика TrueLens, угол камеры, аналоговый PAL и HDZero, OSD, параметры видеолинии и радиоканала. |
| [Управление](docs/desktop/OPTIONS.md#input) | Каналы и калибровка пульта, клавиатура, локальный Betaflight Configurator, PID, Rates, OSD, пауза. |
| [Редакторы](docs/desktop/OPTIONS.md#maps) | Карты, объекты, ворота и контрольные точки, проверка маршрута, импорт и экспорт проекта. |
| [Профиль пилота](docs/desktop/OPTIONS.md#pilot) | Вход по почте, пилоты, сообщения, команды и форма, соревнования, журнал полётов, статистика и рейтинги. |
| [Настройки](docs/desktop/OPTIONS.md#settings) | Язык интерфейса, звук, заставка, изображение, управление и поиск по меню. |

[Справочник пилота](docs/desktop/OPTIONS.md) содержит все 113 записей игрового поиска, список трасс и отдельные главы о производстве деталей, авариях, соревнованиях и командах.

## Как выглядит игра

| Подготовка к полёту | Стартовые точки и гонки |
|---|---|
| [![Выбор карты](docs/desktop/gallery/map.jpg)](docs/desktop/gallery/map.jpg) | [![Гонки по классам](docs/desktop/gallery/trials.jpg)](docs/desktop/gallery/trials.jpg) |
| **Дроны пилота** | **Ангар PRO** |
| [![Каталог](docs/desktop/gallery/hangar.jpg)](docs/desktop/gallery/hangar.jpg) | [![Ангар PRO](docs/desktop/gallery/pro.jpg)](docs/desktop/gallery/pro.jpg) |
| **Мастерская и пайка** | **Редактор карт** |
| [![Мастерская](docs/desktop/gallery/lab.jpg)](docs/desktop/gallery/lab.jpg) | [![Редактор](docs/desktop/gallery/editor.jpg)](docs/desktop/gallery/editor.jpg) |

<details>
<summary>Ещё семь экранов · подключение, Windows, Савок, пульт, настройки, поиск и профиль</summary>

| Подключение на Mac | Меню с клавишами Windows |
|---|---|
| ![Подключение](docs/desktop/gallery/connecting.jpg) | ![Интерфейс Windows](docs/desktop/gallery/win.jpg) |
| **Савок · Башиловская, 7** | **Настройка пульта** |
| ![Савок](docs/desktop/gallery/savok.jpg) | ![Пульт](docs/desktop/gallery/radio.jpg) |
| **Настройки** | **Поиск «Все функции»** |
| ![Параметры](docs/desktop/gallery/settings.jpg) | ![Поиск](docs/desktop/gallery/search.jpg) |

![Окно входа в профиль пилота](docs/desktop/gallery/online.jpg)

</details>

Кадры сняты с интерфейса игры в Chromium на базе `c8fb7bc`, с признаками настольных платформ. На стенде полётный контроллер отключён, для показа формы входа использован гостевой ответ. Это иллюстрации интерфейса, результаты нативных проверок смотрите в [Actions](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/actions).

## Если уже установлен клиент Mac

Закройте старую игру и собственный сервер разработки на том же порту. Сохраните прежний `server.json`. Для старого адреса `http://localhost:5173/` приложение запускает локальную службу на этом же адресе. Первая установка использует `http://127.0.0.1:5187/`. Эти хранилища разные. Если вы вручную задали адрес HTTPS, он сохранится и запустит удалённую игру с ограничением сервера. [Сохранения и диагностика](docs/desktop/BUILD.md).

<a id="dev"></a>

## Разработчикам

[Локальный запуск и тесты](docs/desktop/DEVELOPMENT.md) · [Сборка Mac и Windows](docs/desktop/BUILD.md) · [Выпуск в GitHub](docs/desktop/PUBLISH.md) · [FirstVDS и Ubuntu](server/firstvds/README.md) · [Betaflight SITL](tools/betaflight/setup-notes.md)

Используйте Node.js 24 и Rust stable. Сначала установите [зависимости своей ОС](docs/desktop/BUILD.md).

```bash
npm ci
npm run bf:setup
npm run bf:doctor
npm run dev:offline
```

Для вклада в проект приложите к pull request шаги воспроизведения, результат тестов и кадр изменившегося экрана. Удалите из отчётов личные данные, коды входа и ключи.

### Благодарности

В основе проекта [симулятор HoarderSam](https://github.com/HoarderSam/hoarder-sams-fpv-drone-simulator). Клиент использует [Three.js](https://github.com/mrdoob/three.js), [Vite](https://github.com/vitejs/vite) и [Electron](https://github.com/electron/electron). Полётный контур основан на [Open FPV Sim](https://github.com/hugowis/open-fpv-sim) и [Betaflight](https://github.com/betaflight/betaflight). Изменённые исходники полётного контура и сведения о зависимостях поставляются с соответствующим выпуском. У компонентов, музыки, графики и шрифтов действуют собственные условия использования.
