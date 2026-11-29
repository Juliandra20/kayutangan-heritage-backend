const { query } = require('../config/db');

// Kolom aman untuk dikirim ke client (tanpa kata_sandi).
const PUBLIC_COLUMNS =
  'id, nama_lengkap, email, nomor_telepon, role, tanggal_lahir, domisili, foto_profil, status_akun, created_at';

async function findAuthById(id) {
  const rows = await query(
    'SELECT id, nama_lengkap, email, nomor_telepon, role, status_akun FROM users WHERE id = ?',
    [id],
  );
  return rows[0] || null;
}

/** Untuk login: termasuk hash kata sandi. */
async function findForLogin(identifier) {
  const byEmail = identifier.includes('@');
  const value = byEmail ? identifier.toLowerCase() : identifier.replace(/[\s-]/g, '');
  const rows = await query(
    `SELECT id, nama_lengkap, email, nomor_telepon, role, status_akun, kata_sandi
       FROM users WHERE ${byEmail ? 'LOWER(email)' : 'nomor_telepon'} = ? LIMIT 2`,
    [value],
  );
  // Nomor telepon tidak unik di schema: tolak login bila ambigu.
  return rows.length === 1 ? rows[0] : null;
}

async function findPasswordHash(id) {
  const rows = await query('SELECT kata_sandi FROM users WHERE id = ?', [id]);
  return rows[0] ? rows[0].kata_sandi : null;
}

async function findPublicById(id) {
  const rows = await query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?`, [id]);
  return rows[0] || null;
}

async function emailExists(email, exceptId = 0) {
  const rows = await query('SELECT id FROM users WHERE LOWER(email) = ? AND id <> ? LIMIT 1', [
    email.toLowerCase(),
    exceptId,
  ]);
  return rows.length > 0;
}

async function create({ nama_lengkap, email, nomor_telepon, kata_sandi_hash, role = 'pengunjung' }) {
  const result = await query(
    `INSERT INTO users (nama_lengkap, email, nomor_telepon, kata_sandi, role)
     VALUES (?, ?, ?, ?, ?)`,
    [nama_lengkap, email, nomor_telepon, kata_sandi_hash, role],
  );
  return result.insertId;
}

const UPDATABLE = ['nama_lengkap', 'email', 'nomor_telepon', 'tanggal_lahir', 'domisili', 'role', 'status_akun'];

async function update(id, fields) {
  const keys = Object.keys(fields).filter((key) => UPDATABLE.includes(key) && fields[key] !== undefined);
  if (keys.length === 0) return;
  const assignments = keys.map((key) => `${key} = ?`).join(', ');
  await query(`UPDATE users SET ${assignments} WHERE id = ?`, [...keys.map((key) => fields[key]), id]);
}

async function updatePassword(id, hash) {
  await query('UPDATE users SET kata_sandi = ? WHERE id = ?', [hash, id]);
}

async function list({ q, role, status_akun, page, limit }) {
  const where = [];
  const params = [];
  if (q) {
    where.push('(nama_lengkap LIKE ? OR email LIKE ? OR nomor_telepon LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (role) {
    where.push('role = ?');
    params.push(role);
  }
  if (status_akun) {
    where.push('status_akun = ?');
    params.push(status_akun);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM users ${clause}`, params);
  const offset = (page - 1) * limit;
  const items = await query(
    `SELECT ${PUBLIC_COLUMNS} FROM users ${clause} ORDER BY created_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  return { items, total };
}

/** Jumlah data terkait yang akan ikut terhapus (FK ON DELETE CASCADE). */
async function countRelations(id) {
  const [row] = await query(
    `SELECT (SELECT COUNT(*) FROM tiket WHERE user_id = ?) AS tiket,
            (SELECT COUNT(*) FROM ulasan WHERE user_id = ?) AS ulasan`,
    [id, id],
  );
  return row;
}

async function remove(id) {
  await query('DELETE FROM users WHERE id = ?', [id]);
}

async function countAdmins() {
  const [row] = await query("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND status_akun = 'Aktif'");
  return row.total;
}

module.exports = {
  findAuthById,
  findForLogin,
  findPasswordHash,
  findPublicById,
  emailExists,
  create,
  update,
  updatePassword,
  list,
  countRelations,
  remove,
  countAdmins,
};
