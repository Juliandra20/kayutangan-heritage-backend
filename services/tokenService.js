const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

const ALGORITHM = 'HS256';
const ISSUER = 'kayutangan-heritage-api';

function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.jwt.secret, {
    algorithm: ALGORITHM,
    expiresIn: env.jwt.expiresIn,
    issuer: ISSUER,
    subject: String(user.id),
  });
}

/** Melempar error bila token tidak valid / kedaluwarsa. */
function verifyAccessToken(token) {
  return jwt.verify(token, env.jwt.secret, {
    algorithms: [ALGORITHM],
    issuer: ISSUER,
  });
}

/** Masa berlaku token (detik) untuk diinformasikan ke client. */
function accessTokenTtlSeconds(token) {
  const decoded = jwt.decode(token);
  return decoded && decoded.exp && decoded.iat ? decoded.exp - decoded.iat : null;
}

module.exports = { signAccessToken, verifyAccessToken, accessTokenTtlSeconds };
