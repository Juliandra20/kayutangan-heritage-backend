// Dashboard & laporan pendapatan admin.
const { ok } = require('../utils/response');
const laporanModel = require('../models/laporanModel');
const pesananService = require('../services/pesananService');
const waktu = require('../utils/waktu');
const { labelMetode } = require('../services/paymentGateway');

const DEFAULT_PERIODE_HARI = 30;

function periode({ dari, sampai } = {}) {
  const akhir = sampai || waktu.hariIniWib();
  if (dari) return { dari, sampai: akhir };
  const start = new Date(`${akhir}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (DEFAULT_PERIODE_HARI - 1));
  return { dari: start.toISOString().slice(0, 10), sampai: akhir };
}

// GET /api/admin/dashboard/ringkasan?dari=&sampai=
exports.ringkasan = async (req, res) => {
  await pesananService.perbaruiStatusOtomatis();
  const p = periode(req.validated.query);
  const [pendapatan, totals, pendapatanHarian, kunjunganHarian, aktivitas] = await Promise.all([
    laporanModel.ringkasanPendapatan(p.dari, p.sampai),
    laporanModel.totals(),
    laporanModel.pendapatanHarian(p.dari, p.sampai),
    laporanModel.kunjunganHarian(p.dari, p.sampai),
    laporanModel.aktivitasTerbaru(10),
  ]);
  return ok(res, {
    periode: p,
    ...totals,
    ...pendapatan,
    pendapatan_harian: pendapatanHarian,
    kunjungan_harian: kunjunganHarian,
    aktivitas_terbaru: aktivitas,
  });
};

// GET /api/admin/pendapatan?dari=&sampai=
exports.pendapatan = async (req, res) => {
  await pesananService.perbaruiStatusOtomatis();
  const p = periode(req.validated.query);
  const [ringkasan, harian, transaksi] = await Promise.all([
    laporanModel.ringkasanPendapatan(p.dari, p.sampai),
    laporanModel.pendapatanHarian(p.dari, p.sampai),
    laporanModel.transaksi(p.dari, p.sampai),
  ]);
  const rows = transaksi.map((t) => ({
    ...t,
    // Tiket sistem lama dibayar via QRIS statis.
    metode_pembayaran: t.metode_pembayaran ? labelMetode(t.metode_pembayaran) : t.kode_pesanan ? null : 'QRIS',
  }));
  return ok(res, { periode: p, ringkasan, harian, transaksi: rows });
};
