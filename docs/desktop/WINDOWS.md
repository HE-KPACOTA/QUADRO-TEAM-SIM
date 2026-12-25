# QUADRO.TEAM SIM · Windows x64

## Установка

Один файл [QUADRO-SIM-Setup-x64.exe](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/releases/download/desktop-v1.6.0/QUADRO-SIM-Setup-x64.exe) предназначен для Windows 10 22H2 x64 со сборкой 19045 и Windows 11 x64. Установщик не задаёт верхней границы номера сборки. Новые версии Windows требуют отдельной проверки. Клиента x86 или нативной сборки ARM64 в этом выпуске нет.

1. Запустите `winver` и проверьте версию Windows. Для Windows 10 используйте систему, получающую актуальные обновления.
2. На странице [выпуска 1.6.0](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/releases/tag/desktop-v1.6.0) скачайте Setup и `SHA256SUMS`. В PowerShell из папки загрузки выполните `Get-FileHash -Algorithm SHA256 .\QUADRO-SIM-Setup-x64.exe`. Сверьте все 64 символа со строкой этого файла в списке. При расхождении прервите установку.
3. Закройте игру. Установите приложение для текущего пользователя. При обновлении оставьте прежнюю папку и не удаляйте каталог профиля. Подпись Authenticode зависит от конфигурации выпуска.
4. Запустите QUADRO.TEAM SIM через меню «Пуск». Для обычной игры отдельно устанавливать Node.js, Rust, Git или MSYS2 не требуется. Пара com0com используется только при подключении внешнего AM32 Configurator.

## Самопроверка

Испытайте один и тот же Setup по отдельности на чистых Windows 10 22H2 x64 и Windows 11 x64. Закройте игру и локальные серверы QUADRO. Используйте обычный 64-разрядный Windows PowerShell 5.1 или PowerShell 7. Если меняли папку установки, подставьте её в первую строку. Нужен свободный адрес `127.0.0.1:5187`.

На Windows 10 выполните

```powershell
$folder = Join-Path $env:LOCALAPPDATA 'Programs\QUADRO.TEAM SIM'
& (Join-Path $folder 'test-installed.ps1') -ExpectedVersion '1.6.0' -ExpectedOS '10'
```

На Windows 11 выполните

```powershell
$folder = Join-Path $env:LOCALAPPDATA 'Programs\QUADRO.TEAM SIM'
& (Join-Path $folder 'test-installed.ps1') -ExpectedVersion '1.6.0' -ExpectedOS '11+'
```

Сценарий проверяет сборку Windows, архитектуру и версию приложения. Он открывает клиент с временным профилем, проверяет меню, запускает встроенный движок и проверяет виртуальный взлёт. Тест использует встроенный в Electron Node.js. Он не переустанавливает клиент и не удаляет пользовательское хранилище. Сохраните строку версии и три результата `Desktop OK`, `OFS / Betaflight SITL takeoff OK`, `QUADRO installed smoke OK`. При ошибке сообщите этап и код выхода. Для кода 71 проверьте тайм-аут, для 72 состояние локального сервера и меню, для 73 запуск приложения и доступ к временному каталогу.

Если политика организации запрещает запуск PowerShell-сценариев, не меняйте её. Можно отдельно проверить открытие меню из PowerShell. Нулевой код этого вызова подтверждает только первую часть проверки.

```powershell
$folder = Join-Path $env:LOCALAPPDATA 'Programs\QUADRO.TEAM SIM'
$test = Start-Process -FilePath (Join-Path $folder 'QUADRO-SIM.exe') -ArgumentList '--quadro-self-test' -Wait -PassThru
$test.ExitCode
```

На обеих системах дополнительно проверьте меню, полноэкранный режим F11, геймпад, вход в «Ангар PRO → АКБ», зарядку, смену АКБ, вылет на PYRO, сохранение остатка после перезапуска, сетевой профиль и выход. Для проверки обновления повторите сценарий с уже установленным клиентом 1.4.2 и убедитесь в сохранности данных. Удаление тестируйте на отдельном профиле. Драйверы USB, графика и внешние конфигураторы требуют настоящей машины.

## Что проверяет сборка

В [рецепте Windows](../../desktop-win/setup.iss) сохранены AppId, установка в профиль пользователя и имя Setup. Порог `MinVersion` снижен с 10.0.22000 до 10.0.19045. Выбор 22H2 связан с тем, что это заключительная обычная версия Windows 10. Правила проверок можно сверить с [историей выпусков Microsoft](https://learn.microsoft.com/windows/release-health/release-information) и [документацией Inno Setup](https://jrsoftware.org/ishelp/topic_setup_minversion.htm).

В 1.4.2 у `ofs-sim.exe` был прямой импорт `VCRUNTIME140.dll`. Новый рецепт [Cargo](../../tools/betaflight/setup.mjs) статически линкует CRT для целевого x64 MSVC, сохраняя обычную сборку хостовых макросов. Изменён только Windows-ключ каталога сборки нативных файлов. См. [Rust linkage](https://doc.rust-lang.org/reference/linkage.html#static-and-dynamic-c-runtimes).

При упаковке [проверка зависимостей](../../desktop-win/check-runtime.mjs) читает PE-заголовки через objdump из MSYS2 UCRT64. Она проверяет x64, версию подсистемы, известные отсутствующие DLL среды разработки и наличие перечисленных библиотек MSYS в поставке. Статический анализ не проверяет все динамически вызываемые функции Windows. Полезные ссылки — [MSYS2](https://www.msys2.org/docs/windows_support/) и [сборка](BUILD.md).

На одноразовом runner Windows Server 2025 проверяются установщик, запуск, виртуальный взлёт и удаление. Этот результат учитывается отдельно. До самостоятельных прогонов на Windows 10 и 11 оба клиентских сценария остаются PENDING.
