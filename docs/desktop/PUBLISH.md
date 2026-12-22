# Публикация клиентов с Mac

Версия приложения указана в `desktop-mac/app/package.json`. Один коммит на основе актуальной `main` должен включать обе платформы, README и тесты. Скрипт выпуска рассчитан на владельца HE-KPACOTA, GitHub CLI с доступом к коду, Actions и workflow, доступную прямую отправку в main и запуск Actions. Репозиторий назначения — `HE-KPACOTA/QUADRO-TEAM-SIM`. Клиенту игры и участникам проекта доступ к публикации не требуется.

## Обычный выпуск

Из проверенного чистого рабочего дерева, содержащего готовый коммит, выполните одну команду.

```bash
bash desktop-runtime/release.sh publish
```

Скрипт выбирает единственный проверенный адрес для чтения и записи, отправляет только этот коммит, ждёт успешного Ubuntu CI, затем отправляет аннотированный тег `desktop-v1.1.0` для версии 1.1.0. Если серверная или одна из настольных проверок завершилась неудачно, выпуск останавливается. Windows и Mac собираются на разных машинах. Перед публикацией проверяются версия, соответствие main, тесты, наличие обоих архивов исходников и контрольные суммы. После выпуска Mac скачивает через gh оба установщика и сверяет их SHA-256.

Для патча OpenCode можно вместо этого использовать `bash .quadro-desktop-v1/run.sh publish` из исходной копии. Никаких команд из следующего раздела дополнительно не нужно. Если запуск прервался, повторите тот же publish. Для временного сбоя Actions сначала используйте `gh run rerun НОМЕР --failed -R HE-KPACOTA/QUADRO-TEAM-SIM`. Не перемещайте выпущенные теги. Для исправления кода сделайте новый коммит, увеличьте версию приложения и повторите выпуск с новым тегом.

## Ручная последовательность для исходного патча

Используйте только один способ публикации. Ниже пример при remote `quadro`. Проверяйте адреса fetch и push. В исходной копии `origin` может вести в HoarderSam. Никогда не используйте его вслепую. Блоки выполняются последовательно в рабочем дереве проверенного коммита, только после успешного завершения предыдущего.

```bash
cd "$(cat .quadro-desktop-v1/worktree)"
repo=HE-KPACOTA/QUADRO-TEAM-SIM
gh auth status
git remote get-url --all quadro
git remote get-url --push --all quadro
git status --short --branch
git show --stat --oneline HEAD
git fetch --no-tags quadro refs/heads/main
test "$(git rev-parse HEAD^)" = "$(git rev-parse FETCH_HEAD)" &&
test "$(git remote get-url --push --all quadro)" = "https://github.com/$repo.git" &&
git -c push.followTags=false push quadro HEAD:refs/heads/main
```

Дождитесь появления номера запуска в Actions. Если список пуст, повторите команду поиска через несколько секунд.

```bash
sha=$(git rev-parse HEAD)
run=$(gh run list -R "$repo" --workflow deploy.yml --event push --commit "$sha" --limit 1 --json databaseId --jq '.[0].databaseId // empty')
test -n "$run" &&
gh run watch "$run" -R "$repo" --exit-status &&
test "$(git ls-remote quadro refs/heads/main | cut -f1)" = "$sha" &&
git tag -a desktop-v1.1.0 "$sha" -m 'QUADRO.TEAM SIM Desktop 1.1.0' &&
git -c push.followTags=false push quadro refs/tags/desktop-v1.1.0:refs/tags/desktop-v1.1.0
```

```bash
desktop=$(gh run list -R "$repo" --workflow desktop.yml --event push --commit "$sha" --limit 1 --json databaseId --jq '.[0].databaseId // empty')
test -n "$desktop" &&
gh run watch "$desktop" -R "$repo" --exit-status &&
gh release view desktop-v1.1.0 -R "$repo"
```

Для отдельной тестовой сборки без релиза используйте `gh workflow run desktop.yml -R "$repo" --ref main` после попадания workflow в main. Результат доступен в артефактах запуска. Обычный push в main проходит проверки FirstVDS. Клиенты в Releases публикуются по тегу. Ни одна из этих операций не копирует файлы на VDS.

## Оформление и необязательные параметры

README и 14 снимков входят в коммит. Если вы также хотите заменить существующий текст и сайт в правой колонке About, отдельно выполните

```bash
gh repo edit HE-KPACOTA/QUADRO-TEAM-SIM --homepage https://sim.quadro.team/ --description 'FPV-симулятор с Betaflight SITL, гонками, ангаром и редакторами. macOS Apple Silicon и Windows 11 x64.'
```

Постоянные ссылки на установщики используют `releases/latest/download/`. Оставляйте последним общедоступным релизом выпуск игры с теми же именами файлов. При выпуске только сервера не назначайте его latest.

### Автообновления интерфейса

По умолчанию новая версия устанавливается вручную. Чтобы включить подписанные обновления веб-части до первой публикации, в готовом рабочем дереве владелец может один раз запустить `node desktop-runtime/update-keys.cjs --enable`. Скрипт создаёт локальный ключ подписи, сохраняет его как секрет GitHub Actions и устанавливает открытый ключ как переменную. Никогда не отправляйте ключ в переписку, git или релиз. Не заменяйте существующую пару. Если прервалась запись после установки секрета, восстановите соответствующую публичную переменную из того же локального ключа. Ограничьте право на изменение workflow и создание тегов доверенными участниками.

Ключ встраивается при упаковке. Изменения в Electron, нативных модулях и протоколе требуют нового установщика и увеличения `quadroABI` при несовместимости. Подпись пакета интерфейса не заменяет Developer ID и Authenticode. Штатный публичный workflow выпускает бета-сборки без этих удостоверений. Для выпуска с подписью издателя настройте сертификаты отдельно, см. [сборку](BUILD.md).

Перед публичным распространением проверьте условия использования кода и контента, включая аудио, шрифты, модели, графику, OFS, Betaflight и библиотеки MSYS2. Сборка прикладывает модифицированные исходники OFS и Betaflight и сведения о пакетах. Отдельно проверьте, достаточно ли этого для ваших лицензий.
