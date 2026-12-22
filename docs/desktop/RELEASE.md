### QUADRO.TEAM SIM для настольных компьютеров

- **Mac с Apple Silicon** — скачайте `QUADRO-SIM-arm64.dmg`. Перенесите приложение в Applications.
- **Windows 11 x64** — скачайте `QUADRO-SIM-Setup-x64.exe`. Откройте игру через «Пуск».
- Файлы `Source code` и `QUADRO-sources-*.tar.gz` предназначены для разработчиков. В последних находятся изменённые исходники OFS и Betaflight для каждой платформы.
- Для проверки загрузки сравните SHA-256 с `SHA256SUMS`. Стандартные тестовые сборки используют локальную подпись Mac без нотарификации Apple. Windows Setup поставляется без подтверждённой подписи издателя. Система может заблокировать запуск. Не выключайте системную защиту.

Клиенты открывают привычное меню в одном окне. Гостевой полёт использует встроенный Betaflight SITL, профиль подключается к [sim.quadro.team](https://sim.quadro.team/). Если в старом клиенте Mac вручную указали HTTPS-адрес, сохранится прямое подключение. Не удаляйте прежний `server.json` и папки данных.

Исправлены повторное появление заставки после Ангара PRO, подсказки для Windows, экспорт CSV и работа локального WebSocket. Не требуется отдельный запуск npm или базы данных.

[Справочник пилота](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/blob/main/docs/desktop/OPTIONS.md) · [Установка и сохранения](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/blob/main/docs/desktop/BUILD.md) · [Сообщить о проблеме](https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/issues)
