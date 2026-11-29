// Pencarian lokasi eksternal (jalan, gedung, landmark) via Geoapify Autocomplete.
// API key hanya ada di server. Hasil dibatasi area Malang dan ditandai
// sumber 'eksternal' agar frontend membedakannya dari tempat wisata resmi.
const { env } = require('../config/env');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

// Kotak area Kota Malang & sekitarnya (lon1,lat1,lon2,lat2).
const AREA_MALANG = 'rect:112.55,-8.05,112.72,-7.90';
const PUSAT_KAYUTANGAN = 'proximity:112.6315,-7.9830';
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map();

const tersedia = () => Boolean(env.routing.geoapifyKey);

/**
 * @returns {Promise<{ tersedia: boolean, items: Array<{ nama, alamat, latitude, longitude, sumber }> }>}
 */
async function cari(q, { fetchImpl = fetch, limit = 5 } = {}) {
  if (!tersedia()) return { tersedia: false, items: [] };
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  const url =
    `${env.geocoding.url}?text=${encodeURIComponent(q)}&lang=id&limit=${limit}` +
    `&filter=${encodeURIComponent(AREA_MALANG)}&bias=${encodeURIComponent(PUSAT_KAYUTANGAN)}` +
    `&format=json&apiKey=${encodeURIComponent(env.routing.geoapifyKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.routing.timeoutMs);
  let response;
  try {
    response = await fetchImpl(url, { signal: controller.signal, headers: { 'User-Agent': env.routing.userAgent } });
  } catch (error) {
    logger.warn(`Geocoding tidak dapat dihubungi (${error.name === 'AbortError' ? 'timeout' : 'jaringan'}).`);
    throw new AppError(503, 'GEOCODING_UNAVAILABLE', 'Pencarian lokasi umum sedang tidak tersedia.');
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    logger.warn(`Geocoding gagal (HTTP ${response.status}).`);
    throw new AppError(502, 'GEOCODING_ERROR', 'Pencarian lokasi umum gagal.');
  }
  const body = await response.json().catch(() => null);
  const items = (body && Array.isArray(body.results) ? body.results : [])
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon))
    .map((r) => ({
      nama: r.name || r.address_line1 || r.formatted,
      alamat: r.address_line2 || r.formatted || null,
      latitude: r.lat,
      longitude: r.lon,
      sumber: 'eksternal',
    }));
  const value = { tersedia: true, items };
  cache.set(key, { value, expires: Date.now() + CACHE_MS });
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  return value;
}

module.exports = { cari, tersedia, _clearCache: () => cache.clear() };
