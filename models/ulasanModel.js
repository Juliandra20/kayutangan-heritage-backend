const { query } = require('../config/db');

const SELECT_ULASAN = `
  SELECT u.id, u.tempat_id, u.user_id, us.nama_lengkap AS nama_pengguna,
         u.rating, u.komentar, u.created_at, u.updated_at
    FROM ulasan u
    LEFT JOIN users us ON us.id = u.user_id`;

/** Menempelkan array `foto` ke setiap ulasan (satu query untuk semua). */
async function lampirkanFoto(rows) {
  if (rows.length === 0) return rows;
  const ids = rows.map((row) => row.id);
  const foto = await query(
    `SELECT id, ulasan_id, url_foto FROM foto_ulasan
      WHERE ulasan_id IN (${ids.map(() => '?').join(',')}) ORDER BY urutan ASC, id ASC`,
    ids,
  );
  for (const row of rows) {
    row.foto = foto.filter((f) => f.ulasan_id === row.id).map(({ id, url_foto }) => ({ id, url_foto }));
  }
  return rows;
}

async function listByTempat(tempatId, { limit = 50 } = {}) {
  const rows = await query(
    `${SELECT_ULASAN} WHERE u.tempat_id = ? ORDER BY u.created_at DESC, u.id DESC LIMIT ${Number(limit)}`,
    [tempatId],
  );
  return lampirkanFoto(rows);
}

async function ringkasan(tempatId) {
  const [row] = await query(
    'SELECT ROUND(AVG(rating), 1) AS rating_rata, COUNT(*) AS jumlah_ulasan FROM ulasan WHERE tempat_id = ?',
    [tempatId],
  );
  return { rating_rata: row.rating_rata ?? null, jumlah_ulasan: row.jumlah_ulasan };
}

async function create(connection, { tempat_id, user_id, rating, komentar }) {
  const [result] = await connection.execute(
    'INSERT INTO ulasan (tempat_id, user_id, rating, komentar) VALUES (?, ?, ?, ?)',
    [tempat_id, user_id, rating, komentar ?? null],
  );
  return result.insertId;
}

async function update(connection, id, { rating, komentar }) {
  await connection.execute('UPDATE ulasan SET rating = ?, komentar = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
    rating,
    komentar ?? null,
    id,
  ]);
}

async function remove(id) {
  await query('DELETE FROM ulasan WHERE id = ?', [id]);
}

async function addFoto(connection, ulasanId, urls) {
  const [[row]] = await connection.execute(
    'SELECT COALESCE(MAX(urutan), 0) AS terakhir FROM foto_ulasan WHERE ulasan_id = ?',
    [ulasanId],
  );
  for (const [index, url] of urls.entries()) {
    await connection.execute('INSERT INTO foto_ulasan (ulasan_id, url_foto, urutan) VALUES (?, ?, ?)', [
      ulasanId,
      url,
      row.terakhir + index + 1,
    ]);
  }
}

async function listFoto(ulasanId) {
  return query('SELECT id, url_foto FROM foto_ulasan WHERE ulasan_id = ? ORDER BY urutan ASC, id ASC', [ulasanId]);
}

async function removeFoto(connection, ulasanId, fotoIds) {
  if (fotoIds.length === 0) return;
  await connection.execute(
    `DELETE FROM foto_ulasan WHERE ulasan_id = ? AND id IN (${fotoIds.map(() => '?').join(',')})`,
    [ulasanId, ...fotoIds],
  );
}

async function findById(id) {
  const rows = await query(`${SELECT_ULASAN} WHERE u.id = ?`, [id]);
  if (!rows[0]) return null;
  return (await lampirkanFoto(rows))[0];
}

module.exports = { listByTempat, ringkasan, create, update, remove, addFoto, listFoto, removeFoto, findById };
