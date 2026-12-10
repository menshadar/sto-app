# AUTOSERVICE PRO — веб-застосунок підтримки роботи СТО

Курсова робота (КПІ ім. Ігоря Сікорського, ФІОТ, кафедра ІПІ). Реалізація за технічним завданням та розділами 1–3 пояснювальної записки.

**Стек:** JavaScript (ES2020+) · Node.js + Express · PostgreSQL · React (Vite) · JWT · Gmail API (Email) · pdfkit (PDF-рахунки).
**Архітектура:** клієнт-серверна (REST API, HTTPS/JSON); backend — багатошарова за доменним принципом `controller → service → repository` (C4 рівень 3): `users`, `booking`, `orders`, `warehouse`.

## Швидкий старт

Потрібно: Node.js ≥ 18 та PostgreSQL ≥ 14 (створіть порожню базу `sto`).

```bash
# 1. Бекенд
cd backend
npm install
cp .env.example .env        # задайте JWT_SECRET і пароль PostgreSQL у DATABASE_URL
npm run db:reset            # створення таблиць
npm run db:seed             # демо-дані: користувачі, послуги, записи, замовлення, склад
npm run dev                 # http://localhost:4000

# 2. Фронтенд (в іншому терміналі)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

### Демо-акаунти (пароль для всіх: `Passw0rd123`)

| Роль | Email | Панель |
|---|---|---|
| Адміністратор | admin@sto.local | `/admin` |
| Майстер: Іван Петренко (двигун, діагностика) | mechanic1@sto.local | `/mechanic` |
| Майстер: Олександр Коваль (ходова, гальмівна система) | mechanic2@sto.local | `/mechanic` |
| Майстер: Андрій Мельник (електрика, діагностика) | mechanic3@sto.local | `/mechanic` |
| Майстер: Максим Бондар (технічне обслуговування, ходова) | mechanic4@sto.local | `/mechanic` |
| Менеджер складу | warehouse@sto.local | `/warehouse` |
| Клієнти | client@sto.local, client2@sto.local, client3@sto.local | `/account` |

Демо-дані містять майбутні записи (без замовлення), скасований і гостьовий записи, замовлення в усіх статусах, запити на склад (очікують / підтверджені / відхилені). Дати рахуються від поточного дня.

**Email (Gmail API).** Без налаштованих `GMAIL_*` у `backend/.env` листи (підтвердження запису, скидання пароля, «авто готове») виводяться в консоль бекенду. Інструкція з налаштування — у `docs/MATERIALS.md`.

## Тести

```bash
cd backend
npm run test:unit    # алгоритм слотів (без БД)
npm run test:fresh   # перестворює БД, наповнює її й запускає всі тести
```

Наскрізний тест проходить увесь процес: реєстрація → запис → конфлікт слотів (6 одночасних запитів) → замовлення → майстер → склад → PDF-рахунок → оплата.

## Структура

```
backend/
  sql/schema.sql              схема БД (12 таблиць, exclusion-constraint проти подвійного бронювання)
  src/utils/slots.js          алгоритм Interval Subtraction
  src/modules/<domain>/       routes (+zod) · controller · service · repository
  src/middleware/             auth (JWT, ролі, ковзна сесія), validate, errorHandler
  src/services/               email (Gmail API), invoice (PDF)
  tests/                      slots.test.js, api.e2e.test.js
frontend/src/pages/           Login, Register, PasswordReset, Services, Booking, Account, Admin, Mechanic, Warehouse
docs/MATERIALS.md             матеріали для розділів 3.3–5 пояснювальної записки
```

## REST-маршрути (`/api`)

| Група | Маршрути |
|---|---|
| auth | `POST /auth/register · login · logout · forgot-password · reset-password` |
| users | `GET/PATCH /users/me` · `GET /users` · `PATCH /users/:id/role · /active` · `PUT /users/:id/specializations` (адмін) |
| services | `GET /services` · `POST/PUT` (адмін) · `GET /specializations` (адмін) |
| bookings | `GET /bookings/slots?serviceId&date` · `POST /bookings` · `GET /bookings/my` · `GET /bookings` (адмін) · `POST /bookings/:id/cancel` |
| orders | `POST /orders` · `GET /orders · assigned · my · mechanics?orderId · :id · :id/invoice` · `PATCH :id/assign · status · work-description` · `POST :id/close` |
| warehouse | `GET/POST /warehouse/parts` · `PUT/DELETE parts/:id` · `POST parts/:id/receive` · `GET/POST /warehouse/requests` · `POST requests/:id/approve · reject` |

Поля відповідей API — `snake_case`, тіл запитів — `camelCase`.
