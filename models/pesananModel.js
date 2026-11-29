// Pesanan (order), item, percobaan pembayaran (Midtrans / DOKU), dan log webhook.
const { query } = require('../config/db');

const SELECT_PESANAN = `
  SELECT p.id, p.kode_pesanan, p.user_id, p.nama_pemesan, p.tanggal_kunjungan, p.waktu_kunjungan,
         p.subtotal, p.biaya_tambahan, p.total, p.status, p.kunci_harian, p.batas_bayar, p.dibayar_pada, p.created_at,
         u.email AS email_pemesan, u.nomor_telepon AS telepon_pemesan,
         t.kode_tiket
    FROM pesanan p
    LEFT JOIN users u ON u.id = p.user_id
    LEFT JOIN tiket t ON t.pesanan_id = p.id`;

/** Kunci unik "1 pengguna = 1 tiket per tanggal kunjungan" (lihat migrasi 008). */
const kunciHarian = (userId, tanggal) => `${userId}:${tanggal}`;

async function create(conn, data, items) {
  const [result] = await conn.execute(
    `INSERT INTO pesanan (kode_pesanan, user_id, nama_pemesan, tanggal_kunjungan, waktu_kunjungan,
                          subtotal, biaya_tambahan, total, status, kunci_harian, batas_bayar)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'MENUNGGU_PEMBAYARAN', ?, ?)`,
    [
      data.kode_pesanan,
      data.user_id,
      data.nama_pemesan,
      data.tanggal_kunjungan,
      data.waktu_kunjungan,
      data.subtotal,
      data.biaya_tambahan,
      data.total,
      kunciHarian(data.user_id, data.tanggal_kunjungan),
      data.batas_bayar,
    ],
  );
  for (const item of items) {
    await conn.execute(
      `INSERT INTO pesanan_item (pesanan_id, kategori_pengunjung, jumlah, harga_satuan, subtotal) VALUES (?, ?, ?, ?, ?)`,
      [result.insertId, item.kategori_pengunjung, item.jumlah, item.harga_satuan, item.subtotal],
    );
  }
  return result.insertId;
}

async function findByKode(kode) {
  const rows = await query(`${SELECT_PESANAN} WHERE p.kode_pesanan = ?`, [kode]);
  return rows[0] || null;
}

async function findById(id, conn) {
  const sql = `${SELECT_PESANAN} WHERE p.id = ?`;
  if (conn) {
    const [rows] = await conn.execute(sql, [id]);
    return rows[0] || null;
  }
  const rows = await query(sql, [id]);
  return rows[0] || null;
}

/** Pesanan aktif (menunggu bayar / gagal tapi masih bisa dibayar / dibayar) milik pengguna di tanggal tsb. */
async function findAktifByUserTanggal(userId, tanggal) {
  const rows = await query(`${SELECT_PESANAN} WHERE p.kunci_harian = ?`, [kunciHarian(userId, tanggal)]);
  return rows[0] || null;
}

/** Pesanan tidak aktif (kedaluwarsa/dibatalkan) yang masih mungkin dibayar terlambat di gateway. */
async function listBaruTidakAktif(userId, tanggal, sejak) {
  return query(
    `${SELECT_PESANAN} WHERE p.user_id = ? AND p.tanggal_kunjungan = ?
        AND p.status IN ('KEDALUWARSA','DIBATALKAN') AND p.batas_bayar >= ?
        AND EXISTS (SELECT 1 FROM pembayaran b WHERE b.pesanan_id = p.id)
      ORDER BY p.id DESC LIMIT 3`,
    [userId, tanggal, sejak],
  );
}

/**
 * Pasang kembali kunci harian (pesanan kedaluwarsa yang ternyata dibayar).
 * @returns {boolean} false bila tanggal itu sudah dipakai pesanan aktif lain.
 */
async function pasangKunciHarian(conn, pesanan) {
  try {
    await conn.execute('UPDATE pesanan SET kunci_harian = ? WHERE id = ?', [
      kunciHarian(pesanan.user_id, tanggalStr(pesanan.tanggal_kunjungan)),
      pesanan.id,
    ]);
    return true;
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return false;
    throw error;
  }
}

const tanggalStr = (v) => (typeof v === 'string' ? v.slice(0, 10) : v);

async function items(pesananIds) {
  if (pesananIds.length === 0) return [];
  return query(
    `SELECT pesanan_id, kategori_pengunjung, jumlah, harga_satuan, subtotal
       FROM pesanan_item WHERE pesanan_id IN (${pesananIds.map(() => '?').join(',')}) ORDER BY id`,
    pesananIds,
  );
}

