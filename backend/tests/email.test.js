import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET ??= 'test-secret';
process.env.GMAIL_CLIENT_ID = 'cid';
process.env.GMAIL_CLIENT_SECRET = 'secret';
process.env.GMAIL_REFRESH_TOKEN = 'refresh';
process.env.GMAIL_SENDER = 'sto@gmail.com';
const { sendEmail, buildMime } = await import('../src/services/email.service.js');

test('buildMime: тема та тіло кодуються в UTF-8, ін’єкція заголовків неможлива', () => {
  const mime = buildMime({ from: 'a@x.com', to: 'b@x.com\r\nBcc: evil@x.com', subject: 'Запис підтверджено', text: 'Привіт, світ' });
  assert.match(mime, /Subject: =\?UTF-8\?B\?/);
  assert.doesNotMatch(mime, /\r\nBcc:/);
  const body = mime.split('\r\n\r\n')[1];
  assert.equal(Buffer.from(body.replace(/\r\n/g, ''), 'base64').toString('utf8'), 'Привіт, світ');
});

test('sendEmail: отримує access token за refresh token і викликає Gmail API', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts });
    if (String(url).includes('oauth2')) return new Response(JSON.stringify({ access_token: 'AT', expires_in: 3600 }), { status: 200 });
    return new Response('{}', { status: 200 });
  };
  try {
    await sendEmail({ to: 'client@example.com', subject: 'Тест', text: 'Лист' });
  } finally { globalThis.fetch = realFetch; }
  assert.equal(calls.length, 2);
  assert.match(calls[0].opts.body.toString(), /grant_type=refresh_token/);
  assert.equal(calls[1].url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
  assert.equal(calls[1].opts.headers.Authorization, 'Bearer AT');
  const raw = JSON.parse(calls[1].opts.body).raw;
  assert.match(Buffer.from(raw, 'base64url').toString(), /To: client@example\.com/);
});

test('buildMime: вкладення формує multipart/mixed із PDF у base64', () => {
  const pdf = Buffer.from('%PDF-1.4 test');
  const mime = buildMime({ from: 'a@x.com', to: 'b@x.com', subject: 'Рахунок', text: 'Див. вкладення',
    attachments: [{ filename: 'invoice-5.pdf', contentType: 'application/pdf', content: pdf }] });
  assert.match(mime, /Content-Type: multipart\/mixed; boundary=/);
  assert.match(mime, /Content-Disposition: attachment; filename="invoice-5\.pdf"/);
  const b64 = mime.split('filename="invoice-5.pdf"')[1].split('\r\n\r\n')[1].split('\r\n--')[0].replace(/\r\n/g, '');
  assert.equal(Buffer.from(b64, 'base64').toString(), '%PDF-1.4 test');
});
