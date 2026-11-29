// Penyimpanan gambar upload (foto tempat dari kamera admin, gambar rute).
// File diterima di memori (multer), diverifikasi dari isi biner (magic bytes,
// bukan dari ekstensi/MIME kiriman client), lalu disimpan dengan nama acak.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { env } = require('../config/env');
const AppError = require('../utils/AppError');

const UPLOAD_ROOT = path.resolve(__dirname, '..', env.upload.dir);
const PUBLIC_PREFIX = '/uploads';
// 'rute' dipertahankan agar file gambar rute lama tetap dapat dihapus/dibaca.
const ALLOWED_FOLDERS = new Set(['tempat', 'ulasan', 'rute']);
/** Batas jumlah foto per ulasan & per galeri tempat. */
const MAX_FOTO_ULASAN = 5;
const MAX_FOTO_TEMPAT = 20;

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.upload.maxBytes, files: 1, fields: 10 },
});

/** Middleware multer untuk satu file pada field tertentu. */
const singleImage = (field) => memoryUpload.single(field);

/**
 * Middleware multer untuk beberapa file pada satu field. Request JSON
 * (tanpa multipart) dilewatkan apa adanya agar client lama tetap jalan.
 */
const multiImage = (field, maxFiles) => {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: env.upload.maxBytes, files: maxFiles, fields: 20 },
  }).array(field, maxFiles);
  return (req, res, next) => (req.is('multipart/form-data') ? upload(req, res, next) : next());
};

function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'webp';
  }
  return null;
}

/** Menyimpan file gambar dan mengembalikan URL publik relatif. */
async function saveImage(file, folder) {
  if (!ALLOWED_FOLDERS.has(folder)) throw new Error(`Folder upload tidak dikenal: ${folder}`);
  if (!file) throw AppError.badRequest('File gambar wajib diunggah.', { foto: 'File gambar wajib diunggah.' });
  const ext = detectImageType(file.buffer);
  if (!ext) {
    throw AppError.badRequest('Format gambar harus JPG, PNG, atau WEBP.', {
      foto: 'Format gambar harus JPG, PNG, atau WEBP.',
    });
  }
  const dir = path.join(UPLOAD_ROOT, folder);
  await fs.mkdir(dir, { recursive: true });
  const fileName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}.${ext}`;
  await fs.writeFile(path.join(dir, fileName), file.buffer, { flag: 'wx' });
  return `${PUBLIC_PREFIX}/${folder}/${fileName}`;
}

/** Menghapus file berdasarkan URL publik. Aman terhadap path traversal. */
async function removeImage(publicUrl) {
  if (typeof publicUrl !== 'string' || !publicUrl.startsWith(`${PUBLIC_PREFIX}/`)) return;
  const relative = publicUrl.slice(PUBLIC_PREFIX.length + 1);
  const target = path.resolve(UPLOAD_ROOT, relative);
  if (!target.startsWith(UPLOAD_ROOT + path.sep)) return;
  await fs.rm(target, { force: true });
}

/** Memvalidasi seluruh file dulu (agar tidak ada file tersimpan setengah), lalu menyimpan. */
async function saveImages(files, folder) {
  const list = files || [];
  list.forEach((file, index) => {
    if (!detectImageType(file.buffer)) {
      throw AppError.badRequest(`Foto ke-${index + 1} (${String(file.originalname || '').slice(0, 60)}) harus JPG, PNG, atau WEBP.`, {
        foto: 'Format gambar harus JPG, PNG, atau WEBP.',
      });
    }
  });
  const saved = [];
  try {
    for (const file of list) saved.push(await saveImage(file, folder));
  } catch (error) {
    await Promise.all(saved.map(removeImage));
    throw error;
  }
  return saved;
}

module.exports = {
  singleImage,
  multiImage,
  saveImage,
  saveImages,
  removeImage,
  detectImageType,
  UPLOAD_ROOT,
  PUBLIC_PREFIX,
  MAX_FOTO_ULASAN,
  MAX_FOTO_TEMPAT,
};
