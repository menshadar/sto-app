import { env } from '../config/env.js';

/**
 * Відправка листів через зовнішній Email Service — Gmail API (REST, HTTPS, OAuth2).
 * Без налаштованих GMAIL_* листи виводяться в консоль бекенду (режим розробки).
 * Помилка відправки не перериває бізнес-операцію.
 */
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

let cached = { token: '', expiresAt: 0 };

const isConfigured = () => Object.values(env.gmail).every(Boolean);
const clean = (s) => String(s).replace(/[\r\n]+/g, ' ').trim(); // захист від ін'єкції заголовків
const encodeHeader = (s) => `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`;

const b64 = (buf) => Buffer.from(buf).toString('base64').replace(/(.{76})/g, '$1\r\n');

/**
 * Формує MIME-повідомлення для Gmail API.
 * attachments: [{ filename, contentType, content: Buffer }] — тоді листа буде сформовано як multipart/mixed.
 */
export function buildMime({ from, to, subject, text, attachments = [] }) {
  const head = [`From: ${clean(from)}`, `To: ${clean(to)}`, `Subject: ${encodeHeader(clean(subject))}`, 'MIME-Version: 1.0'];
  const textPart = ['Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', b64(text)];
  if (attachments.length === 0) return [...head, ...textPart].join('\r\n');

  const boundary = `sto_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  const parts = [`--${boundary}`, ...textPart];
  for (const a of attachments) {
    const name = clean(a.filename).replace(/"/g, '');
    parts.push(`--${boundary}`,
      `Content-Type: ${a.contentType}; name="${name}"`,
      `Content-Disposition: attachment; filename="${name}"`,
      'Content-Transfer-Encoding: base64', '', b64(a.content));
  }
  parts.push(`--${boundary}--`, '');
  return [...head, `Content-Type: multipart/mixed; boundary="${boundary}"`, '', ...parts].join('\r\n');
}

async function getAccessToken() {
  if (cached.token && Date.now() < cached.expiresAt - 60_000) return cached.token;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.gmail.clientId,
      client_secret: env.gmail.clientSecret,
      refresh_token: env.gmail.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`OAuth: ${res.status} ${await res.text()}`);
  const data = await res.json();
  cached = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

export async function sendEmail({ to, subject, text, attachments = [] }) {
  if (!to) return;
  if (!isConfigured()) {
    const files = attachments.map((a) => `${a.filename} (${Math.round(a.content.length / 1024)} КБ)`).join(', ');
    console.log(`\n[email:dev] To: ${to}\nSubject: ${subject}\n${text}${files ? `\n[вкладення: ${files}]` : ''}\n`);
    return;
  }
  try {
    const raw = Buffer.from(buildMime({ from: `AUTOSERVICE PRO <${env.gmail.sender}>`, to, subject, text, attachments })).toString('base64url');
    const res = await fetch(SEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await getAccessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    });
    if (!res.ok) console.error('Gmail API error:', res.status, await res.text());
  } catch (err) {
    console.error('Gmail API unavailable:', err.message);
  }
}