async function listByUser(userId) {
  return query(`${SELECT_PESANAN} WHERE p.user_id = ? ORDER BY p.created_at DESC, p.id DESC LIMIT 200`, [userId]);
}

async function listAdmin({ q, status, page, limit }) {
  const where = [];
  const params = [];
  if (status) {
    where.push('p.status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(p.kode_pesanan LIKE ? OR t.kode_tiket LIKE ? OR p.nama_pemesan LIKE ? OR u.email LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [{ total }] = await query(
    `SELECT COUNT(*) AS total FROM pesanan p LEFT JOIN users u ON u.id = p.user_id LEFT JOIN tiket t ON t.pesanan_id = p.id ${clause}`,
    params,
  );
  const offset = (page - 1) * limit;
  const rows = await query(`${SELECT_PESANAN} ${clause} ORDER BY p.created_at DESC, p.id DESC LIMIT ${limit} OFFSET ${offset}`, params);
  return { items: rows, total };
}

/** Pesanan yang lewat batas bayar tanpa pembayaran sukses -> KEDALUWARSA. */
async function expireOverdue(sekarang) {
  await query(
    `UPDATE pembayaran b JOIN pesanan p ON p.id = b.pesanan_id
        SET b.status = 'EXPIRED'
      WHERE b.status = 'PENDING' AND (b.kedaluwarsa_pada < ? OR (p.status IN ('MENUNGGU_PEMBAYARAN','GAGAL') AND p.batas_bayar < ?))`,
    [sekarang, sekarang],
  );
  await query(
    `UPDATE pesanan SET status = 'KEDALUWARSA', kunci_harian = NULL
      WHERE status IN ('MENUNGGU_PEMBAYARAN','GAGAL') AND batas_bayar < ?`,
    [sekarang],
  );
}

async function cancel(id, userId) {
  const result = await query(
    `UPDATE pesanan SET status = 'DIBATALKAN', kunci_harian = NULL
      WHERE id = ? AND user_id = ? AND status IN ('MENUNGGU_PEMBAYARAN','GAGAL')`,
    [id, userId],
  );
  if (result.affectedRows === 1) {
    await query(`UPDATE pembayaran SET status = 'CANCELLED' WHERE pesanan_id = ? AND status = 'PENDING'`, [id]);
  }
  return result.affectedRows === 1;
}

async function lockById(conn, id) {
  const [rows] = await conn.execute('SELECT * FROM pesanan WHERE id = ? FOR UPDATE', [id]);
  return rows[0] || null;
}

async function setStatus(conn, id, status, { dibayarPada } = {}) {
  // Pesanan yang tidak aktif lagi melepas kunci harian (boleh pesan ulang).
  const lepas = ['KEDALUWARSA', 'DIBATALKAN'].includes(status);
  await conn.execute(
    `UPDATE pesanan SET status = ?, dibayar_pada = COALESCE(?, dibayar_pada)${lepas ? ', kunci_harian = NULL' : ''} WHERE id = ?`,
    [status, dibayarPada ?? null, id],
  );
}

// ---------------- Pembayaran ----------------

const SELECT_PEMBAYARAN = `SELECT id, pesanan_id, provider, invoice_number, metode, request_id, token_id, payment_url, instruksi,
         jumlah, status, kanal, referensi, kedaluwarsa_pada, dibayar_pada, dicek_pada, created_at
    FROM pembayaran`;

async function countPembayaran(pesananId) {
  const [{ n }] = await query('SELECT COUNT(*) AS n FROM pembayaran WHERE pesanan_id = ?', [pesananId]);
  return n;
}

async function createPembayaran(data) {
  const result = await query(
    `INSERT INTO pembayaran (pesanan_id, provider, invoice_number, metode, request_id, token_id, payment_url, instruksi, jumlah, status, kedaluwarsa_pada)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
    [
      data.pesanan_id,
      data.provider,
      data.invoice_number,
      data.metode,
      data.request_id,
      data.token_id,
      data.payment_url ?? null,
      data.instruksi ? JSON.stringify(data.instruksi) : null,
      data.jumlah,
      data.kedaluwarsa_pada,
    ],
  );
  return result.insertId;
}

/** Percobaan pembayaran lain yang masih PENDING dibatalkan (diganti metode baru). */
async function cancelPendingPembayaran(pesananId, kecualiId) {
  const batal = await query(`${SELECT_PEMBAYARAN} WHERE pesanan_id = ? AND status = 'PENDING' AND id <> ?`, [pesananId, kecualiId]);
  await query(`UPDATE pembayaran SET status = 'CANCELLED' WHERE pesanan_id = ? AND status = 'PENDING' AND id <> ?`, [
    pesananId,
    kecualiId,
  ]);
  return batal;
}

async function pembayaranTerakhir(pesananIds) {
  if (pesananIds.length === 0) return [];
  return query(
    `${SELECT_PEMBAYARAN} WHERE id IN (
        SELECT MAX(id) FROM pembayaran WHERE pesanan_id IN (${pesananIds.map(() => '?').join(',')}) GROUP BY pesanan_id)`,
    pesananIds,
  );
}

/** Pembayaran yang menentukan tampilan: yang SUCCESS bila ada, selain itu yang terbaru. */
async function pembayaranUtama(pesananId) {
  const rows = await query(
    `${SELECT_PEMBAYARAN} WHERE pesanan_id = ? ORDER BY (status = 'SUCCESS') DESC, id DESC LIMIT 1`,
    [pesananId],
  );
  return rows[0] || null;
}

async function pembayaranPending(pesananId) {
  return query(`${SELECT_PEMBAYARAN} WHERE pesanan_id = ? AND status = 'PENDING' ORDER BY id DESC`, [pesananId]);
}

/**
 * Pembayaran yang perlu dicocokkan ke gateway: masih PENDING, atau sudah
 * dianggap kedaluwarsa/dibatalkan di sisi kita dalam 24 jam terakhir (bisa
 * saja tetap dibayar di gateway sesaat sebelum/sesudah batas waktu).
 */
async function pembayaranPerluDicek(pesananId, sejak) {
  return query(
    `${SELECT_PEMBAYARAN} WHERE pesanan_id = ?
        AND (status = 'PENDING' OR (status IN ('EXPIRED','CANCELLED') AND kedaluwarsa_pada >= ?))
      ORDER BY id DESC LIMIT 5`,
    [pesananId, sejak],
  );
}

async function findPembayaranByInvoice(invoice) {
  const rows = await query(`${SELECT_PEMBAYARAN} WHERE invoice_number = ?`, [invoice]);
  return rows[0] || null;
}

async function lockPembayaran(conn, id) {
  const [rows] = await conn.execute(`${SELECT_PEMBAYARAN} WHERE id = ? FOR UPDATE`, [id]);
  return rows[0] || null;
}

async function updatePembayaran(conn, id, { status, kanal, referensi, dibayarPada }) {
  await conn.execute(
    `UPDATE pembayaran SET status = ?, kanal = COALESCE(?, kanal), referensi = COALESCE(?, referensi),
                           dibayar_pada = COALESCE(?, dibayar_pada)
      WHERE id = ?`,
    [status, kanal ?? null, referensi ?? null, dibayarPada ?? null, id],
  );
}

async function tandaiDicek(id, waktu) {
  await query('UPDATE pembayaran SET dicek_pada = ? WHERE id = ?', [waktu, id]);
}

// ---------------- Webhook ----------------

/** @returns {number|null} id event, atau null bila Request-Id sudah pernah diproses. */
async function catatWebhook({ provider = 'DOKU', requestId, requestIdDiterima, invoice, status, signatureValid, hasil, payload }) {
  try {
    const result = await query(
      `INSERT INTO pembayaran_webhook (provider, request_id, request_id_diterima, invoice_number, status_transaksi, signature_valid, hasil, payload)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [provider, requestId, requestIdDiterima, invoice, status, signatureValid ? 1 : 0, hasil, payload],
    );
    return result.insertId;
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return null;
    throw error;
  }
}

async function setHasilWebhook(id, hasil) {
  await query('UPDATE pembayaran_webhook SET hasil = ? WHERE id = ?', [hasil, id]);
}

module.exports = {
  kunciHarian,
  create,
  findAktifByUserTanggal,
  listBaruTidakAktif,
  pasangKunciHarian,
  findByKode,
  findById,
  items,
  listByUser,
  listAdmin,
  expireOverdue,
  cancel,
  lockById,
  setStatus,
  countPembayaran,
  createPembayaran,
  cancelPendingPembayaran,
  pembayaranTerakhir,
  pembayaranUtama,
  pembayaranPending,
  pembayaranPerluDicek,
  findPembayaranByInvoice,
  lockPembayaran,
  updatePembayaran,
  tandaiDicek,
  catatWebhook,
  setHasilWebhook,
};
