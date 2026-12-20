import {createRequire} from 'node:module';
import {hostedOptions} from './api.mjs';
const require = createRequire(new URL('../../tools/quadro-social-01/backend/package.json',import.meta.url));
const client = require('nodemailer').createTransport(hostedOptions(process.env).smtp.transport);
try {
  await client.verify();
  console.log('SMTP · подключение, TLS и авторизация проверены. Письмо не отправлялось.');
} catch {
  console.error('Ошибка SMTP. Проверьте адрес, исходящий порт, сертификат и учётные данные у провайдера почты.');
  process.exitCode=1;
} finally {client.close()}
