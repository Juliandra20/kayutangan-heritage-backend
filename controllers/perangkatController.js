const { ok } = require('../utils/response');
const perangkatModel = require('../models/perangkatModel');

// POST /api/devices  body: { token, platform }
exports.register = async (req, res) => {
  const { token, platform } = req.validated.body;
  await perangkatModel.upsert(req.user.id, token, platform);
  return ok(res, null, { message: 'Perangkat terdaftar untuk notifikasi.' });
};

// DELETE /api/devices/:token  (dipanggil saat logout)
exports.unregister = async (req, res) => {
  await perangkatModel.removeForUser(req.user.id, req.validated.params.token);
  return ok(res, null, { message: 'Perangkat dihapus dari notifikasi.' });
};
