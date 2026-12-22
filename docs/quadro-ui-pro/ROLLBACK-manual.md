# Откат ручной установки UI Pro (адаптированная версия)

Дата: 2026-12-19. Установка выполнена ручным трёхсторонним слиянием (git merge-file),
потому что `--check` обнаружил локальную правку `tests/browser/main-menu.spec.js`
(привязка KeyP вместо KeyF, локальный модуль ARM в src/input/keyboard.js).
Штатный `install.mjs --rollback` неприменим: журнал `.ui-pro-backup.json` не создавался,
`--apply` не запускался.

## Что установлено
- 95 файлов комплекта — идентичны payload (SHA-256 по manifest.json сверены).
- 1 файл — слитый: `tests/browser/main-menu.spec.js` (SHA-256
  7de5de774b57a8da7cb24e0b8770d842d617cc447c3af6db136da78a2d018324).
  Отличие от эталонного payload — одна строка: `["KeyP", ...]` вместо
  `["KeyF", ...]` на строке 65.

## Резервная копия
Каталог: `qa-artifacts/ui-pro/backup/` (в корне проекта).
Внутри — 33 затронутых файла с относительными путями, точные исходные байты до установки.
Списки: `affected-files.txt` (33 затронутых), `missing-new-files.txt` (до установки новых файлов не было).

## Порядок отката (когда игра закрыта)
1. Вернуть 33 затронутых файла из резервной копии:

```sh
cd /Users/mac/DEV_QTS/hoarder-sams-fpv-drone-simulator
while IFS= read -r n; do cp "qa-artifacts/ui-pro/backup/$n" "$n"; done < qa-artifacts/ui-pro/backup/affected-files.txt
```

2. Удалить 63 новых файла (список ниже) и оставшиеся пустые каталоги.

3. Собрать: `npm run build` и заново запустить локальную раздачу.

Пользовательские данные (localStorage, IndexedDB, EEPROM, профили SITL) не затрагиваются.

## Новые файлы (63)
`map-editor/src/skin.css
map-editor/tests/transfer-accept.mjs
src/pro/assets.js
src/pro/fonts.css
src/pro/fonts/Inter_400Regular.woff
src/pro/fonts/Inter_700Bold.woff
src/pro/fonts/Montserrat_700Bold_Italic.woff
src/pro/fonts/Oswald_700Bold.woff
src/pro/fonts/inter-OFL.txt
src/pro/fonts/montserrat-OFL.txt
src/pro/fonts/oswald-OFL.txt
src/pro/home.css
src/pro/home.js
src/pro/hud.css
src/pro/hud.js
src/pro/icons.js
src/pro/media/action.jpg
src/pro/media/auxiliary.jpg
src/pro/media/bird.jpg
src/pro/media/citygate.jpg
src/pro/media/day2.jpg
src/pro/media/day3.jpg
src/pro/media/dusk.jpg
src/pro/media/ext.jpg
src/pro/media/field.jpg
src/pro/media/gate.jpg
src/pro/media/lu-balcony.jpg
src/pro/media/lu-corner.jpg
src/pro/media/lu-field.jpg
src/pro/media/lu-plaza.jpg
src/pro/media/mark.svg
src/pro/media/moth26.webp
src/pro/media/pyro.webp
src/pro/media/scene-bash.webp
src/pro/media/scene-bebel.webp
src/pro/media/scene-court.webp
src/pro/media/scene-lane.webp
src/pro/media/scene-market.webp
src/pro/media/scene-north.webp
src/pro/media/scene-oval.webp
src/pro/media/scene-pisc.webp
src/pro/media/scene-school.webp
src/pro/media/scene-sprint.webp
src/pro/media/scene-stock.webp
src/pro/media/solovey.webp
src/pro/media/spin.jpg
src/pro/media/stand.jpg
src/pro/media/track.jpg
src/pro/media/type-r-split.webp
src/pro/media/type-r.webp
src/pro/media/vader.webp
src/pro/media/void.webp
src/pro/radio.js
src/pro/radioArt.js
src/pro/search-index.json
src/pro/search.css
src/pro/search.js
src/pro/settings.css
src/pro/settings.js
src/pro/shell.css
src/pro/shell.js
src/workshop/theme.css
tests/browser/ui-pro.spec.js`
