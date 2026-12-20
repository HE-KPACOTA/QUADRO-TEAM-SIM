#!/bin/bash
# Bash 3.2. Only a verified, locally built QUADRO client may be exchanged.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
cd -P -- "$(dirname "$0")/../../desktop-mac"
product='QUADRO.TEAM SIM'
app="$product.app"
id='ru.quadroteam.sim.local'
image=QUADRO-SIM-arm64.dmg
disk="$PWD/release/$image"
die() { printf 'Ошибка проверки. %s\n' "$*" >&2; exit 1; }
manual() {
  printf '%s\n' "$*" 'Автоматическая замена не выполнена. Закройте клиент. В Finder сохраните старую версию и перенесите проверенное приложение из образа в Программы. Не заменяйте посторонние приложения.' "$disk" >&2
  exit 2
}
[[ $# == 0 && "$(uname -sm)" == 'Darwin arm64' && "$EUID" != 0 ]] || die 'Запустите без аргументов от обычного пользователя на Mac Apple Silicon.'
[[ -f app/local-server.cjs && -f app/main.cjs && ! -L app && -z "$(find app -type l -print)" ]] || die 'Нет проверяемого кода клиента.'
grep -q 'local-server' app/main.cjs || die 'Автозапуск не подключён к клиенту.'
[[ ! -L release && -f "$disk" && ! -L "$disk" && -f "$disk.sha256" && ! -L "$disk.sha256" ]] || die 'Сначала соберите новый DMG.'
digest=$(cd release && shasum -a 256 "$image")
[[ "$digest" == "$(cat "$disk.sha256")" ]] || die 'Не совпадает контрольная сумма DMG.'
hdiutil verify "$disk" >/dev/null
work=$(mktemp -d "${TMPDIR:-/tmp}/quadro-deploy.XXXXXXXX")
mountpoint="$work/image"
mounted=0
cleanup() {
  local rc=$?
  trap - EXIT INT TERM HUP
  if [[ "$mounted" == 1 ]]; then hdiutil detach "$mountpoint" >/dev/null || { echo "Извлеките образ $mountpoint" >&2; exit 1; }; fi
  rmdir "$mountpoint" || exit 1
  rm -f "$work/swap"
  rmdir "$work" || true
  exit "$rc"
}
mkdir "$mountpoint"
trap cleanup EXIT
trap 'exit 130' INT TERM HUP
hash() { shasum -a 256 "$1" | awk '{print $1}'; }
verify() {
  local c="$1/Contents" p="$1/Contents/Info.plist" info
  [[ -d "$1" && ! -L "$1" && ! -L "$c" && ! -L "$p" && ! -L "$c/Resources" && ! -L "$c/Resources/app" && ! -L "$c/MacOS" && ! -L "$c/MacOS/$product" ]] || return 1
  [[ "$(plutil -extract CFBundleIdentifier raw "$p")" == "$id" && "$(plutil -extract CFBundleExecutable raw "$p")" == "$product" && "$(plutil -extract CFBundleName raw "$p")" == "$product" ]] || return 1
  [[ -x "$c/MacOS/$product" && "$(lipo -archs "$c/MacOS/$product")" == arm64 && -f "$c/Resources/app/main.cjs" && ! -e "$c/Resources/app.asar" ]] || return 1
  [[ "$(hash "$c/Resources/app/package.json")" == 60d59ba47aa84b1a39d45c3d2888578c98922b73a4c98e94be7a3c9e686ed96b ]] || return 1
  codesign --verify --deep --strict "$1" || return 1
  info=$(codesign -dv --verbose=4 "$1" 2>&1) || return 1
  grep -Fxq "Identifier=$id" <<<"$info" && grep -Fxq 'Signature=adhoc' <<<"$info"
}
same() { diff -qr "$PWD/app" "$1/Contents/Resources/app" >/dev/null; }
closed() {
  local list
  list=$(ps -A -o comm=) || return 1
  [[ "$list" != *"/$app/Contents/MacOS/$product"* ]] || return 1
  if pgrep -x "$product" >/dev/null; then return 1; else [[ $? == 1 ]]; fi
}
hdiutil attach -nobrowse -noautoopen -readonly -mountpoint "$mountpoint" "$disk" >/dev/null
mounted=1
sourceApp="$mountpoint/$app"
verify "$sourceApp" && same "$sourceApp" || die 'Подпись, идентификатор или код DMG не совпадают с проектом. Повторите сборку.'
current=''
for folder in /Applications "$HOME/Applications"; do
  path="$folder/$app"
  if [[ -e "$path" || -L "$path" ]]; then
    [[ -z "$current" && ! -L "$folder" ]] || manual 'Найдено несколько установок или ссылка.'
    current="$path"
  fi
done
[[ -n "$current" ]] || manual 'Не найден установленный клиент в стандартных папках.'
verify "$current" || manual 'Неверная подпись или незнакомая сборка клиента.'
if same "$current"; then echo "Уже установлен актуальный клиент $current"; exit 0; fi
old="$current/Contents/Resources/app"
[[ "$(hash "$old/main.cjs")" == bd4598c15d70d3f65546f50ec52071c626615d8f6de4805670db4d1fbefb1828 &&
   "$(hash "$old/config.cjs")" == d0d1809c42d097cef5db0b8b39dfa54e0cfb0ea0f7526dcd02a53fe98fd3998c ]] || manual 'Локальные изменения или другая версия клиента сохранены.'
[[ -w "$(dirname "$current")" && -O "$current" ]] || manual 'Для записи недостаточно прав или владелец приложения другой.'
closed || manual 'Клиент запущен. Закройте его через Command+Q и повторите команду установки.'
# A single filesystem exchange retains the exact original bundle as the backup.
base="$HOME/Library/Application Support/QUADRO-SIM/Client-backups.noindex"
[[ ! -L "$base" && ! -L "$(dirname "$base")" ]] || die 'Папка копий является ссылкой.'
mkdir -p "$base" || manual 'Не удалось создать каталог копий.'
[[ -O "$base" && -w "$base" ]] || manual 'Проверьте права на каталог копий.'
xcrun clang -Os -x c -o "$work/swap" - <<'C' || manual 'Недоступны Command Line Tools для атомарного обмена.'
#include <stdio.h>
int main(int argc, char **argv) {
  if(argc!=3) return 2;
  if(renamex_np(argv[1],argv[2],RENAME_SWAP)){perror("renamex_np");return 1;}
  return 0;
}
C
before=$(stat -f '%d:%i' "$current")
slot=$(mktemp -d "$base/client.XXXXXXXX")
backup="$slot/$app"
ditto "$sourceApp" "$backup" || manual "Не удалось подготовить копию в $slot."
verify "$backup" && same "$backup" || die 'Не удалось проверить подготовленную версию.'
after=$(stat -f '%d:%i' "$backup")
[[ "$(stat -f '%d:%i' "$current")" == "$before" ]] && closed || manual 'Установленная версия изменилась или приложение открыто.'
trap '' INT TERM HUP
"$work/swap" "$backup" "$current" || manual "Обмен недоступен. Исходная версия на месте. Подготовленная версия в $slot."
printf 'Исходная версия сохранена в %s\n' "$backup"
if [[ "$(stat -f '%d:%i' "$current")" != "$after" || "$(stat -f '%d:%i' "$backup")" != "$before" ]]; then
  die 'Каталог изменился во время установки. Проверьте обе версии в Finder.'
fi
if ! verify "$backup" || ! verify "$current" || ! same "$current"; then
  closed && "$work/swap" "$backup" "$current" || die 'Проверьте обе версии вручную.'
  die 'Вернули предыдущую версию. Повторите сборку DMG.'
fi
printf 'Клиент обновлён. Для возврата закройте приложение, покажите копию в Finder и перенесите её в исходную папку.\nopen -R %q\n' "$backup"
