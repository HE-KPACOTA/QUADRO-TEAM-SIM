#!/bin/bash
# Publish an already tested, single-commit increment from its own worktree.
set -euo pipefail
cd -P -- "$(dirname "$0")/.."
repo=HE-KPACOTA/QUADRO-TEAM-SIM
die(){ printf 'Остановка. %s\n' "$*" >&2; exit 1; }
is_quadro(){
  local r="$1" a b
  a=$(git remote get-url --all "$r" 2>/dev/null) || return 1
  b=$(git remote get-url --push --all "$r" 2>/dev/null) || return 1
  [[ "$a" == "$b" && "$(git config --bool --get "remote.$r.mirror" || true)" != true ]] || return 1
  case "$a" in
    "https://github.com/$repo"|"https://github.com/$repo.git"|"git@github.com:$repo"|"git@github.com:$repo.git"|"ssh://git@github.com/$repo.git") return 0 ;;
    *) return 1 ;;
  esac
}
remote=''
for candidate in quadro origin; do
  if is_quadro "$candidate"; then remote="$candidate"; break; fi
done
[[ -n "$remote" ]] || die 'Не найден единственный адрес отправки HE-KPACOTA/QUADRO-TEAM-SIM в quadro или origin.'
[[ $# == 1 && ( "$1" == publish || "$1" == stage ) ]] || die 'Используйте bash desktop-runtime/release.sh stage|publish'
export GH_HOST=github.com GH_PROMPT_DISABLED=1
gh auth status --hostname github.com >/dev/null
[[ "$(gh api user --jq .login)" == HE-KPACOTA ]] || die 'Активный аккаунт gh отличается от HE-KPACOTA.'
[[ "$(gh api "repos/$repo" --jq .permissions.push)" == true ]] || die 'Нет права на отправку в репозиторий.'
[[ -z "$(git status --porcelain --untracked-files=normal)" ]] || die 'В рабочем дереве остались изменения.'
sha=$(git rev-parse HEAD)
base=$(git rev-parse HEAD^)
version=$(node -p "require('./desktop-mac/app/package.json').version")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die 'Неверная версия'
tag=desktop-v$version
main_head(){ git ls-remote --exit-code "$remote" refs/heads/main | awk '{print $1}'; }
tag_head(){
  git ls-remote "$remote" "refs/tags/$tag" "refs/tags/$tag^{}" | awk '/\^\{\}$/ {p=$1;next} {a=$1} END{print p?p:a}'
}
wait_for_run(){
  local name="$1" branch="$2" id='' count=0
  until [[ -n "$id" ]]; do
    count=$((count+1))
    [[ $count -le 55 ]] || die "Запуск $name не найден. Проверьте Actions и повторите publish."
    id=$(gh run list -R "$repo" --workflow "$name" --event push --commit "$sha" --limit 20 --json databaseId,headBranch --jq "map(select(.headBranch==\"$branch\"))[0].databaseId // empty")
    if [[ -z "$id" ]]; then sleep 5; fi
  done
  printf 'https://github.com/%s/actions/runs/%s\n' "$repo" "$id"
  run_id=$id
  gh run watch "$id" -R "$repo" --interval 15 --exit-status || die "Проверьте gh run view $id -R $repo --log-failed. Не передвигайте тег."
}
active=$(main_head)
tagged=$(tag_head)
[[ -z "$tagged" || "$tagged" == "$sha" ]] || die 'Удалённый тег занят другим коммитом.'
if git show-ref --verify --quiet "refs/tags/$tag"; then
  [[ "$(git rev-parse "refs/tags/$tag^{commit}")" == "$sha" ]] || die 'Локальный тег занят.'
fi
if [[ "$active" != "$sha" ]]; then
  [[ "$active" == "$base" ]] || die 'Ветка main изменилась. Нужна повторная сверка.'
  git -c push.followTags=false push "$remote" "$sha:refs/heads/main"
fi
[[ "$(main_head)" == "$sha" ]] || die 'Проверка отправленного коммита не пройдена.'
wait_for_run deploy.yml main
ubuntu_id=$run_id
# Both installers must exist and match this commit before allocating the tag.
wait_for_run desktop.yml main
python3 -B desktop-runtime/native_ci.py check "$sha" "$run_id"
[[ "$(main_head)" == "$sha" ]] || die 'После CI изменился main, выпуск остановлен.'
if [[ -z "$(tag_head)" ]]; then
  if ! git show-ref --verify --quiet "refs/tags/$tag"; then
    git tag -a "$tag" "$sha" -m "QUADRO.TEAM SIM Desktop $version"
  fi
  git -c push.followTags=false push "$remote" "refs/tags/$tag:refs/tags/$tag"
fi
[[ "$(tag_head)" == "$sha" ]] || die 'Проверка тега не пройдена.'
wait_for_run desktop.yml "$tag"
[[ "$(tag_head)" == "$sha" && "$(main_head)" == "$sha" ]] || die 'Ветка или тег изменились.'
exec python3 -B desktop-runtime/publish.py "$sha" "$tag" "$ubuntu_id" "$1"
