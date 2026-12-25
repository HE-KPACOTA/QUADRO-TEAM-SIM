#!/bin/bash
# Local Apple Silicon build. Bash 3.2 and tools supplied by macOS / Command Line Tools.
set -euo pipefail
cd -P -- "$(dirname "$0")/.."
product='QUADRO.TEAM SIM'
bundle_id='ru.quadroteam.sim.local'
image='QUADRO-SIM-arm64.dmg'
release="$PWD/release"
dist="$PWD/node_modules/electron/dist"

fail() { printf 'Ошибка сборки. %s\n' "$*" >&2; exit 1; }
arm64_only() {
  [[ -x "$1" && "$(lipo -archs "$1")" == arm64 ]] || fail "Ожидается исполняемый файл arm64 — $1"
}
verify_app() {
  local app="$1" plist="$1/Contents/Info.plist"
  [[ "$(plutil -extract CFBundleIdentifier raw "$plist")" == "$bundle_id" ]] || fail "Неверный ID $app"
  [[ "$(plutil -extract CFBundleExecutable raw "$plist")" == "$product" ]] || fail "Ошибка в $plist"
  arm64_only "$app/Contents/MacOS/$product"
  [[ -f "$app/Contents/Resources/app/main.cjs" && -f "$app/Contents/Resources/QUADRO.icns" ]] ||
    fail "Неполный комплект $app"
  [[ -f "$app/Contents/Resources/quadro-runtime/dist/index.html" && -x "$app/Contents/Resources/quadro-runtime/native/bin/ofs-sim" && -x "$app/Contents/Resources/quadro-runtime/native/bin/am32-sitl" && -x "$app/Contents/Resources/quadro-runtime/native/bin/drive-port" ]] ||
    fail "Нет локального клиента или Betaflight."
  codesign --verify --deep --strict --verbose=2 "$app"
}
# Only retry a busy detach of our own private staging volume. Other errors
# keep their original exit code. Never enumerate or force-eject user volumes.
detach_owned() {
  local delay rc
  [[ "$attached" == 1 && "$mountpoint" == "$work/mounted" && -n "$work" ]] || return 1
  detach_started=1
  for delay in 0 1 2 4; do
    if [[ "$delay" != 0 ]]; then sleep "$delay"; fi
    if hdiutil detach "$mountpoint"; then
      attached=0
      return 0
    else
      rc=$?
    fi
    if [[ "$rc" != 16 ]]; then return "$rc"; fi
  done
  return 16
}
check_image() {
  local disk="$1"
  hdiutil verify "$disk"
  hdiutil attach -nobrowse -noautoopen -readonly -mountpoint "$mountpoint" "$disk"
  detach_started=0
  attached=1
  [[ "$(readlink "$mountpoint/Applications")" == /Applications ]] || fail "Нет ссылки Applications"
  verify_app "$mountpoint/$product.app"
  detach_owned
}
cleanup() {
  local status=$?
  trap - EXIT INT TERM HUP
  if [[ "$attached" == 1 && "$detach_started" == 0 ]]; then
    detach_owned || status=$?
  fi
  if [[ "$attached" == 1 ]]; then
    echo "Образ остаётся подключённым. Временная папка сохранена $work" >&2
    if [[ "$status" == 0 ]]; then status=1; fi
    exit "$status"
  fi
  # A signal could arrive just as hdiutil attaches. Never delete a mounted volume.
  if [[ -d "$mountpoint" ]]; then rmdir "$mountpoint" || exit 1; fi
  rm -rf -- "$work"
  exit "$status"
}
put_string() {
  local flag=-insert
  if plutil -extract "$2" raw "$1" >/dev/null 2>&1; then flag=-replace; fi
  plutil "$flag" "$2" -string "$3" "$1"
}
brand() {
  local contents="$1/Contents" old="$2" name="$3" id="$4"
  local plist="$contents/Info.plist"
  mv "$contents/MacOS/$old" "$contents/MacOS/$name"
  put_string "$plist" CFBundleExecutable "$name"
  put_string "$plist" CFBundleIdentifier "$id"
  put_string "$plist" CFBundleName "$name"
  put_string "$plist" CFBundleDisplayName "$name"
  put_string "$plist" CFBundleShortVersionString "$version"
  put_string "$plist" CFBundleVersion "$version"
  plutil -lint "$plist"
}
sign() {
  local args=(--force --sign "${QUADRO_MAC_IDENTITY:--}")
  if [[ -n "${QUADRO_MAC_IDENTITY:-}" ]]; then
    args+=(--options runtime --timestamp)
    if [[ "$1" == *.app ]]; then args+=(--entitlements scripts/runtime.plist); fi
  else
    args+=(--timestamp=none)
  fi
  codesign "${args[@]}" "$1"
}

