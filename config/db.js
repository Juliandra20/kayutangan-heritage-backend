// Connection pool MySQL/MariaDB berbasis promise.
// Menggantikan koneksi tunggal berbasis callback sebelumnya (yang dibuat dua
// kali di server.js & config/db.js) agar query paralel aman dan bisa di-await.
const mysql = require('mysql2/promise');
const { env } = require('./env');

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  connectionLimit: env.db.connectionLimit,
  waitForConnections: true,
  // DATE dikirim apa adanya (YYYY-MM-DD) agar tidak bergeser zona waktu.
  dateStrings: ['DATE'],
  // DECIMAL (total_harga, koordinat) dikirim sebagai number, bukan string.
  decimalNumbers: true,
});

/** Menjalankan query dan mengembalikan baris hasil. */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/** Menjalankan fungsi di dalam transaksi. */
async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { pool, query, withTransaction };
