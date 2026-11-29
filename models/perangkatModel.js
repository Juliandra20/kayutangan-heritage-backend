const { query } = require('../config/db');

/** Daftarkan / pindahkan token FCM ke user yang sedang login. */
async function upsert(userId, token, platform) {
  await query(
    `INSERT INTO perangkat_fcm (user_id, token, platform) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), platform = VALUES(platform), updated_at = NOW()`,
    [userId, token, platform],
  );
}

async function removeForUser(userId, token) {
  const result = await query('DELETE FROM perangkat_fcm WHERE user_id = ? AND token = ?', [userId, token]);
  return result.affectedRows > 0;
}

async function tokensForUser(userId) {
  const rows = await query('SELECT token FROM perangkat_fcm WHERE user_id = ?', [userId]);
  return rows.map((row) => row.token);
}

async function removeTokens(tokens) {
  if (tokens.length === 0) return;
  const placeholders = tokens.map(() => '?').join(', ');
  await query(`DELETE FROM perangkat_fcm WHERE token IN (${placeholders})`, tokens);
}

module.exports = { upsert, removeForUser, tokensForUser, removeTokens };
