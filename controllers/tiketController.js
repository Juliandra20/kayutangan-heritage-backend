// Endpoint pembelian & tiket untuk pengunjung (Flutter).
// Alur: pesanan -> pembayaran (Midtrans / DOKU) -> tiket terbit otomatis
// setelah pembayaran diverifikasi server (webhook / Check Status API gateway).
const AppError = require('../utils/AppError');
const { ok, created } = require('../utils/response');
const { env } = require('../config/env');
const waktu = require('../utils/waktu');
const tiketModel = require('../models/tiketModel');
const pesananModel = require('../models/pesananModel');
const tiketService = require('../services/tiketService');
const pesananService = require('../services/pesananService');
const jadwalKunjungan = require('../services/jadwalKunjunganService');
const paymentGateway = require('../services/paymentGateway');

// GET /api/tiket/harga — harga, jam kunjungan (WIB, jam server), metode bayar. Pembelian 24 jam.
exports.harga = async (_req, res) =>
  ok(res, {
    harga: tiketService.daftarHarga(),
    biaya_tambahan: env.tiket.biayaLayanan,
    batas_bayar_menit: env.tiket.batasBayarMenit,
    maks_tiket_per_pesanan: 1, // 1 pengguna = 1 tiket per tanggal kunjungan
    maks_hari_pemesanan: env.tiket.maksHariPemesanan,
    // Kompatibel dengan aplikasi lama (buka selalu true: pembelian 24 jam).
    jadwal_pembelian: jadwalKunjungan.info(),
    jadwal_kunjungan: {
      zona_waktu: 'Asia/Jakarta',
      senin_jumat: { ...jadwalKunjungan.JADWAL.weekday },
      sabtu_minggu: { ...jadwalKunjungan.JADWAL.weekend },
    },
    penyedia_pembayaran: paymentGateway.aktif().NAMA,
    pembayaran_tersedia: paymentGateway.aktif().isConfigured(),
    metode_pembayaran: paymentGateway.aktif().daftarMetode(),
  });

// POST /api/tiket/beli — membuat PESANAN (belum tiket). user_id dari token.
exports.beliTiket = async (req, res) => {
  const pesanan = await pesananService.buatPesanan(req.user, req.validated.body);
  return created(res, await pesananService.toDto(pesanan), {
    message: `Pesanan dibuat. Selesaikan pembayaran dalam ${env.tiket.batasBayarMenit} menit.`,
  });
};

// GET /api/pesanan/saya — riwayat transaksi (termasuk pesanan sistem lama).
exports.pesananSaya = async (req, res) => {
  await pesananService.perbaruiStatusOtomatis();
  const [rows, legacy] = await Promise.all([
    pesananModel.listByUser(req.user.id),
    tiketModel.listLegacyUnpaidByUser(req.user.id),
  ]);
  const dto = await pesananService.toDtoList(rows);
  const semua = [...dto, ...legacy.map(pesananService.legacyDto)].sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at),
  );
  return ok(res, semua);
};

// GET /api/pesanan/:kode_pesanan — detail (konfirmasi sebelum bayar / bukti).
exports.detailPesanan = async (req, res) => {
  const pesanan = await pesananService.ambilPesananMilik(req.validated.params.kode_pesanan, req.user);
  return ok(res, await pesananService.toDto(pesanan));
};

// POST /api/pesanan/:kode_pesanan/bayar  body: { metode }
exports.bayar = async (req, res) => {
  const pesanan = await pesananService.mulaiBayar(req.validated.params.kode_pesanan, req.user, req.validated.body.metode);
  return ok(res, pesanan, { message: 'Lanjutkan pembayaran di halaman payment gateway.' });
};

// GET /api/pesanan/:kode_pesanan/status — status terverifikasi server.
exports.statusPesanan = async (req, res) => {
  const pesanan = await pesananService.sinkronStatus(req.validated.params.kode_pesanan, req.user);
  const dto = await pesananService.toDto(pesanan);
  let tiket = null;
  if (pesanan.kode_tiket) {
    tiket = await tiketService.toDto(await tiketModel.findByKode(pesanan.kode_tiket), { includeQr: true });
  }
  return ok(res, { ...dto, tiket }, { message: dto.pesan_status });
};

// POST /api/pesanan/:kode_pesanan/batal
exports.batal = async (req, res) => {
  const pesanan = await pesananService.batalkan(req.validated.params.kode_pesanan, req.user);
  return ok(res, await pesananService.toDto(pesanan), { message: 'Pesanan dibatalkan.' });
};

// GET /api/tiket/saya — tiket terbit (aktif, digunakan, kedaluwarsa). QR hanya untuk tiket yang masih berlaku.
exports.tiketSaya = async (req, res) => {
  await pesananService.perbaruiStatusOtomatis();
  const items = await tiketModel.listByUser(req.user.id);
  return ok(res, await Promise.all(items.map((item) => tiketService.toDto(item, { includeQr: true }))));
};

// GET /api/tiket/:kode_tiket
exports.detail = async (req, res) => {
  const tiket = await tiketService.ambilTiketMilik(req.validated.params.kode_tiket, req.user);
  // QR hanya untuk pemilik tiket; admin memvalidasi lewat scanner.
  const milik = tiket.user_id === req.user.id;
  return ok(res, await tiketService.toDto(tiket, { includePemesan: req.user.role === 'admin', includeQr: milik }));
};

// GET /api/tiket/cek-akses  dan  GET /api/tiket/cek-akses/:user_id (lama)
exports.cekAksesPeta = async (req, res) => {
  const requested = req.validated && req.validated.params ? req.validated.params.user_id : req.user.id;
  if (requested !== req.user.id && req.user.role !== 'admin') {
    throw AppError.forbidden();
  }
  await tiketService.perbaruiStatusOtomatis();
  const hariIni = waktu.hariIniWib();
  const kode = await tiketModel.hasAccessToday(requested, hariIni);
  const akses = Boolean(kode);
  // Info tambahan untuk halaman "tiket diperlukan": tiket terdekat yang belum berlaku.
  const berikutnya = akses ? null : await tiketModel.nextValidTicket(requested, hariIni);
  let message = 'Akses peta tersedia.';
  if (!akses) {
    message = berikutnya
      ? `Tiketmu berlaku pada ${berikutnya.tanggal_kunjungan}. Maps dapat dibuka pada tanggal kunjungan.`
      : 'Anda belum memiliki tiket aktif untuk hari ini.';
  }
  return ok(
    res,
    { akses, kode_tiket: kode, tanggal_hari_ini: hariIni, tiket_berikutnya: berikutnya },
    { message, legacy: { akses } },
  );
};
