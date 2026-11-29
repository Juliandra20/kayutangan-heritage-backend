// Tiket yang sudah diterbitkan + riwayat scan.
// Tiket baru hanya dibuat oleh sistem setelah pembayaran DOKU terverifikasi
// (lihat pesananService.terapkanStatusPembayaran). Baris lama (sebelum
// migrasi 007) tetap ada sebagai riwayat; pesanan_id-nya NULL.
const { query } = require('../config/db');

const SELECT_TIKET = `
  SELECT t.id, t.user_id, t.pesanan_id, t.kode_tiket, t.nama_pengunjung, t.tanggal_kunjungan, t.waktu_kunjungan,
         t.kategori_pengunjung, t.jumlah_tiket, t.total_harga, t.status_pembayaran, t.status_tiket,
         t.status_penggunaan, t.check_in_pertama, t.qr_token, t.created_at, t.dipakai_pada, t.catatan_admin,
         u.nama_lengkap AS nama_pemesan, u.email AS email_pemesan,
         p.kode_pesanan, p.dibayar_pada, p.total AS total_pesanan,
         b.metode AS metode_pembayaran, b.kanal AS kanal_pembayaran
    FROM tiket t
    LEFT JOIN users u ON u.id = t.user_id
    LEFT JOIN pesanan p ON p.id = t.pesanan_id
    LEFT JOIN pembayaran b ON b.id = (
      SELECT MAX(b2.id) FROM pembayaran b2 WHERE b2.pesanan_id = t.pesanan_id AND b2.status = 'SUCCESS')`;

/** Menerbitkan tiket untuk pesanan (dalam transaksi). UNIQUE(pesanan_id) mencegah tiket ganda. */
async function issue(conn, data) {
  const [result] = await conn.execute(
    `INSERT INTO tiket (user_id, pesanan_id, kode_tiket, nama_pengunjung, tanggal_kunjungan, waktu_kunjungan,
                        kategori_pengunjung, jumlah_tiket, total_harga, status_pembayaran, status_tiket,
                        status_penggunaan, qr_token)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Berhasil', 'Aktif', 'ACTIVE', ?)`,
    [
      data.user_id,
      data.pesanan_id,
      data.kode_tiket,
      data.nama_pengunjung,
      data.tanggal_kunjungan,
      data.waktu_kunjungan,
      data.kategori_pengunjung,
      data.jumlah_tiket,
      data.total_harga,
      data.qr_token,
    ],
  );
  return result.insertId;
}

async function findByPesananId(conn, pesananId) {
  const [rows] = await conn.execute('SELECT id, kode_tiket FROM tiket WHERE pesanan_id = ?', [pesananId]);
  return rows[0] || null;
}

async function findByKode(kode) {
  const rows = await query(`${SELECT_TIKET} WHERE t.kode_tiket = ?`, [kode]);
  return rows[0] || null;
}

async function findByToken(token) {
  const rows = await query(`${SELECT_TIKET} WHERE t.qr_token = ?`, [token]);
  return rows[0] || null;
}

async function listByUser(userId) {
  return query(
    `${SELECT_TIKET} WHERE t.user_id = ? AND t.status_pembayaran = 'Berhasil'
      ORDER BY t.tanggal_kunjungan DESC, t.id DESC LIMIT 200`,
    [userId],
  );
}

/** Pesanan sistem lama yang belum pernah dibayar (riwayat transaksi lama). */
async function listLegacyUnpaidByUser(userId) {
  return query(
    `${SELECT_TIKET} WHERE t.user_id = ? AND t.pesanan_id IS NULL AND t.status_pembayaran <> 'Berhasil'
      ORDER BY t.created_at DESC LIMIT 100`,
    [userId],
  );
}

/** Tiket lama yang dibayar tetapi belum punya QR token -> diberi token acak. */
async function setQrTokenIfMissing(id, token) {
  const result = await query('UPDATE tiket SET qr_token = ? WHERE id = ? AND qr_token IS NULL', [token, id]);
  return result.affectedRows === 1;
}

/**
 * Pemeliharaan status: tiket ACTIVE yang tanggal kunjungannya sudah lewat
 * (kalender WIB) -> EXPIRED; pesanan lama "Menunggu" yang lewat batas bayar -> Batal.
 */
async function expireOverdue(hariIni, batasBayarMenit) {
  await query(
    `UPDATE tiket SET status_penggunaan = 'EXPIRED', status_tiket = 'Kadaluarsa'
      WHERE status_penggunaan = 'ACTIVE' AND tanggal_kunjungan < ?`,
    [hariIni],
  );
  await query(
    `UPDATE tiket SET status_pembayaran = 'Batal'
      WHERE pesanan_id IS NULL AND status_pembayaran = 'Menunggu' AND created_at < (NOW() - INTERVAL ? MINUTE)`,
    [batasBayarMenit],
  );
}

