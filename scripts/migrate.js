// Menjalankan migrasi SQL di database/migrations secara berurutan.
// Migrasi yang sudah dijalankan dicatat di tabel `schema_migrations`.
//
//   npm run migrate                 -> database dari .env (DB_NAME)
//   node scripts/migrate.js --status
//   node scripts/migrate.js --baseline   (database baru/kosong: buat tabel awal dulu)
const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { env } = require('../config/env');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'database', 'migrations');
const BASELINE_FILE = path.join(__dirname, '..', 'database', 'schema.sql');

async function connect(database, { createIfMissing = false } = {}) {
  const base = {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  };
  if (createIfMissing) {
    const admin = await mysql.createConnection(base);
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`,
    );
    await admin.end();
  }
  return mysql.createConnection({ ...base, database });
}

async function listMigrationFiles() {
  const files = await fs.readdir(MIGRATIONS_DIR);
  return files.filter((file) => /^\d+_.+\.sql$/.test(file)).sort();
}

async function runMigrations({ database = env.db.database, baseline = false, createIfMissing = false, log = console.log } = {}) {
  const connection = await connect(database, { createIfMissing });
  try {
    if (baseline) {
      await connection.query(await fs.readFile(BASELINE_FILE, 'utf8'));
      log('Baseline schema diterapkan.');
    }
    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         nama VARCHAR(255) NOT NULL PRIMARY KEY,
         dijalankan_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    );
    const [rows] = await connection.query('SELECT nama FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.nama));
    const files = await listMigrationFiles();
    const pending = files.filter((file) => !applied.has(file));
    for (const file of pending) {
      const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      log(`Menjalankan ${file} ...`);
      // DDL MySQL/MariaDB tidak transactional; file ditulis idempoten (IF NOT EXISTS).
      await connection.query(sql);
      await connection.query('INSERT INTO schema_migrations (nama) VALUES (?)', [file]);
    }
    log(pending.length ? `${pending.length} migrasi selesai.` : 'Tidak ada migrasi baru.');
    return pending;
  } finally {
    await connection.end();
  }
}

async function status() {
  const connection = await connect(env.db.database);
  try {
    const [exists] = await connection.query("SHOW TABLES LIKE 'schema_migrations'");
    const applied = new Set();
    if (exists.length) {
      const [rows] = await connection.query('SELECT nama FROM schema_migrations');
      rows.forEach((row) => applied.add(row.nama));
    }
    for (const file of await listMigrationFiles()) {
      console.log(`${applied.has(file) ? '[x]' : '[ ]'} ${file}`);
    }
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const task = args.includes('--status') ? status() : runMigrations({ baseline: args.includes('--baseline') });
  task.catch((error) => {
    console.error(`Migrasi gagal: ${error.code || ''} ${error.message}`);
    process.exit(1);
  });
}

module.exports = { runMigrations };
