import { pool } from '../../config/db.js';

const PUBLIC = 'id, email, name, phone, role, is_active, token_version, created_at';

export const findById = async (id, db = pool) =>
  (await db.query(`SELECT ${PUBLIC} FROM users WHERE id = $1`, [id])).rows[0];

export const findByEmail = async (email, db = pool) =>
  (await db.query('SELECT * FROM users WHERE email = $1', [email])).rows[0];

export const create = async ({ email, passwordHash, name, phone }, db = pool) =>
  (await db.query(
    `INSERT INTO users (email, password_hash, name, phone) VALUES ($1,$2,$3,$4) RETURNING ${PUBLIC}`,
    [email, passwordHash, name, phone])).rows[0];

export const updateProfile = async (id, { name, phone }, db = pool) =>
  (await db.query(`UPDATE users SET name = $2, phone = $3 WHERE id = $1 RETURNING ${PUBLIC}`, [id, name, phone])).rows[0];

export const list = async (db = pool) =>
  (await db.query(
    `SELECT ${PUBLIC},
            COALESCE((SELECT json_agg(json_build_object('id', sp.id, 'name', sp.name) ORDER BY sp.name)
                        FROM mechanic_specializations ms JOIN specializations sp ON sp.id = ms.specialization_id
                       WHERE ms.user_id = users.id), '[]') AS specializations
       FROM users ORDER BY id`)).rows;

export const listSpecializations = async (db = pool) =>
  (await db.query('SELECT id, name FROM specializations ORDER BY name')).rows;

export const setSpecializations = async (userId, ids, db = pool) => {
  await db.query('DELETE FROM mechanic_specializations WHERE user_id = $1', [userId]);
  if (ids.length) {
    await db.query(
      'INSERT INTO mechanic_specializations (user_id, specialization_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING',
      [userId, ids]);
  }
};

export const setRole = async (id, role, db = pool) =>
  (await db.query(`UPDATE users SET role = $2, token_version = token_version + 1 WHERE id = $1 RETURNING ${PUBLIC}`, [id, role])).rows[0];

export const setActive = async (id, active, db = pool) =>
  (await db.query(`UPDATE users SET is_active = $2, token_version = token_version + 1 WHERE id = $1 RETURNING ${PUBLIC}`, [id, active])).rows[0];

export const bumpTokenVersion = (id, db = pool) =>
  db.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [id]);

export const updatePassword = (id, passwordHash, db = pool) =>
  db.query('UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1', [id, passwordHash]);

export const createResetToken = (userId, tokenHash, expiresAt, db = pool) =>
  db.query('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)', [userId, tokenHash, expiresAt]);

export const findValidResetToken = async (tokenHash, db = pool) =>
  (await db.query(
    'SELECT * FROM password_reset_tokens WHERE token_hash = $1 AND used = FALSE AND expires_at > now()', [tokenHash])).rows[0];

export const markResetTokenUsed = (id, db = pool) =>
  db.query('UPDATE password_reset_tokens SET used = TRUE WHERE id = $1', [id]);