/** Tiket sistem lama (tanpa pesanan) yang sudah dibayar & masih berlaku di tanggal tsb. */
async function hasPaidTicketOn(userId, tanggal) {
  const rows = await query(
    `SELECT id FROM tiket
      WHERE user_id = ? AND pesanan_id IS NULL AND status_pembayaran = 'Berhasil'
        AND COALESCE(status_penggunaan, 'ACTIVE') IN ('ACTIVE', 'CHECKED_IN') AND tanggal_kunjungan = ?
      LIMIT 1`,
    [userId, tanggal],
  );
  return rows.length > 0;
}

/** Tiket dibayar terdekat setelah hari ini (untuk info akses peta). */
async function nextValidTicket(userId, hariIni) {
  const rows = await query(
    `SELECT kode_tiket, DATE_FORMAT(tanggal_kunjungan, '%Y-%m-%d') AS tanggal_kunjungan FROM tiket
      WHERE user_id = ? AND status_pembayaran = 'Berhasil'
        AND status_penggunaan = 'ACTIVE' AND tanggal_kunjungan > ?
      ORDER BY tanggal_kunjungan ASC LIMIT 1`,
    [userId, hariIni],
  );
  return rows[0] || null;
}

async function hasAccessToday(userId, hariIni) {
  const rows = await query(
    `SELECT kode_tiket FROM tiket
      WHERE user_id = ? AND status_pembayaran = 'Berhasil'
        AND status_penggunaan IN ('ACTIVE', 'CHECKED_IN') AND tanggal_kunjungan = ?
      LIMIT 1`,
    [userId, hariIni],
  );
  return rows[0] ? rows[0].kode_tiket : null;
}

async function listAdmin({ q, status_penggunaan, dari, sampai, page, limit }) {
  const where = [];
  const params = [];
  if (status_penggunaan) {
    where.push('t.status_penggunaan = ?');
    params.push(status_penggunaan);
  }
  if (q) {
    where.push('(t.kode_tiket LIKE ? OR p.kode_pesanan LIKE ? OR t.nama_pengunjung LIKE ? OR u.nama_lengkap LIKE ? OR u.email LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (dari) {
    where.push('t.tanggal_kunjungan >= ?');
    params.push(dari);
  }
  if (sampai) {
    where.push('t.tanggal_kunjungan <= ?');
    params.push(sampai);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [{ total }] = await query(
    `SELECT COUNT(*) AS total FROM tiket t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN pesanan p ON p.id = t.pesanan_id ${clause}`,
    params,
  );
  const offset = (page - 1) * limit;
  const items = await query(
    `${SELECT_TIKET} ${clause} ORDER BY t.created_at DESC, t.id DESC LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  return { items, total };
}

// ---------------- Scan ----------------

async function lockById(conn, id) {
  const [rows] = await conn.execute(
    'SELECT id, status_pembayaran, status_penggunaan, tanggal_kunjungan, check_in_pertama FROM tiket WHERE id = ? FOR UPDATE',
    [id],
  );
  return rows[0] || null;
}

async function checkIn(conn, id, waktu) {
  await conn.execute(
    `UPDATE tiket SET status_penggunaan = 'CHECKED_IN', status_tiket = 'Sudah Dipakai',
                      check_in_pertama = ?, dipakai_pada = ?
      WHERE id = ? AND status_penggunaan = 'ACTIVE'`,
    [waktu, waktu, id],
  );
}

async function catatScan(conn, { tiketId, adminId, jenis, hasil, tanggal, waktu }) {
  const sql = `INSERT INTO tiket_scan (tiket_id, admin_id, jenis, hasil, tanggal_scan, dipindai_pada) VALUES (?, ?, ?, ?, ?, ?)`;
  const params = [tiketId ?? null, adminId ?? null, jenis, hasil, tanggal, waktu];
  if (conn) await conn.execute(sql, params);
  else await query(sql, params);
}

async function riwayatScan(tiketId, { tanggal } = {}) {
  const params = [tiketId];
  let extra = '';
  if (tanggal) {
    extra = ' AND s.tanggal_scan = ?';
    params.push(tanggal);
  }
  return query(
    `SELECT s.id, s.jenis, s.hasil, s.tanggal_scan, s.dipindai_pada, u.nama_lengkap AS petugas
       FROM tiket_scan s LEFT JOIN users u ON u.id = s.admin_id
      WHERE s.tiket_id = ?${extra}
      ORDER BY s.dipindai_pada DESC, s.id DESC LIMIT 100`,
    params,
  );
}

module.exports = {
  issue,
  findByPesananId,
  findByKode,
  findByToken,
  listByUser,
  listLegacyUnpaidByUser,
  setQrTokenIfMissing,
  expireOverdue,
  hasAccessToday,
  hasPaidTicketOn,
  nextValidTicket,
  listAdmin,
  lockById,
  checkIn,
  catatScan,
  riwayatScan,
};
