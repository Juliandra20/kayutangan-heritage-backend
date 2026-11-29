const bcrypt = require('bcrypt');
const AppError = require('../utils/AppError');
const { ok } = require('../utils/response');
const userModel = require('../models/userModel');
const { BCRYPT_ROUNDS } = require('./authController');

// GET /api/users/me
exports.getMe = async (req, res) => {
  const profil = await userModel.findPublicById(req.user.id);
  if (!profil) throw AppError.notFound('Pengguna tidak ditemukan.');
  return ok(res, profil);
};

// PUT /api/users/me  (role & status tidak bisa diubah sendiri)
exports.updateMe = async (req, res) => {
  const data = req.validated.body;
  if (data.email && (await userModel.emailExists(data.email, req.user.id))) {
    throw AppError.conflict('Email sudah dipakai akun lain.');
  }
  await userModel.update(req.user.id, {
    nama_lengkap: data.nama_lengkap,
    email: data.email,
    nomor_telepon: data.nomor_telepon,
    tanggal_lahir: data.tanggal_lahir,
    domisili: data.domisili,
  });
  return ok(res, await userModel.findPublicById(req.user.id), { message: 'Profil berhasil diperbarui.' });
};

// PUT /api/users/me/kata-sandi
exports.changePassword = async (req, res) => {
  const { kata_sandi_lama, kata_sandi_baru } = req.validated.body;
  const hash = await userModel.findPasswordHash(req.user.id);
  if (!hash || !(await bcrypt.compare(kata_sandi_lama, hash))) {
    throw AppError.badRequest('Kata sandi lama salah.', { kata_sandi_lama: 'Kata sandi lama salah.' });
  }
  await userModel.updatePassword(req.user.id, await bcrypt.hash(kata_sandi_baru, BCRYPT_ROUNDS));
  return ok(res, null, { message: 'Kata sandi berhasil diubah.' });
};
