// Entry point backend utama Kayutangan Heritage.
// Seluruh route, controller, dan konfigurasi ada di app.js / routes / controllers.
const { env, validateEnv } = require('./config/env');

validateEnv();

const { createApp } = require('./app');
const { pool } = require('./config/db');
const tiketService = require('./services/tiketService');
const aiClient = require('./services/aiClient');
const logger = require('./utils/logger');

const MAINTENANCE_INTERVAL_MS = 60 * 1000;

async function start() {
  try {
    await pool.query('SELECT 1');
    logger.info(`Database ${env.db.database} terhubung.`);
  } catch (error) {
    logger.error(`Gagal terhubung ke database ${env.db.database}: ${error.code || error.message}`);
    process.exit(1);
  }

  if (!aiClient.isConfigured()) {
    logger.warn('AI_SERVICE_URL / AI_SERVICE_KEY belum diisi: saran rute memakai fallback statis.');
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info(`Backend berjalan di http://localhost:${env.port} (${env.nodeEnv})`);
  });

  // Batalkan pesanan yang melewati batas bayar & tandai tiket kadaluarsa.
  const timer = setInterval(() => {
    tiketService.perbaruiStatusOtomatis().catch((error) => logger.error('Pemeliharaan tiket gagal', error.message));
  }, MAINTENANCE_INTERVAL_MS);
  timer.unref();

  const shutdown = (signal) => {
    logger.info(`${signal} diterima, menutup server...`);
    clearInterval(timer);
    server.close(() => pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
