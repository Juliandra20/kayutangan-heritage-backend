const bcrypt = require('bcrypt');
const request = require('supertest');
const { query, pool } = require('../config/db');
const { createApp } = require('../app');

const PASSWORD = 'Rahasia123';
let passwordHash;

const TABLES = [
  'perangkat_fcm',
  'rute_tempat',
  'rute',
  'foto_ulasan',
  'ulasan',
  'jam_operasional_tempat',
  'jadwal_khusus_tempat',
  'foto_tempat',
  'titik_rute',
  'tiket_scan',
  'pembayaran_webhook',
  'pembayaran',
  'pesanan_item',
  'tiket',
  'pesanan',
  'tempat_wisata',
  'kategori_tempat',
  'ai_prompt_templates',
  'users',
];

async function resetDatabase() {
  // FOREIGN_KEY_CHECKS berlaku per koneksi: gunakan satu koneksi yang sama.
  const connection = await pool.getConnection();
  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES) await connection.query(`TRUNCATE TABLE \`${table}\``);
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    connection.release();
  }
}

/** Membuat user langsung di DB (lebih cepat dari endpoint register). */
async function createUser({ email, role = 'pengunjung', status = 'Aktif', nama = 'Pengguna Test', telepon }) {
  passwordHash = passwordHash || (await bcrypt.hash(PASSWORD, 4));
  const result = await query(
    `INSERT INTO users (nama_lengkap, email, nomor_telepon, kata_sandi, role, status_akun)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [nama, email, telepon || `08${String(Date.now()).slice(-9)}`, passwordHash, role, status],
  );
  return result.insertId;
}

async function login(app, identifier, password = PASSWORD) {
  const res = await request(app).post('/api/auth/login').send({ identifier, kata_sandi: password });
  if (res.status !== 200) throw new Error(`Login gagal di test: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.token;
}

function newApp() {
  // Rate limit dinaikkan di test kecuali test khusus rate limit.
  const high = { windowMs: 60 * 1000, limit: 10000 };
  return createApp({ rateLimits: { global: high, login: high, register: high, ai: high, upload: high } });
}

function tanggal(offsetHari = 0) {
  const now = new Date();
  now.setDate(now.getDate() + offsetHari);
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Isolasi antar-skenario test yang memakai pengguna sama: pesanan dari
 * skenario sebelumnya tidak lagi mengunci tanggal (aturan 1 tiket/tanggal).
 * HANYA untuk test.
 */
const lepasKunciHarian = () => query('UPDATE pesanan SET kunci_harian = NULL');

module.exports = { PASSWORD, resetDatabase, createUser, login, newApp, tanggal, request, query, pool, lepasKunciHarian };
