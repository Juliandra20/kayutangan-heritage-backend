// Membuat instance Express tanpa listen agar bisa diuji dengan supertest.
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { env } = require('./config/env');
const { createLimiters } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { UPLOAD_ROOT } = require('./services/uploadService');
const apiRoutes = require('./routes/apiRoutes');
const logger = require('./utils/logger');
const { fail } = require('./utils/response');

function corsOptions() {
  return {
    origin(origin, callback) {
      // Tanpa Origin = aplikasi mobile / server-to-server (mis. route handler Next.js).
      if (!origin) return callback(null, true);
      if (env.corsOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  };
}

function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  // Path lengkap dicatat di awal (req.path berubah relatif saat masuk router).
  const fullPath = req.originalUrl.split('?')[0];
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    // Hanya method, path (tanpa query string), status, durasi.
    logger.info(`${req.method} ${fullPath} ${res.statusCode} ${ms.toFixed(0)}ms`);
  });
  next();
}

function createApp({ rateLimits } = {}) {
  const app = express();
  const limiters = createLimiters(rateLimits);

  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', 1);

  // Gambar upload dipakai lintas origin (web admin & aplikasi mobile).
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors(corsOptions()));
  app.use(requestLogger);
  app.use(
    express.json({
      limit: '100kb',
      // Body mentah dibutuhkan untuk memverifikasi Signature (Digest) webhook DOKU.
      verify: (req, _res, buf) => {
        if (req.originalUrl.startsWith('/api/pembayaran/doku/')) req.rawBody = Buffer.from(buf);
      },
    }),
  );
  app.use(limiters.global);

  app.use(
    '/uploads',
    express.static(path.resolve(UPLOAD_ROOT), { dotfiles: 'deny', index: false, fallthrough: false, maxAge: '7d' }),
  );

  app.get('/health', (_req, res) => res.json({ success: true, message: 'OK', data: { status: 'up' } }));
  app.use('/api', apiRoutes(limiters));

  app.use(notFound);
  // express.static melempar 404 (file tidak ada) / 403 (path traversal, dotfile).
  // Keduanya dibalas 404 agar struktur folder tidak bocor.
  app.use((err, req, res, next) => {
    if (err && err.status >= 400 && err.status < 500 && req.path.startsWith('/uploads')) {
      return fail(res, 404, 'NOT_FOUND', 'File tidak ditemukan.');
    }
    return next(err);
  });
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
