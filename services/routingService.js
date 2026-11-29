// Routing mengikuti jaringan jalan (bukan garis lurus).
// Provider:
//   - "geoapify": Geoapify Routing API (butuh GEOAPIFY_API_KEY, disimpan di server)
//   - "osrm"    : OSRM dengan data OpenStreetMap (default: routing.openstreetmap.de,
//                 gratis/tanpa key — untuk trafik tinggi pakai server sendiri).
// Respons dinormalisasi agar Flutter/Web tidak bergantung pada provider.
const { env } = require('../config/env');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const MODES = {
  jalan: { osrm: 'foot', geoapify: 'walk' },
  kendaraan: { osrm: 'car', geoapify: 'drive' },
};

const cache = new Map(); // key -> { value, expires }
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 300;

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
}

function provider() {
  if (env.routing.provider === 'geoapify' || (env.routing.provider === 'auto' && env.routing.geoapifyKey)) {
    if (!env.routing.geoapifyKey) throw new AppError(503, 'ROUTING_UNAVAILABLE', 'Layanan rute belum dikonfigurasi.');
    return 'geoapify';
  }
  return 'osrm';
}

async function fetchJson(url, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.routing.timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': env.routing.userAgent },
      signal: controller.signal,
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, body };
  } catch (error) {
    const reason = error.name === 'AbortError' ? 'timeout' : error.message;
    logger.warn(`Routing provider tidak dapat dihubungi (${reason}).`);
    throw new AppError(503, 'ROUTING_UNAVAILABLE', 'Layanan rute sedang tidak tersedia. Coba lagi nanti.');
  } finally {
    clearTimeout(timer);
  }
}

function notFound() {
  return new AppError(404, 'ROUTE_NOT_FOUND', 'Rute melalui jalan tidak ditemukan untuk titik tersebut.');
}

async function viaOsrm(points, mode, fetchImpl) {
  const base = mode === 'jalan' ? env.routing.osrmFootUrl : env.routing.osrmCarUrl;
  const coords = points.map((p) => `${p.longitude},${p.latitude}`).join(';');
  const url = `${base}/route/v1/${MODES[mode].osrm}/${coords}?overview=full&geometries=geojson&steps=false`;
  const { ok, status, body } = await fetchJson(url, fetchImpl);
  if (body && (body.code === 'NoRoute' || body.code === 'NoSegment')) throw notFound();
  const route = body && body.code === 'Ok' && Array.isArray(body.routes) ? body.routes[0] : null;
  if (!ok || !route || !route.geometry) {
    logger.warn(`OSRM gagal (HTTP ${status}, ${body && body.code}).`);
    throw new AppError(502, 'ROUTING_ERROR', 'Layanan rute mengembalikan respons tidak valid.');
  }
  return {
    jarak_meter: Math.round(route.distance),
    durasi_detik: Math.round(route.duration),
    geometri: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
  };
}

async function viaGeoapify(points, mode, fetchImpl) {
  const waypoints = points.map((p) => `${p.latitude},${p.longitude}`).join('|');
  const url = `${env.routing.geoapifyUrl}?waypoints=${encodeURIComponent(waypoints)}&mode=${MODES[mode].geoapify}&format=geojson&apiKey=${encodeURIComponent(env.routing.geoapifyKey)}`;
  const { ok, status, body } = await fetchJson(url, fetchImpl);
  const feature = body && Array.isArray(body.features) ? body.features[0] : null;
  if (ok && !feature) throw notFound();
  if (!ok || !feature || !feature.geometry) {
    logger.warn(`Geoapify gagal (HTTP ${status}).`); // tanpa URL agar API key tidak tercatat
    if (status === 400) throw notFound();
    throw new AppError(502, 'ROUTING_ERROR', 'Layanan rute mengembalikan respons tidak valid.');
  }
  // Geometri MultiLineString (per segmen antar waypoint) → satu garis [lat, lng].
  const lines = feature.geometry.type === 'MultiLineString' ? feature.geometry.coordinates : [feature.geometry.coordinates];
  const geometri = [];
  for (const line of lines) for (const [lng, lat] of line) geometri.push([lat, lng]);
  return {
    jarak_meter: Math.round(feature.properties.distance),
    durasi_detik: Math.round(feature.properties.time),
    geometri,
  };
}

/**
 * Menghitung rute melalui jalan untuk 2..25 titik berurutan.
 * @returns {{ mode, jarak_meter, durasi_detik, geometri: [number, number][], sumber }}
 */
async function cariRute(points, mode, { fetchImpl = fetch } = {}) {
  const source = provider();
  const key = `${source}|${mode}|${points.map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`).join(';')}`;
  const cached = cacheGet(key);
  if (cached) return cached;
  const result = source === 'geoapify' ? await viaGeoapify(points, mode, fetchImpl) : await viaOsrm(points, mode, fetchImpl);
  if (result.geometri.length < 2) throw notFound();
  const value = { mode, ...result, sumber: source };
  cacheSet(key, value);
  return value;
}

module.exports = { cariRute, MODES, _clearCache: () => cache.clear() };
