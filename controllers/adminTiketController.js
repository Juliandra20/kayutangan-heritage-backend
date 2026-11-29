// Kelola tiket di dashboard web: daftar tiket, transaksi, detail, scanner QR,
// dan riwayat pemindaian. Tidak ada lagi verifikasi pembayaran manual —
// tiket terbit otomatis setelah pembayaran DOKU diverifikasi backend.
const AppError = require('../utils/AppError');
const { ok } = require('../utils/response');
const tiketModel = require('../models/tiketModel');
const pesananModel = require('../models/pesananModel');
const tiketService = require('../services/tiketService');
const pesananService = require('../services/pesananService');

const paging = (filters, total) => ({
  page: filters.page,
  limit: filters.limit,
  total,
  total_pages: Math.ceil(total / filters.limit),
});

// GET /api/admin/tiket?q=&status_penggunaan=&dari=&sampai=&page=&limit=
exports.list = async (req, res) => {
  await pesananService.perbaruiStatusOtomatis();
  const filters = req.validated.query;
  const { items, total } = await tiketModel.listAdmin(filters);
  return ok(res, {
    items: await Promise.all(items.map((item) => tiketService.toDto(item, { includePemesan: true }))),
    pagination: paging(filters, total),
  });
};

// GET /api/admin/tiket/:kode_tiket — detail + seluruh riwayat scan.
exports.detail = async (req, res) => {
  await pesananService.perbaruiStatusOtomatis();
  const tiket = await tiketModel.findByKode(req.validated.params.kode_tiket);
  if (!tiket) throw AppError.notFound('Tiket tidak ditemukan.');
  const riwayat = await tiketModel.riwayatScan(tiket.id);
  return ok(res, {
    ...(await tiketService.toDto(tiket, { includePemesan: true })),
    riwayat_scan: riwayat.map(tiketService.scanDto),
  });
};

// GET /api/admin/pesanan?q=&status=&page=&limit= — transaksi & status pembayaran.
exports.listPesanan = async (req, res) => {
  await pesananService.perbaruiStatusOtomatis();
  const filters = req.validated.query;
  const { items, total } = await pesananModel.listAdmin(filters);
  const dto = await pesananService.toDtoList(items);
  return ok(res, {
    items: dto.map((d, i) => ({ ...d, email_pemesan: items[i].email_pemesan ?? null })),
    pagination: paging(filters, total),
  });
};

// POST /api/admin/tiket/scan/validasi  body: { qr } — pindai, tampilkan status (tanpa check-in).
exports.validasiScan = async (req, res) => {
  const data = await tiketService.validasiQr(req.validated.body.qr, req.user);
  return ok(res, data, { message: data.label });
};

// POST /api/admin/tiket/scan/konfirmasi  body: { qr } — check-in pertama / re-entry.
exports.konfirmasiScan = async (req, res) => {
  const data = await tiketService.konfirmasiScan(req.validated.body.qr, req.user);
  return ok(res, data, { message: data.label });
};
