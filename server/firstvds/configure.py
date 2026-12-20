#!/usr/bin/env python3
"""First run only. Secrets do not enter command lines or the release directory."""
import getpass
import ipaddress
import os
from pathlib import Path
import re
import secrets
import sys


def host(value, public=True):
    value = value.strip().lower()
    try:
        addr = ipaddress.ip_address(value)
    except ValueError:
        if (len(value) > 253 or not re.fullmatch(r'[a-z0-9.-]+', value)
                or '.' not in value or not re.search(r'\.[a-z]{2,63}$', value)
                or any(not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', item)
                       for item in value.split('.'))):
            raise SystemExit('Нужны IPv4 или DNS-имя в ASCII без схемы, порта и пути.')
        return value, 'dns'
    if addr.version != 4 or (public and not addr.is_global):
        raise SystemExit('Для первого запуска используйте публичный IPv4 или домен.')
    return str(addr), 'ip'


def quoted(value):
    if not value or value != value.strip() or any(ord(c) < 32 or ord(c) == 127 for c in value) or "'" in value or '\\' in value:
        raise SystemExit('Пустое значение, крайние пробелы, управляющие знаки, апостроф и обратная косая черта недопустимы.')
    return "'" + value + "'"


def main(file, site):
    if not sys.stdin.isatty() or not sys.stderr.isatty():
        raise SystemExit('Запустите настройку в интерактивном терминале SSH.')
    if file.exists() or file.is_symlink():
        raise SystemExit('Конфигурация уже существует. Она не изменена.')
    hostname, kind = host(site or input('Публичный домен или IPv4 вашего VDS > '))
    smtp, _ = host(input('Сервер исходящей почты SMTP > '), False)
    port = input('Порт 465 (TLS) или 587 (STARTTLS) [587] > ').strip() or '587'
    if port not in ('465', '587'):
        raise SystemExit('Используйте 465 или 587.')
    sender = input('Подтверждённый адрес отправителя без имени > ').strip()
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._+-]{0,63}@[a-zA-Z0-9.-]+', sender):
        raise SystemExit('Неверный адрес отправителя.')
    host(sender.split('@')[1], False)
    user = input('Логин SMTP > ').strip()
    secret = getpass.getpass('Пароль приложения SMTP (скрыт) > ')
    data = dict(SITE_HOST=hostname, CERT_KIND=kind, PUBLIC_ORIGIN='https://' + hostname,
                DB_ADMIN_PASSWORD=secrets.token_hex(32), DB_APP_PASSWORD=secrets.token_hex(32),
                OTP_SECRET=secrets.token_hex(32), SMTP_HOST=smtp, SMTP_PORT=port, SMTP_FROM=sender,
                SMTP_USER=user, SMTP_PASSWORD=secret)
    text = ''.join(key + '=' + quoted(value) + '\n' for key, value in data.items())
    os.umask(0o077)
    file.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with file.open('x') as out:
        out.write(text)
    print('Настройки сохранены в', file, 'с доступом только владельцу.')


if __name__ == '__main__':
    main(Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else '')
