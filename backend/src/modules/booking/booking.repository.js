import { pool } from '../../config/db.js';

// Каталог послуг
const SERVICE_SELECT = `SELECT s.*, sp.name AS specialization_name
                          FROM services s LEFT JOIN specializations sp ON sp.id = s.specialization_id`;

export const listServices = async (db = pool) =>
  (await db.query(`${SERVICE_SELECT} WHERE s.is_active ORDER BY s.id`)).rows;

export const findService = async (id, db = pool) =>
  (await db.query(`${SERVICE_SELECT} WHERE s.id = $1`, [id])).rows[0];

export const createService = async ({ name, description, price, durationMin, specializationId }, db = pool) =>
  (await db.query(
    'INSERT INTO services (name, description, price, duration_min, specialization_id) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [name, description, price, durationMin, specializationId ?? null])).rows[0];

export const updateService = async (id, { name, description, price, durationMin, specializationId, isActive }, db = pool) =>
  (await db.query(
    `UPDATE services SET name=$2, description=$3, price=$4, duration_min=$5, specialization_id=$6, is_active=$7
      WHERE id=$1 RETURNING *`,
    [id, name, description, price, durationMin, specializationId ?? null, isActive])).rows[0];

// Пости та зайнятість
export const listBays = async (db = pool) => (await db.query('SELECT id, name FROM bays ORDER BY id')).rows;

/** Зайняті інтервали (у хвилинах від початку доби) активних записів на дату. */
export const busyByDate = async (date, db = pool) =>
  (await db.query(
    `SELECT bay_id,
            (EXTRACT(HOUR FROM start_time) * 60 + EXTRACT(MINUTE FROM start_time))::int AS start_min,
            (EXTRACT(HOUR FROM end_time)   * 60 + EXTRACT(MINUTE FROM end_time))::int   AS end_min
       FROM bookings
      WHERE status <> 'cancelled' AND start_time::date = $1::date`, [date])).rows;

// Записи
const SELECT = `
  SELECT b.*, s.name AS service_name, s.price AS service_price, s.duration_min, ba.name AS bay_name, o.id AS order_id
    FROM bookings b
    JOIN services s ON s.id = b.service_id
    JOIN bays ba ON ba.id = b.bay_id
    LEFT JOIN orders o ON o.booking_id = b.id`;

export const insert = async (d, db = pool) => {
  const { rows } = await db.query(
    `INSERT INTO bookings (client_id, service_id, bay_id, start_time, end_time, contact_name, contact_phone,
                           contact_email, car_model, license_plate, vin, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [d.clientId, d.serviceId, d.bayId, d.start, d.end, d.contactName, d.contactPhone,
      d.contactEmail, d.carModel, d.licensePlate, d.vin, d.notes]);
  return findById(rows[0].id, db);
};

export const findById = async (id, db = pool) =>
  (await db.query(`${SELECT} WHERE b.id = $1`, [id])).rows[0];

export const listByClient = async (clientId, db = pool) =>
  (await db.query(`${SELECT} WHERE b.client_id = $1 ORDER BY b.start_time DESC`, [clientId])).rows;

export async function listAll({ status, limit, offset }, db = pool) {
  const where = status ? 'WHERE b.status = $1' : '';
  const params = status ? [status] : [];
  const total = (await db.query(`SELECT COUNT(*)::int AS n FROM bookings b ${where}`, params)).rows[0].n;
  const items = (await db.query(
    `${SELECT} ${where} ORDER BY b.start_time DESC LIMIT ${limit} OFFSET ${offset}`, params)).rows;
  return { items, total };
}

export const setStatus = async (id, status, db = pool) =>
  (await db.query('UPDATE bookings SET status = $2 WHERE id = $1 RETURNING id', [id, status])).rowCount;