[[ "$(uname -s)" == Darwin && "$(uname -m)" == arm64 ]] || fail 'Нужен Mac с Apple Silicon и терминал arm64.'
[[ "$#" == 0 || ( "$#" == 1 && "$1" == --verify ) ]] || fail 'Используйте npm run dmg или npm run dmg -- --verify'
for tool in plutil lipo codesign hdiutil ditto shasum; do
  command -v "$tool" >/dev/null || fail "Отсутствует $tool. Проверьте Command Line Tools."
done
[[ ! -L "$release" ]] || fail 'Папка release не должна быть ссылкой.'
mkdir -p "$release"
for file in "$release/$image" "$release/$image.sha256"; do
  [[ ! -L "$file" && ( ! -e "$file" || -f "$file" ) ]] || fail "Неподходящий путь $file"
done
work=$(mktemp -d "$release/.pack.XXXXXXXX")
mountpoint="$work/mounted"
attached=0
detach_started=0
trap cleanup EXIT
trap 'exit 130' INT TERM HUP
mkdir "$mountpoint"

if [[ "${1:-}" == --verify ]]; then
  [[ -f "$release/$image" && -f "$release/$image.sha256" ]] || fail 'Образ или контрольная сумма отсутствуют.'
  digest=$(cd "$release" && shasum -a 256 "$image")
  [[ "$digest" == "$(cat "$release/$image.sha256")" ]] || fail 'Контрольная сумма образа изменилась.'
  check_image "$release/$image"
  echo 'Контрольная сумма, образ, архитектура и подпись приложения проверены.'
  exit 0
fi

[[ "$(node -p process.arch)" == arm64 ]] || fail 'Нужен Node.js arm64.'
[[ -f node_modules/electron/install.js ]] || fail 'Выполните npm ci в desktop-mac.'
[[ -f app/main.cjs && -f assets/QUADRO.icns && ! -L assets/QUADRO.icns ]] || fail 'Проверьте файлы app и assets.'
[[ -z "$(find app -type l -print)" && ! -e app/node_modules ]] || fail 'Не помещайте ссылки и зависимости в app.'
version=$(node -p "require('./app/package.json').version")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'Версия в app/package.json должна иметь вид 1.0.0.'
node --check app/main.cjs

# Electron 45 downloads its prebuilt distribution on demand and validates the archive.
# Reuse the installed runtime, never the main project's Vite node_modules.
ELECTRON_INSTALL_ARCH=arm64 ELECTRON_INSTALL_PLATFORM=darwin node node_modules/electron/install.js
arm64_only "$dist/Electron.app/Contents/MacOS/Electron"
stage="$work/volume"
app="$stage/$product.app"
resources="$app/Contents/Resources"
frameworks="$app/Contents/Frameworks"
plist="$app/Contents/Info.plist"
mkdir "$stage"
ditto --norsrc --noextattr "$dist/Electron.app" "$app"
rm -f "$resources/default_app.asar" "$resources/electron.icns"
ditto --norsrc --noextattr app "$resources/app"
node ../desktop-runtime/branding.cjs "$resources"
runtime="$resources/quadro-runtime"
node ../desktop-runtime/stage.mjs "$runtime"
for native in "$runtime/native/bin/ofs-sim" "$runtime/native/bin/betaflight_SITL.elf" "$runtime/native/bin/am32-sitl" "$runtime/native/bin/drive-port"; do
  arm64_only "$native"
  sign "$native"
