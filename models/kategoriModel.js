const { query } = require('../config/db');

async function list({ includeNonaktif = false } = {}) {
  const statusFilter = includeNonaktif ? '' : "AND t.status = 'Aktif'";
  return query(
    `SELECT k.id, k.nama_kategori, k.icon_kategori, k.deskripsi,
            COUNT(t.id) AS jumlah_tempat
       FROM kategori_tempat k
       LEFT JOIN tempat_wisata t ON t.kategori_id = k.id ${statusFilter}
      GROUP BY k.id
      ORDER BY k.nama_kategori ASC`,
  );
}

async function findById(id) {
  const rows = await query(
    'SELECT id, nama_kategori, icon_kategori, deskripsi FROM kategori_tempat WHERE id = ?',
    [id],
  );
  return rows[0] || null;
}

async function nameExists(nama, exceptId = 0) {
  const rows = await query(
    'SELECT id FROM kategori_tempat WHERE LOWER(nama_kategori) = LOWER(?) AND id <> ? LIMIT 1',
    [nama, exceptId],
  );
  return rows.length > 0;
}

async function create({ nama_kategori, icon_kategori = null, deskripsi = null }) {
  const result = await query(
    'INSERT INTO kategori_tempat (nama_kategori, icon_kategori, deskripsi) VALUES (?, ?, ?)',
    [nama_kategori, icon_kategori ?? null, deskripsi ?? null],
  );
  return result.insertId;
}

async function update(id, { nama_kategori, icon_kategori = null, deskripsi = null }) {
  await query('UPDATE kategori_tempat SET nama_kategori = ?, icon_kategori = ?, deskripsi = ? WHERE id = ?', [
    nama_kategori,
    icon_kategori ?? null,
    deskripsi ?? null,
    id,
  ]);
}

async function countUsage(id) {
  const [row] = await query(
    `SELECT (SELECT COUNT(*) FROM tempat_wisata WHERE kategori_id = ?) AS tempat,
            (SELECT COUNT(*) FROM rute WHERE kategori_id = ?) AS rute`,
    [id, id],
  );
  return row;
}

async function remove(id) {
  await query('DELETE FROM kategori_tempat WHERE id = ?', [id]);
}

module.exports = { list, findById, nameExists, create, update, countUsage, remove };
