const multer = require('multer');
const AppError = require('../utils/AppError');
const { fail } = require('../utils/response');
const logger = require('../utils/logger');

function notFound(req, res) {
  return fail(res, 404, 'NOT_FOUND', 'Endpoint tidak ditemukan.');
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return fail(res, err.status, err.code, err.message, err.fields);
  }

  if (err instanceof multer.MulterError) {
    const { env } = require('../config/env');
    const maxMb = Math.round(env.upload.maxBytes / (1024 * 1024));
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `Ukuran file melebihi batas ${maxMb} MB.`
        : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Jumlah foto melebihi batas.'
          : 'File yang diunggah tidak valid.';
    return fail(res, 400, 'VALIDATION_ERROR', message, err.field ? { [err.field]: message } : undefined);
  }

  // Body JSON rusak / terlalu besar (dari express.json()).
  if (err.type === 'entity.parse.failed') {
    return fail(res, 400, 'VALIDATION_ERROR', 'Format JSON tidak valid.');
  }
  if (err.type === 'entity.too.large') {
    return fail(res, 413, 'VALIDATION_ERROR', 'Ukuran data terlalu besar.');
  }

  if (err.code === 'ER_DUP_ENTRY') {
    return fail(res, 409, 'CONFLICT', 'Data sudah ada.');
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_NO_REFERENCED_ROW') {
    return fail(res, 400, 'VALIDATION_ERROR', 'Data referensi tidak ditemukan.');
  }

  // Detail error hanya ke log server, tidak pernah ke client.
  logger.error(`${req.method} ${req.path} gagal`, err && err.stack ? err.stack : err);
  return fail(res, 500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server.');
}

module.exports = { notFound, errorHandler };
