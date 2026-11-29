// Membuat ulang database test terpisah (kayutangan_heritage_test) dari
// baseline schema + seluruh migrasi. Database utama tidak disentuh.
module.exports = async () => {
  require('./setupEnv');
  const mysql = require('mysql2/promise');
  const { env } = require('../config/env');
  const { runMigrations } = require('../scripts/migrate');

  if (!/_test$/.test(env.db.database)) {
    throw new Error(`Menolak menjalankan test pada database non-test: ${env.db.database}`);
  }
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
  });
  await connection.query(`DROP DATABASE IF EXISTS \`${env.db.database}\``);
  await connection.end();
  await runMigrations({ database: env.db.database, baseline: true, createIfMissing: true, log: () => {} });
};
