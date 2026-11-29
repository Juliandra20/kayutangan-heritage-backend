// Fitur AI. Pemrosesan Gemini dilakukan oleh AI Service terpisah (backend-ai);
// backend utama hanya menyiapkan konteks dari database lalu meneruskannya.
const { ok } = require('../utils/response');
const tempatModel = require('../models/tempatModel');
const aiTemplateModel = require('../models/aiTemplateModel');
const aiClient = require('../services/aiClient');
const rekomendasiService = require('../services/rekomendasiService');

const DEFAULT_SPOT = ['Jembatan & Kanal Kayutangan', 'Rumah Kolonial 1870', 'Kopi Lonceng', 'Calathea Garden Kafe'];

// POST /api/ai/gemini-route  body: { nama_tempat?, kategori?, jarak? }
exports.generateSaranRute = async (req, res) => {
  const { nama_tempat, kategori, jarak } = req.validated.body;
  let daftarTempat = await tempatModel.listNamaAktif(15).catch(() => []);
  if (daftarTempat.length === 0) daftarTempat = DEFAULT_SPOT;

  const hasil = await aiClient.mintaSaranRute({
    nama_tempat: nama_tempat || undefined,
    kategori: kategori || undefined,
    jarak: jarak || undefined,
    daftar_tempat: daftarTempat,
  });
  const tujuan = nama_tempat || 'Jembatan dan Kanal Kayutangan';
  return ok(
    res,
    { nama_tempat_tujuan: tujuan, saran_langkah: hasil.saran_langkah, sumber: hasil.sumber },
    { legacy: { nama_tempat_tujuan: tujuan, saran_langkah: hasil.saran_langkah } },
  );
};

// POST /api/ai/rekomendasi-terdekat  body: { latitude, longitude, radius?, kategori_id?, preferensi? }
// Koordinat hanya dipakai di request ini (tidak disimpan, tidak dicatat).
exports.rekomendasiTerdekat = async (req, res) => {
  const hasil = await rekomendasiService.rekomendasikan(req.validated.body);
  return ok(res, hasil, { message: hasil.pesan });
};

// GET /api/ai-template  (alias: GET /api/ai/templates)
exports.listTemplates = async (_req, res) => {
  const rows = await aiTemplateModel.list();
  return ok(res, rows);
};
