const { query } = require('../config/db');

// Foto utama: yang ditandai admin; bila belum ada, foto dengan urutan pertama.
const SELECT_TEMPAT = `
  SELECT t.id, t.kategori_id, k.nama_kategori, k.icon_kategori, t.nama_tempat, t.deskripsi,
         t.jam_operasional, t.latitude, t.longitude, t.status, t.created_at,
         (SELECT f.url_foto FROM foto_tempat f WHERE f.tempat_id = t.id
           ORDER BY f.is_utama DESC, f.urutan ASC, f.id ASC LIMIT 1) AS foto_utama,
         (SELECT COUNT(*) FROM foto_tempat f WHERE f.tempat_id = t.id) AS jumlah_foto,
         (SELECT ROUND(AVG(u.rating), 1) FROM ulasan u WHERE u.tempat_id = t.id) AS rating_rata,
         (SELECT COUNT(*) FROM ulasan u WHERE u.tempat_id = t.id) AS jumlah_ulasan
    FROM tempat_wisata t
    LEFT JOIN kategori_tempat k ON k.id = t.kategori_id`;

/** Exec dengan pool (default) atau koneksi transaksi. */
async function exec(connection, sql, params) {
  if (!connection) return query(sql, params);
  const [rows] = await connection.execute(sql, params);
  return rows;
}

async function list({ kategori_id, q, includeNonaktif = false } = {}) {
  const where = [];
  const params = [];
  if (!includeNonaktif) where.push("t.status = 'Aktif'");
  if (kategori_id) {
    where.push('t.kategori_id = ?');
    params.push(kategori_id);
  }
  if (q) {
    // Pencarian berdasarkan nama tempat ATAU nama kategori.
    where.push('(t.nama_tempat LIKE ? OR k.nama_kategori LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  // Hasil yang namanya diawali kata kunci tampil lebih dulu.
  const order = q ? 'ORDER BY (t.nama_tempat LIKE ?) DESC, t.nama_tempat ASC' : 'ORDER BY t.nama_tempat ASC';
  if (q) params.push(`${q}%`);
  return query(`${SELECT_TEMPAT} ${clause} ${order}`, params);
}

/** Tempat aktif berkoordinat (kandidat pencarian terdekat). */
async function listBerkoordinat({ kategori_id } = {}) {
  const params = [];
  let clause = "WHERE t.status = 'Aktif' AND t.latitude IS NOT NULL AND t.longitude IS NOT NULL";
  if (kategori_id) {
    clause += ' AND t.kategori_id = ?';
    params.push(kategori_id);
  }
  return query(`${SELECT_TEMPAT} ${clause}`, params);
}

async function findById(id, { includeNonaktif = false } = {}) {
  const statusFilter = includeNonaktif ? '' : "AND t.status = 'Aktif'";
  const rows = await query(`${SELECT_TEMPAT} WHERE t.id = ? ${statusFilter}`, [id]);
  return rows[0] || null;
}

async function listFoto(tempatId) {
  const rows = await query(
    `SELECT id, url_foto, urutan, is_utama FROM foto_tempat
      WHERE tempat_id = ? ORDER BY is_utama DESC, urutan ASC, id ASC`,
    [tempatId],
  );
  return rows.map((row) => ({ ...row, is_utama: Boolean(row.is_utama) }));
}

async function listNamaAktif(limit = 15) {
  const rows = await query(
    `SELECT nama_tempat FROM tempat_wisata WHERE status = 'Aktif' ORDER BY id ASC LIMIT ${Number(limit)}`,
  );
  return rows.map((row) => row.nama_tempat);
}

async function create(data, connection) {
  const result = await exec(
    connection,
    `INSERT INTO tempat_wisata (kategori_id, nama_tempat, deskripsi, jam_operasional, latitude, longitude, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      data.kategori_id ?? null,
      data.nama_tempat,
      data.deskripsi,
      data.jam_operasional ?? null,
      data.latitude ?? null,
      data.longitude ?? null,
      data.status || 'Aktif',
    ],
  );
  return result.insertId;
}

async function update(id, data, connection) {
  await exec(
    connection,
    `UPDATE tempat_wisata
        SET kategori_id = ?, nama_tempat = ?, deskripsi = ?, jam_operasional = ?,
            latitude = ?, longitude = ?, status = ?
      WHERE id = ?`,
    [
      data.kategori_id ?? null,
      data.nama_tempat,
      data.deskripsi,
      data.jam_operasional ?? null,
      data.latitude ?? null,
      data.longitude ?? null,
      data.status || 'Aktif',
      id,
    ],
  );
}

async function remove(id) {
  await query('DELETE FROM tempat_wisata WHERE id = ?', [id]);
}

/** Menambah foto di akhir galeri; foto pertama otomatis menjadi foto utama. */
async function addFoto(tempatId, url) {
  const [row] = await query(
    'SELECT COALESCE(MAX(urutan), 0) AS terakhir, COUNT(*) AS jumlah FROM foto_tempat WHERE tempat_id = ?',
    [tempatId],
  );
  const result = await query(
    'INSERT INTO foto_tempat (tempat_id, url_foto, urutan, is_utama) VALUES (?, ?, ?, ?)',
    [tempatId, url, row.terakhir + 1, row.jumlah === 0 ? 1 : 0],
  );
  return result.insertId;
}

async function countFoto(tempatId) {
  const [row] = await query('SELECT COUNT(*) AS total FROM foto_tempat WHERE tempat_id = ?', [tempatId]);
  return row.total;
}

async function findFoto(id) {
  const rows = await query('SELECT id, tempat_id, url_foto, urutan, is_utama FROM foto_tempat WHERE id = ?', [id]);
  return rows[0] || null;
}

/** Menghapus foto; bila foto utama yang dihapus, foto berikutnya menjadi utama. */
async function removeFoto(id) {
  const foto = await findFoto(id);
  if (!foto) return;
  await query('DELETE FROM foto_tempat WHERE id = ?', [id]);
  if (foto.is_utama) {
    await query(
      `UPDATE foto_tempat SET is_utama = 1 WHERE tempat_id = ?
        ORDER BY urutan ASC, id ASC LIMIT 1`,
      [foto.tempat_id],
    );
  }
}

/** Mengatur ulang urutan galeri (+ foto utama) dalam satu transaksi. */
async function aturUrutanFoto(connection, tempatId, fotoIds, fotoUtamaId) {
  for (const [index, fotoId] of fotoIds.entries()) {
    await connection.execute('UPDATE foto_tempat SET urutan = ? WHERE id = ? AND tempat_id = ?', [index + 1, fotoId, tempatId]);
  }
  const utama = fotoUtamaId ?? fotoIds[0];
  await connection.execute('UPDATE foto_tempat SET is_utama = (id = ?) WHERE tempat_id = ?', [utama, tempatId]);
}

async function countUlasan(id) {
  const [row] = await query('SELECT COUNT(*) AS total FROM ulasan WHERE tempat_id = ?', [id]);
  return row.total;
}

module.exports = {
  list,
  listBerkoordinat,
  findById,
  listFoto,
  listNamaAktif,
  create,
  update,
  remove,
  addFoto,
  countFoto,
  findFoto,
  removeFoto,
  aturUrutanFoto,
  countUlasan,
};
