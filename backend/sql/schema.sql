-- Схема бази даних веб-застосунку підтримки роботи СТО
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  name          VARCHAR(100) NOT NULL,
  phone         VARCHAR(20)  NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'client'
                CHECK (role IN ('client','administrator','mechanic','warehouse_manager')),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  token_version INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used       BOOLEAN NOT NULL DEFAULT FALSE
);

-- Спеціалізації майстрів (двигун, ходова, електрика, ...)
CREATE TABLE IF NOT EXISTS specializations (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE
);

-- Майстер може мати одну або декілька спеціалізацій
CREATE TABLE IF NOT EXISTS mechanic_specializations (
  user_id           INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  specialization_id INT NOT NULL REFERENCES specializations(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, specialization_id)
);

CREATE TABLE IF NOT EXISTS services (
  id           SERIAL PRIMARY KEY,
  name         VARCHAR(150) NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  price        NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  duration_min INT NOT NULL CHECK (duration_min > 0),
  specialization_id INT REFERENCES specializations(id), -- яка спеціалізація потрібна для виконання послуги
  is_active    BOOLEAN NOT NULL DEFAULT TRUE
);

-- Робочі пости (бокси) СТО: ресурс, який бронюється
CREATE TABLE IF NOT EXISTS bays (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS bookings (
  id            SERIAL PRIMARY KEY,
  client_id     INT REFERENCES users(id),            -- NULL для гостьового запису
  service_id    INT NOT NULL REFERENCES services(id),
  bay_id        INT NOT NULL REFERENCES bays(id),
  start_time    TIMESTAMP NOT NULL,
  end_time      TIMESTAMP NOT NULL,
  status        VARCHAR(15) NOT NULL DEFAULT 'confirmed'
                CHECK (status IN ('confirmed','in_service','completed','cancelled')),
  contact_name  VARCHAR(100) NOT NULL,
  contact_phone VARCHAR(20)  NOT NULL,
  contact_email VARCHAR(255),
  car_model     VARCHAR(100) NOT NULL,
  license_plate VARCHAR(20)  NOT NULL,
  vin           VARCHAR(17),
  notes         TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMP NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  -- Гарантія на рівні БД: на одному посту не може бути двох активних записів, що перетинаються
  CONSTRAINT bookings_no_overlap
    EXCLUDE USING gist (bay_id WITH =, tsrange(start_time, end_time) WITH &&)
    WHERE (status <> 'cancelled')
);
CREATE INDEX IF NOT EXISTS idx_bookings_start ON bookings (start_time);
CREATE INDEX IF NOT EXISTS idx_bookings_client ON bookings (client_id);

CREATE TABLE IF NOT EXISTS orders (
  id               SERIAL PRIMARY KEY,
  booking_id       INT NOT NULL UNIQUE REFERENCES bookings(id),
  mechanic_id      INT REFERENCES users(id),
  status           VARCHAR(15) NOT NULL DEFAULT 'new'
                   CHECK (status IN ('new','diagnostics','in_progress','waiting_parts','done','closed','cancelled')),
  complaints       TEXT NOT NULL DEFAULT '',
  work_description TEXT NOT NULL DEFAULT '',
  labor_price      NUMERIC(10,2) NOT NULL CHECK (labor_price >= 0),
  payment_status   VARCHAR(10) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','paid')),
  invoice_issued_at TIMESTAMP,   -- коли адміністратор сформував рахунок і надіслав його клієнту
  created_at       TIMESTAMP NOT NULL DEFAULT now(),
  closed_at        TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_orders_mechanic ON orders (mechanic_id);

CREATE TABLE IF NOT EXISTS parts (
  id           SERIAL PRIMARY KEY,
  name         VARCHAR(150) NOT NULL,
  quantity     INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  price        NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  min_quantity INT NOT NULL DEFAULT 3 CHECK (min_quantity >= 0),
  is_active    BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS part_requests (
  id            SERIAL PRIMARY KEY,
  order_id      INT NOT NULL REFERENCES orders(id),
  part_id       INT NOT NULL REFERENCES parts(id),
  mechanic_id   INT NOT NULL REFERENCES users(id),
  quantity      INT NOT NULL CHECK (quantity > 0),
  comment       TEXT NOT NULL DEFAULT '',
  status        VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reject_reason TEXT,
  processed_by  INT REFERENCES users(id),
  created_at    TIMESTAMP NOT NULL DEFAULT now(),
  processed_at  TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_requests_status ON part_requests (status);

-- Запчастини, списані зі складу та прив'язані до замовлення (потрапляють у рахунок)
CREATE TABLE IF NOT EXISTS order_parts (
  id         SERIAL PRIMARY KEY,
  order_id   INT NOT NULL REFERENCES orders(id),
  part_id    INT NOT NULL REFERENCES parts(id),
  request_id INT REFERENCES part_requests(id),
  quantity   INT NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0)
);
CREATE INDEX IF NOT EXISTS idx_order_parts_order ON order_parts (order_id);

-- Надходження запчастин 
CREATE TABLE IF NOT EXISTS part_receipts (
  id          SERIAL PRIMARY KEY,
  part_id     INT NOT NULL REFERENCES parts(id),
  quantity    INT NOT NULL CHECK (quantity > 0),
  supplier    VARCHAR(150) NOT NULL DEFAULT '',
  received_by INT REFERENCES users(id),
  received_at TIMESTAMP NOT NULL DEFAULT now()
);