done
QUADRO_BF_RUNTIME="$runtime/native" node ../tools/betaflight/setup.mjs --seal
node ../desktop-runtime/smoke.mjs "$runtime"
ditto --norsrc --noextattr assets/QUADRO.icns "$resources/QUADRO.icns"
cp "$dist/LICENSE" "$resources/LICENSE.electron.txt"
cp "$dist/LICENSES.chromium.html" "$resources/"

brand "$app" Electron "$product" "$bundle_id"
put_string "$plist" CFBundleIconFile QUADRO.icns
put_string "$plist" LSApplicationCategoryType public.app-category.simulation-games
# The original integrity hash belongs to default_app.asar. Our JS bundle is
# a normal Resources/app directory sealed by codesign.
plutil -remove ElectronAsarIntegrity "$plist"
plutil -replace NSAppTransportSecurity.NSAllowsArbitraryLoads -bool NO "$plist"
plutil -insert NSAppTransportSecurity.NSAllowsLocalNetworking -bool YES "$plist"
plutil -lint "$plist"

# Sign inside out. Do not apply a blanket --deep signature or use a keychain identity.
for suffix in '' ' (Renderer)' ' (GPU)' ' (Plugin)'; do
  before="Electron Helper$suffix"
  after="$product Helper$suffix"
  helper="$frameworks/$after.app"
  role=$(printf '%s' "$suffix" | tr -d ' ()')
  mv "$frameworks/$before.app" "$helper"
  brand "$helper" "$before" "$after" "$bundle_id.helper${role:+.$role}"
  arm64_only "$helper/Contents/MacOS/$after"
  sign "$helper"
done
core="$frameworks/Electron Framework.framework/Versions/A"
for binary in "$core"/Libraries/*.dylib "$core"/Helpers/* "$frameworks/Squirrel.framework/Versions/A/Resources/ShipIt"; do
  arm64_only "$binary"
  sign "$binary"
done
for framework in "$frameworks"/*.framework; do sign "$framework"; done
sign "$app"
verify_app "$app"
"$app/Contents/MacOS/$product" --quadro-self-test

ln -s /Applications "$stage/Applications"
hdiutil create -volname "$product" -fs HFS+ -srcfolder "$stage" -format UDZO "$work/$image"
if [[ -n "${QUADRO_MAC_NOTARY_PROFILE:-}" ]]; then
  [[ -n "${QUADRO_MAC_IDENTITY:-}" ]] || fail 'Требуется Developer ID'
  codesign --force --sign "$QUADRO_MAC_IDENTITY" --timestamp "$work/$image"
  xcrun notarytool submit "$work/$image" --keychain-profile "$QUADRO_MAC_NOTARY_PROFILE" --wait
  xcrun stapler staple "$work/$image"
  xcrun stapler validate "$work/$image"
fi
check_image "$work/$image"
(cd "$work" && shasum -a 256 "$image" > "$image.sha256")
# Publish only after mounting and checking the new image. Keep the previous pair.
if [[ -f "$release/$image" || -f "$release/$image.sha256" ]]; then
  previous=$(mktemp -d "$release/previous.XXXXXXXX")
  for file in "$release/$image" "$release/$image.sha256"; do
    if [[ -f "$file" ]]; then mv "$file" "$previous/"; fi
  done
  printf 'Предыдущая сборка сохранена в %s\n' "$previous"
fi
mv "$work/$image" "$work/$image.sha256" "$release/"
printf 'Готово — %s/%s\n' "$release" "$image"
cat "$release/$image.sha256"
