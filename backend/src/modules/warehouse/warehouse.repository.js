import { pool } from '../../config/db.js';

export const listParts = async (db = pool) =>
  (await db.query(
    `SELECT *, (quantity <= min_quantity) AS is_low FROM parts WHERE is_active ORDER BY name`)).rows;

export const findPart = async (id, db = pool) =>
  (await db.query('SELECT * FROM parts WHERE id = $1 AND is_active', [id])).rows[0];

export const lockPart = async (id, db) =>
  (await db.query('SELECT * FROM parts WHERE id = $1 FOR UPDATE', [id])).rows[0];

export const insertPart = async ({ name, quantity, price, minQuantity }, db = pool) =>
  (await db.query(
    'INSERT INTO parts (name, quantity, price, min_quantity) VALUES ($1,$2,$3,$4) RETURNING *',
    [name, quantity, price, minQuantity])).rows[0];

export const updatePart = async (id, { name, price, minQuantity }, db = pool) =>
  (await db.query(
    'UPDATE parts SET name=$2, price=$3, min_quantity=$4 WHERE id=$1 AND is_active RETURNING *',
    [id, name, price, minQuantity])).rows[0];

export const deactivatePart = async (id, db = pool) =>
  (await db.query('UPDATE parts SET is_active = FALSE WHERE id = $1 RETURNING id', [id])).rowCount;

export const addQuantity = (id, qty, db = pool) =>
  db.query('UPDATE parts SET quantity = quantity + $2 WHERE id = $1', [id, qty]);

export const subtractQuantity = (id, qty, db = pool) =>
  db.query('UPDATE parts SET quantity = quantity - $2 WHERE id = $1', [id, qty]);

export const insertReceipt = (partId, quantity, supplier, userId, db = pool) =>
  db.query('INSERT INTO part_receipts (part_id, quantity, supplier, received_by) VALUES ($1,$2,$3,$4)',
    [partId, quantity, supplier, userId]);

// Запити на запчастини
const REQ_SELECT = `
  SELECT r.id, r.order_id, r.part_id, r.quantity, r.comment, r.status, r.reject_reason, r.created_at, r.processed_at,
         p.name AS part_name, p.quantity AS stock,
         CASE WHEN p.quantity = 0 THEN 'out_of_stock'
              WHEN p.quantity < r.quantity THEN 'low_stock'
              ELSE 'in_stock' END AS availability,
         u.name AS mechanic_name, c.car_model, c.license_plate
    FROM part_requests r
    JOIN parts p ON p.id = r.part_id
    JOIN users u ON u.id = r.mechanic_id
    JOIN orders o ON o.id = r.order_id
    JOIN bookings c ON c.id = o.booking_id`;

export const listRequests = async ({ status }, db = pool) =>
  (await db.query(
    `${REQ_SELECT} ${status ? 'WHERE r.status = $1' : ''} ORDER BY (r.status = 'pending') DESC, r.id DESC`,
    status ? [status] : [])).rows;

export const listRequestsByMechanic = async (mechanicId, db = pool) =>
  (await db.query(`${REQ_SELECT} WHERE r.mechanic_id = $1 ORDER BY r.id DESC`, [mechanicId])).rows;

export const findRequest = async (id, db = pool) =>
  (await db.query(`${REQ_SELECT} WHERE r.id = $1`, [id])).rows[0];

export const lockRequest = async (id, db) =>
  (await db.query('SELECT * FROM part_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];

export const insertRequest = async ({ orderId, partId, mechanicId, quantity, comment }, db = pool) =>
  (await db.query(
    `INSERT INTO part_requests (order_id, part_id, mechanic_id, quantity, comment)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`, [orderId, partId, mechanicId, quantity, comment])).rows[0].id;

export const resolveRequest = (id, status, userId, reason, db = pool) =>
  db.query(
    'UPDATE part_requests SET status=$2, processed_by=$3, reject_reason=$4, processed_at=now() WHERE id=$1',
    [id, status, userId, reason]);

export const attachPartToOrder = (orderId, partId, requestId, quantity, unitPrice, db = pool) =>
  db.query(
    'INSERT INTO order_parts (order_id, part_id, request_id, quantity, unit_price) VALUES ($1,$2,$3,$4,$5)',
    [orderId, partId, requestId, quantity, unitPrice]);

export const pauseOrderForParts = (orderId, db = pool) =>
  db.query(`UPDATE orders SET status = 'waiting_parts' WHERE id = $1 AND status IN ('diagnostics','in_progress')`, [orderId]);

/** Журнал надходжень запчастин */
export async function listReceipts({ partId, limit, offset }, db = pool) {
  const where = partId ? 'WHERE r.part_id = $1' : '';
  const params = partId ? [partId] : [];
  const total = (await db.query(`SELECT COUNT(*)::int AS n FROM part_receipts r ${where}`, params)).rows[0].n;
  const items = (await db.query(
    `SELECT r.id, r.part_id, r.quantity, r.supplier, r.received_at, p.name AS part_name, u.name AS received_by_name
       FROM part_receipts r
       JOIN parts p ON p.id = r.part_id
       LEFT JOIN users u ON u.id = r.received_by
       ${where}
      ORDER BY r.received_at DESC, r.id DESC LIMIT ${limit} OFFSET ${offset}`, params)).rows;
  return { items, total };
}
