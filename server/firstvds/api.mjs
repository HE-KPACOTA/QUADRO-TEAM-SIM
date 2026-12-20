import { caddyClientIp, hostname, publicOrigin } from './proxy.mjs';
import { pathToFileURL } from 'node:url';
import { startApi } from '../../tools/quadro-social-01/backend/api.mjs';

function required(env, key) {
  const value = env[key];
  if (typeof value !== 'string' || !value.trim() || /[\0\r\n]/.test(value)) {
    throw Error('Проверьте ' + key + '.');
  }
  return value;
}

function mailbox(value) {
  const [name, domain, extra] = value.split('@');
  if (extra !== undefined || !domain?.includes('.') || !hostname(domain) ||
      !/^[a-z0-9][a-z0-9._+-]{0,63}$/i.test(name) || name.endsWith('.') ||
      name.includes('..') || value.length > 254) throw Error('Проверьте SMTP_FROM.');
  return value;
}

export function hostedOptions(env) {
  const origin = publicOrigin(required(env, 'PUBLIC_ORIGIN'));
  const secret = required(env, 'OTP_SECRET');
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw Error('Проверьте OTP_SECRET.');
  const host = required(env, 'SMTP_HOST');
  if (!hostname(host)) throw Error('Проверьте SMTP_HOST.');
  const port = required(env, 'SMTP_PORT');
  if (!['465', '587'].includes(port)) throw Error('Проверьте SMTP_PORT.');
  return {
    port: 3001,
    db: { host: 'db', port: 5432, database: 'quadro_sim', user: 'quadro_app',
      password: required(env, 'DB_APP_PASSWORD') },
    hosted: {
      otpKey: Buffer.from(secret, 'hex'),
      clientIp: caddyClientIp(),
      allowed(req, requireOrigin) {
        const headers = req.headers;
        if (req.headersDistinct?.host?.length > 1 || headers.host !== origin.host ||
            headers['sec-fetch-site'] === 'cross-site') return false;
        return headers.origin === origin.origin || (!requireOrigin && headers.origin === undefined);
      }
    },
    smtp: {
      from: mailbox(required(env, 'SMTP_FROM')),
      transport: {
        host, port: Number(port), secure: port === '465', requireTLS: port === '587',
        tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
        auth: { user: required(env, 'SMTP_USER'), pass: required(env, 'SMTP_PASSWORD') },
        connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
        disableFileAccess: true, disableUrlAccess: true
      }
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const app = await startApi(hostedOptions(process.env));
    const stop = () => app.close().catch(() => { process.exitCode = 1; });
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  } catch {
    console.error('QUADRO API не запущен. Проверьте конфигурацию и доступность порта.');
    process.exitCode = 1;
  }
}
