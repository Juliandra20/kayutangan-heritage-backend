// Klien ke AI Service internal (backend-ai). Backend utama TIDAK memanggil
// Gemini secara langsung dan tidak menyimpan API key Gemini.
const { env } = require('../config/env');
const logger = require('../utils/logger');

const DEFAULT_TUJUAN = 'Jembatan & Kanal Kayutangan';

/** Saran statis bila AI Service tidak tersedia agar fitur tetap berguna. */
function fallbackSaran(namaTempat, jarak) {
  const tujuan = namaTempat || DEFAULT_TUJUAN;
  const jarakText = jarak || '50m';
  return [
    `1. ${tujuan} (${jarakText}) - Kunjungi lokasi pilihan Anda ini sebagai titik utama.`,
    '2. Rumah Kolonial 1870 untuk eksplorasi wisata sejarah di dekat rute.',
    '3. Santap sore di Calathea Garden Kafe atau Kopi Lonceng.',
  ].join('\n');
}

function isConfigured() {
  return Boolean(env.ai.serviceUrl && env.ai.serviceKey);
}

/**
 * Meminta saran rute ke AI Service.
 * @returns {{ saran_langkah: string, sumber: 'ai' | 'fallback' }}
 */
async function mintaSaranRute({ nama_tempat, kategori, jarak, daftar_tempat }, { fetchImpl = fetch } = {}) {
  const tujuan = nama_tempat || DEFAULT_TUJUAN;
  if (!isConfigured()) {
    return { saran_langkah: fallbackSaran(tujuan, jarak), sumber: 'fallback' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.ai.timeoutMs);
  try {
    const response = await fetchImpl(`${env.ai.serviceUrl}/v1/route-suggestion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': env.ai.serviceKey },
      body: JSON.stringify({
        nama_tempat: tujuan,
        kategori: kategori || 'Wisata',
        jarak: jarak || '50m',
        daftar_tempat,
      }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    const saran = body && body.success && body.data && body.data.saran_langkah;
    if (!response.ok || typeof saran !== 'string' || saran.trim() === '') {
      const code = body && body.error && body.error.code;
      logger.warn(`AI Service gagal (HTTP ${response.status}${code ? `, ${code}` : ''}); memakai fallback.`);
      return { saran_langkah: fallbackSaran(tujuan, jarak), sumber: 'fallback' };
    }
    return { saran_langkah: saran.trim(), sumber: 'ai' };
  } catch (error) {
    const reason = error.name === 'AbortError' ? 'timeout' : error.message;
    logger.warn(`AI Service tidak dapat dihubungi (${reason}); memakai fallback.`);
    return { saran_langkah: fallbackSaran(tujuan, jarak), sumber: 'fallback' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Meminta AI memilih & memberi alasan dari kandidat tempat (sudah difilter
 * & berjarak dari server). Tidak pernah melempar: gagal → sumber 'fallback'.
 * @returns {{ sumber: 'ai' | 'fallback', rekomendasi: Array<{ tempat_id: number, alasan: string }> }}
 */
async function mintaRekomendasiTerdekat({ kandidat, preferensi }, { fetchImpl = fetch } = {}) {
  if (!isConfigured()) return { sumber: 'fallback', rekomendasi: [] };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.ai.timeoutMs);
  try {
    const response = await fetchImpl(`${env.ai.serviceUrl}/v1/nearby-recommendation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': env.ai.serviceKey },
      body: JSON.stringify({ kandidat, preferensi }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    const items = body && body.success && body.data && body.data.rekomendasi;
    if (!response.ok || !Array.isArray(items)) {
      const code = body && body.error && body.error.code;
      logger.warn(`AI Service rekomendasi gagal (HTTP ${response.status}${code ? `, ${code}` : ''}); memakai fallback.`);
      return { sumber: 'fallback', rekomendasi: [] };
    }
    return {
      sumber: 'ai',
      rekomendasi: items
        .filter((item) => item && Number.isInteger(Number(item.tempat_id)))
        .map((item) => ({ tempat_id: Number(item.tempat_id), alasan: String(item.alasan || '') })),
    };
  } catch (error) {
    const reason = error.name === 'AbortError' ? 'timeout' : error.message;
    logger.warn(`AI Service rekomendasi tidak dapat dihubungi (${reason}); memakai fallback.`);
    return { sumber: 'fallback', rekomendasi: [] };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { mintaSaranRute, mintaRekomendasiTerdekat, fallbackSaran, isConfigured };
