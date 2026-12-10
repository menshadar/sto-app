export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

/** Обгортка над fetch: підставляє JWT, оновлює його з заголовка X-New-Token (ковзна сесія). */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Обгортка над fetch: підставляє JWT, оновлює його з заголовка X-New-Token (ковзна сесія). */
export async function api(path, { method = 'GET', body, raw = false } = {}) {
  const token = localStorage.getItem('token');
  const doFetch = () => fetch(`/api${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  // Одна автоматична повторна спроба для безпечних запитів (читання та вхід) при короткочасному збої з'єднання
  const canRetry = method === 'GET' || path === '/auth/login';
  const networkError = () => new ApiError('Сервер недоступний. Спробуйте пізніше.', 0);

  let res;
  try {
    res = await doFetch();
  } catch {
    if (!canRetry) throw networkError();
    await sleep(500);
    try { res = await doFetch(); } catch { throw networkError(); }
  }
  // проксі dev-сервера при обриві з'єднання віддає 5xx без тіла
  if (canRetry && res.status >= 500 && !(await res.clone().json().catch(() => null))) {
    await sleep(500);
    try { res = await doFetch(); } catch { throw networkError(); }
  }

  const fresh = res.headers.get('X-New-Token');
  if (fresh) localStorage.setItem('token', fresh);
  if (raw && res.ok) return res;
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(data?.error || 'Сервер недоступний. Спробуйте пізніше.', res.status, data?.code);
  }
  return data;
}

/** Завантажує PDF-рахунок і відкриває його у новій вкладці. */
export async function openInvoice(orderId) {
  const res = await api(`/orders/${orderId}/invoice`, { raw: true });
  const url = URL.createObjectURL(await res.blob());
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
