// Autentikasi JWT + otorisasi berbasis role.
// Identitas pengguna SELALU diambil dari token, bukan dari body/URL.
const AppError = require('../utils/AppError');
const { verifyAccessToken } = require('../services/tokenService');
const userModel = require('../models/userModel');

function readBearerToken(req) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  return scheme && scheme.toLowerCase() === 'bearer' && token ? token.trim() : null;
}

async function resolveUser(token) {
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (_) {
    throw AppError.unauthorized();
  }
  const userId = Number.parseInt(payload.sub, 10);
  if (!Number.isInteger(userId)) throw AppError.unauthorized();

  // Role & status dibaca ulang dari DB agar penonaktifan akun / perubahan
  // role langsung berlaku tanpa menunggu token kedaluwarsa.
  const user = await userModel.findAuthById(userId);
  if (!user) throw AppError.unauthorized();
  if (user.status_akun === 'Nonaktif') {
    throw AppError.forbidden('Akun Anda dinonaktifkan. Hubungi pengelola.');
  }
  return user;
}

/** Wajib login. */
async function authenticate(req, _res, next) {
  const token = readBearerToken(req);
  if (!token) throw AppError.unauthorized('Silakan login terlebih dahulu.');
  req.user = await resolveUser(token);
  next();
}

/** Login opsional: req.user terisi bila token valid, tanpa menolak request. */
async function optionalAuth(req, _res, next) {
  const token = readBearerToken(req);
  if (token) {
    try {
      req.user = await resolveUser(token);
    } catch (_) {
      req.user = undefined;
    }
  }
  next();
}

/** Wajib memiliki salah satu role. Dipasang setelah `authenticate`. */
function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) throw AppError.unauthorized();
    if (!roles.includes(req.user.role)) throw AppError.forbidden();
    next();
  };
}

module.exports = { authenticate, optionalAuth, requireRole };
