# QUADRO.TEAM SIM

FPV-симулятор с Betaflight SITL, картами «Лужники», «Заброшка» и «Дрифт», гонками, ангаром, конструктором и профилями пилотов. Клиент использует Three.js и Vite. В основе проекта [симулятор HoarderSam](https://github.com/HoarderSam/hoarder-sams-fpv-drone-simulator). Полётный контур собирается из фиксированных версий [Open FPV Sim](https://github.com/hugowis/open-fpv-sim) и [Betaflight](https://github.com/betaflight/betaflight).

## Где запускать

| Задача | Как запустить | Где работает Betaflight |
|---|---|---|
| Гостевой полёт и разработка | `npm run dev:offline` | На вашем компьютере |
| Игра с тестовыми профилями и Mailpit на Mac | `npm run dev` | На Mac |
| Общий профиль и локальная физика | `npm run play:online -- https://sim.example.org` | На компьютере каждого пилота |
| Игра через сайт | Откройте адрес установленного сервера по HTTPS и войдите в профиль | На VDS, один активный сеанс |

## Подготовка локальной игры

Используйте Node.js 22.12+ или 24, npm, Git и актуальный Rust stable с Cargo. На Apple Silicon нужны нативный терминал arm64 и Xcode Command Line Tools. На Linux нужны Make и компилятор C. Для первой сборки требуется доступ к GitHub, npm и реестру Rust. Подробнее в [инструкции SITL](../../tools/betaflight/setup-notes.md).

```bash
npm ci
npm run bf:setup
npm run bf:doctor
npm run dev:offline
```

Откройте адрес из терминала. Выберите дрон, карту, старт и свободный полёт. При нулевом газе нажмите P. Пульт в режиме USB Joystick калибруется в настройках управления. Если включено управление армингом по каналу пульта, проверьте его назначение.

### Локальные профили на macOS

На новом Mac подготовьте Homebrew и один раз запустите `npm run social:setup`. При уже настроенной базе достаточно `npm run social:doctor`. Завершите предыдущий сервер в его терминале, затем выполните `npm run dev`. Для проверки профиля в другом терминале есть `npm run profile:check`. Письма этой среды доступны в локальном Mailpit. Полный выход через закрытие последнего окна клиента macOS предусмотрен для остановки процессов, запущенных самим приложением.

[Клиент с общими профилями](../../tools/firstvds-client/README.md) использует отдельный локальный адрес. Данные разных профилей и серверов не объединяются автоматически. Для сетевой игры используйте доверенный адрес с действующим сертификатом.

## Сборка для Ubuntu

```bash
npm ci
npm run firstvds:deps
npm run firstvds:pack
```

Нужен Python 3.10+. Отправьте на сервер два файла из `artifacts/` по [инструкции FirstVDS](../../server/firstvds/README.md). Папка `dist` содержит только клиент. Для полёта нужны также WebSocket-мост и SITL. GitHub Actions проверяет сборку и сохраняет архив. Публикация в GitHub сама по себе не устанавливает игру на VDS.

## Проверки

```bash
npm test
npm run firstvds:test
npm run qa:install
npm run build
npm run firstvds:smoke
```

Для полного прогона браузерных тестов выполните `npm run qa` после подготовки SITL. Тест временного кластера включается переменной `PG_BIN` с путём к каталогу bin PostgreSQL 18. Запускайте его от обычного пользователя. Аппаратный пульт, клиент macOS и реальную почту проверяйте отдельно.

Для добровольной публикации страницы входа в GitHub Pages укажите переменную репозитория `QUADRO_PUBLIC_ORIGIN` в формате `https://sim.example.org`, включите Pages через Actions и запустите workflow вручную из main. Страница даёт ссылку на работающий сервер. Обычный push запускает проверки и сборку архива, без доступа к VDS.
