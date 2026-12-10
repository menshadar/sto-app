import { pool } from '../../config/db.js';

const SELECT = `
  SELECT o.*, b.start_time, b.client_id, b.contact_name, b.contact_phone, b.contact_email,
         b.car_model, b.license_plate, b.vin, b.notes,
         s.name AS service_name, s.specialization_id, sp.name AS specialization_name, m.name AS mechanic_name,
         (o.labor_price + COALESCE((SELECT SUM(quantity * unit_price) FROM order_parts WHERE order_id = o.id), 0)) AS total
    FROM orders o
    JOIN bookings b ON b.id = o.booking_id
    JOIN services s ON s.id = b.service_id
    LEFT JOIN specializations sp ON sp.id = s.specialization_id
    LEFT JOIN users m ON m.id = o.mechanic_id`;

export const findById = async (id, db = pool) =>
  (await db.query(`${SELECT} WHERE o.id = $1`, [id])).rows[0];

export async function listAll({ limit, offset }, db = pool) {
  const total = (await db.query('SELECT COUNT(*)::int AS n FROM orders')).rows[0].n;
  const items = (await db.query(`${SELECT} ORDER BY o.id DESC LIMIT ${limit} OFFSET ${offset}`)).rows;
  return { items, total };
}

export const listByMechanic = async (mechanicId, db = pool) =>
  (await db.query(`${SELECT} WHERE o.mechanic_id = $1 ORDER BY o.id DESC`, [mechanicId])).rows;

export const listByClient = async (clientId, db = pool) =>
  (await db.query(`${SELECT} WHERE b.client_id = $1 ORDER BY o.id DESC`, [clientId])).rows;

const ACTIVE = "('new','diagnostics','in_progress','waiting_parts')";

/**
 * Майстри зі спеціалізаціями та поточним навантаженням.
 * matches = майстер має спеціалізацію, потрібну для послуги (specId); такі майстри йдуть першими.
 */
export const mechanicsWithLoad = async (specId, db = pool) =>
  (await db.query(
    `SELECT u.id, u.name,
            COALESCE((SELECT json_agg(sp.name ORDER BY sp.name) FROM mechanic_specializations ms
                        JOIN specializations sp ON sp.id = ms.specialization_id WHERE ms.user_id = u.id), '[]') AS specializations,
            (SELECT COUNT(*)::int FROM orders o WHERE o.mechanic_id = u.id AND o.status IN ${ACTIVE}) AS active_orders,
            COALESCE((SELECT json_agg(json_build_object('id', o.id, 'service_name', s.name, 'status', o.status) ORDER BY o.id)
                        FROM orders o JOIN bookings b ON b.id = o.booking_id JOIN services s ON s.id = b.service_id
                       WHERE o.mechanic_id = u.id AND o.status IN ${ACTIVE}), '[]') AS current_orders,
            ($1::int IS NOT NULL AND EXISTS (SELECT 1 FROM mechanic_specializations ms
                       WHERE ms.user_id = u.id AND ms.specialization_id = $1::int)) AS matches
       FROM users u
      WHERE u.role = 'mechanic' AND u.is_active
      ORDER BY matches DESC, active_orders, u.name`, [specId ?? null])).rows;

export const findMechanic = async (id, db = pool) =>
  (await db.query(`SELECT id FROM users WHERE id = $1 AND role = 'mechanic' AND is_active`, [id])).rows[0];

export const lockBooking = async (id, db) =>
  (await db.query(
    `SELECT b.*, s.price AS service_price, EXISTS (SELECT 1 FROM orders WHERE booking_id = b.id) AS has_order
       FROM bookings b JOIN services s ON s.id = b.service_id WHERE b.id = $1 FOR UPDATE OF b`, [id])).rows[0];

export const insert = async ({ bookingId, complaints, laborPrice }, db = pool) =>
  (await db.query(
    'INSERT INTO orders (booking_id, complaints, labor_price) VALUES ($1,$2,$3) RETURNING id',
    [bookingId, complaints, laborPrice])).rows[0].id;

export const setBookingStatus = (bookingId, status, db = pool) =>
  db.query('UPDATE bookings SET status = $2 WHERE id = $1', [bookingId, status]);

export const setMechanic = (id, mechanicId, status, db = pool) =>
  db.query('UPDATE orders SET mechanic_id = $2, status = $3 WHERE id = $1', [id, mechanicId, status]);

export const setStatus = (id, status, db = pool) =>
  db.query('UPDATE orders SET status = $2 WHERE id = $1', [id, status]);

export const setWorkDescription = (id, text, db = pool) =>
  db.query('UPDATE orders SET work_description = $2 WHERE id = $1', [id, text]);

export const markInvoiceIssued = (id, db = pool) =>
  db.query('UPDATE orders SET invoice_issued_at = now() WHERE id = $1', [id]);

export const close = (id, db = pool) =>
  db.query(`UPDATE orders SET status = 'closed', payment_status = 'paid', closed_at = now() WHERE id = $1`, [id]);

export const listParts = async (orderId, db = pool) =>
  (await db.query(
    `SELECT op.id, op.part_id, p.name, op.quantity, op.unit_price
       FROM order_parts op JOIN parts p ON p.id = op.part_id WHERE op.order_id = $1 ORDER BY op.id`, [orderId])).rows;

export const listRequests = async (orderId, db = pool) =>
  (await db.query(
    `SELECT r.id, r.status, r.quantity, r.comment, r.reject_reason, r.created_at, p.name AS part_name
       FROM part_requests r JOIN parts p ON p.id = r.part_id WHERE r.order_id = $1 ORDER BY r.id DESC`, [orderId])).rows;
