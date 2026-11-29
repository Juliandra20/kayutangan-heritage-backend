// Webhook payment gateway (tanpa JWT; diverifikasi signature masing-masing).
const { env } = require('../config/env');
const pesananService = require('../services/pesananService');

// POST /api/pembayaran/doku/notifikasi
exports.notifikasiDoku = async (req, res) => {
  const target = env.doku.notificationPath || req.originalUrl.split('?')[0];
  const { status, hasil } = await pesananService.prosesNotifikasi({
    headers: req.headers,
    rawBody: req.rawBody || Buffer.alloc(0),
    target,
  });
  // DOKU hanya membutuhkan HTTP 2xx; isi respons tidak memuat data sensitif.
  return res.status(status).json({ success: status < 300, message: hasil });
};

// POST /api/pembayaran/midtrans/notifikasi
exports.notifikasiMidtrans = async (req, res) => {
  const { status, hasil } = await pesananService.prosesNotifikasiMidtrans(req.body || {});
  // Midtrans hanya membutuhkan HTTP 2xx agar tidak mengirim ulang.
  return res.status(status).json({ success: status < 300, message: hasil });
};
