#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
root=$(cd "$here/../.." && pwd -P)
cd "$here"
config=/etc/quadro-firstvds/runtime.env
backups=/var/backups/quadro-firstvds
fail(){ printf '%s\n' "$*" >&2; exit 1; }
action=${1:-help}
if [[ "$action" == help ]]; then
  echo 'bash qts install [IPv4 или домен] | update | check | status | mail | backup | stop | start | logs'
  exit 0
fi
[[ -f "$root/RELEASE" && -f "$root/dist/index.html" ]] || fail 'Используйте распакованный архив npm run firstvds:pack.'
RELEASE_TAG=$(cat "$root/RELEASE")
[[ $RELEASE_TAG =~ ^[a-f0-9]{16}$ ]] || fail 'Повреждён идентификатор пакета.'
export RELEASE_TAG
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || fail 'Требуется Linux x86_64.'
[[ $(id -u) == 0 ]] || fail 'На VDS запустите через sudo bash qts.'
for t in docker python3 curl flock sha256sum; do command -v "$t" >/dev/null || fail "Не найдена команда $t"; done
docker compose version >/dev/null || fail 'Для этого сервера нужен Docker Compose.'
docker info >/dev/null || fail 'Запустите Docker.'
unset DB_ADMIN_PASSWORD DB_APP_PASSWORD OTP_SECRET SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASSWORD SMTP_FROM PUBLIC_ORIGIN SITE_HOST CERT_KIND DB_BACKUP_CONFIRMED COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES
exec 8>/run/lock/quadro-firstvds.lock
flock -n 8 || fail 'Другая операция с сервером ещё выполняется.'
if [[ "$action" == install || "$action" == update ]];then
  (cd "$root" && sha256sum -c --quiet SHA256SUMS)
  if [[ ! -e "$config" ]]; then
    [[ "$action" == install ]] || fail 'Не найдены настройки. Восстановите файл с исходными секретами.'
    if docker volume inspect quadro-firstvds_pg18 >/dev/null 2>&1; then fail 'Есть PostgreSQL, но настройки отсутствуют. Восстановите исходные секреты.'; fi
    python3 configure.py "$config" "${2:-}"
  fi
fi
[[ ! -L "$config" && -f "$config" && $(stat -c '%u:%a' "$config") == '0:600' ]] || fail "Нужен файл $config с правами root 0600."
public=$(sed -n "s/^PUBLIC_ORIGIN='\(https:\/\/[a-z0-9.-]*\)'$/\1/p" "$config")
[[ -n "$public" ]] || fail 'Ошибка PUBLIC_ORIGIN.'
if [[ "$action" == install && -n ${2:-} && "https://$2" != "$public" ]]; then fail 'Адрес не совпадает с сохранённой конфигурацией. Она не изменена.';fi
dc(){ docker compose -p quadro-firstvds --env-file "$config" -f compose.yml "$@"; }
dc config --quiet
db(){ dc exec -T db "$@"; }
backup(){
  mkdir -p "$backups"
  local tmp dest
  dest="$backups/quadro-$(date -u +%Y%m%dT%H%M%SZ)-$RELEASE_TAG.dump"
  [[ ! -e "$dest" ]] || fail 'Повторите через секунду.'
  tmp=$(mktemp "$backups/.backup.XXXXXX")
  if db pg_dump -U quadro_admin -Fc -d quadro_sim > "$tmp" && [[ -s "$tmp" ]] &&
     db pg_restore --list < "$tmp" >/dev/null && db pg_restore -f /dev/null < "$tmp";then
    mv "$tmp" "$dest"
    sha256sum "$dest" > "$dest.sha256"
    echo "Копия проверена и сохранена в $dest"
  else
    rm -f "$tmp"
    fail 'Не удалось создать или прочитать резервную копию. Обновление отменено.'
  fi
}
health(){
  local path=$1 key=$2
  curl -fsS --connect-timeout 4 --max-time 8 "$public$path" |
    python3 -c 'import json,sys
d=json.load(sys.stdin)
sys.exit(0 if d.get(sys.argv[1]) is True else 1)' "$key"
}
verify(){
  dc ps
  health /api/social/ready ok && health /api/social/flight/status ready &&
    curl -fsS --max-time 10 "$public/" -o /dev/null || fail 'HTTPS или сервисы пока недоступны. Проверьте DNS, порты 80/443 и bash qts logs. Повторите bash qts check.'
  echo "QUADRO готова · $public/"
}
case "$action" in
  install|update)
    if [[ "$action" == update ]]; then
      docker volume inspect quadro-firstvds_pg18 >/dev/null || fail 'Прежний том БД не найден. Обновление остановлено.'
    fi
    dc pull caddy db
    dc run --rm --no-deps -T --entrypoint caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
    dc build api
    dc run --rm --no-deps -T api node server/firstvds/mail-check.mjs
    dc build flight
    if [[ -n $(dc ps --status running -q flight) ]]; then
      busy=$(dc exec -T flight node server/firstvds/health.mjs flight idle) || fail 'Состояние сеанса неизвестно. Проверьте bash qts status.'
      [[ "$busy" != busy ]] || fail 'Серверный пилот сейчас летит. Повторите обновление после посадки.'
    fi
    dc up -d --wait --wait-timeout 120 --no-recreate db
    existing=$(db psql -XAt -U quadro_admin -d postgres -v ON_ERROR_STOP=1 -c "select 1 from pg_database where datname='quadro_sim'")
    confirm=0
    if [[ "$existing" == 1 ]]; then
      busy=$(dc exec -T flight node server/firstvds/health.mjs flight idle 2>/dev/null || true)
      [[ "$busy" != busy ]] || fail 'Серверный пилот сейчас летит. Повторите обновление после посадки.'
      dc stop caddy api flight
      backup
      confirm=1
    elif [[ "$action" == update ]];then fail 'Рабочая база не найдена. Проверьте том PostgreSQL.';fi
    dc run --rm --no-deps -T -e "DB_BACKUP_CONFIRMED=$confirm" migrate
    dc up -d --no-build --wait --wait-timeout 180 db api flight caddy
    echo "Ждём сертификат для $public"
    for attempt in {1..30}; do
      if health /api/social/ready ok >/dev/null 2>&1;then break;fi
      sleep 4
    done
    verify ;;
  start) dc up -d --no-build --wait --wait-timeout 180 db api flight caddy; verify ;;
  stop) dc stop caddy flight api db ;;
  status) dc ps ;;
  check) verify ;;
  mail) dc run --rm --no-deps -T api node server/firstvds/mail-check.mjs ;;
  backup) backup ;;
  logs) dc logs --tail 60 caddy api flight ;;
  *) fail 'Неизвестная команда. Список доступен через bash qts help.' ;;
esac
