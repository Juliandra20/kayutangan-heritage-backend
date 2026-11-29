// Firebase Cloud Messaging (server side). Bila service account belum
// dikonfigurasi, pengiriman dilewati tanpa menggagalkan request.
// Payload `data` mengikuti kontrak Flutter (NotificationPayload):
//   { type: 'ticket' | 'payment' | 'place' | 'general', target_id: '<id>' }
const fs = require('node:fs');
const path = require('node:path');
const { env } = require('../config/env');
const logger = require('../utils/logger');
const perangkatModel = require('../models/perangkatModel');

let messaging = null;
let initialized = false;

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

function getMessaging() {
  if (initialized) return messaging;
  initialized = true;
  const accountPath = env.firebase.serviceAccountPath;
  if (!accountPath) {
    logger.info('FCM nonaktif: FIREBASE_SERVICE_ACCOUNT_PATH belum diisi.');
    return null;
  }
  const resolved = path.resolve(__dirname, '..', accountPath);
  if (!fs.existsSync(resolved)) {
    logger.warn('FCM nonaktif: file service account tidak ditemukan.');
    return null;
  }
  try {
    // Dimuat lazy agar server tetap ringan bila FCM tidak dipakai.
    const admin = require('firebase-admin');
    const credential = admin.credential.cert(JSON.parse(fs.readFileSync(resolved, 'utf8')));
    const app = admin.apps.length ? admin.app() : admin.initializeApp({ credential });
    messaging = app.messaging();
    logger.info('FCM aktif.');
  } catch (error) {
    logger.error('Inisialisasi FCM gagal', error.message);
    messaging = null;
  }
  return messaging;
}

/**
 * Kirim notifikasi ke semua perangkat milik user.
 * Tidak pernah melempar error: kegagalan notifikasi tidak boleh membatalkan
 * transaksi bisnis (mis. verifikasi pembayaran).
 */
async function sendToUser(userId, { title, body, type = 'general', targetId }) {
  try {
    const client = getMessaging();
    if (!client || !userId) return { sent: 0, skipped: true };
    const tokens = await perangkatModel.tokensForUser(userId);
    if (tokens.length === 0) return { sent: 0, skipped: false };

    const response = await client.sendEachForMulticast({
      tokens,
      notification: { title, body },
      data: { type, target_id: targetId ? String(targetId) : '' },
      android: { priority: 'high' },
    });
    const invalid = [];
    response.responses.forEach((item, index) => {
      if (!item.success && item.error && INVALID_TOKEN_CODES.has(item.error.code)) invalid.push(tokens[index]);
    });
    await perangkatModel.removeTokens(invalid);
    return { sent: response.successCount, skipped: false };
  } catch (error) {
    logger.error('Pengiriman FCM gagal', error.message);
    return { sent: 0, skipped: false, error: true };
  }
}

module.exports = { sendToUser };
