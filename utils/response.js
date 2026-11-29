// Format respons standar untuk seluruh endpoint (dipakai Flutter & Web):
//   sukses: { success: true,  message, data, ...legacy }
//   gagal : { success: false, message, error: { code, fields? } }
//
// `legacy` berisi field lama di level atas (mis. kode_tiket, saran_langkah)
// yang dipertahankan sementara agar client lama tidak rusak saat transisi.

function ok(res, data = null, { message = 'OK', status = 200, legacy } = {}) {
  return res.status(status).json({ success: true, message, data, ...(legacy || {}) });
}

function created(res, data = null, options = {}) {
  return ok(res, data, { status: 201, ...options });
}

function fail(res, status, code, message, fields) {
  const error = { code };
  if (fields && Object.keys(fields).length > 0) error.fields = fields;
  return res.status(status).json({ success: false, message, error });
}

module.exports = { ok, created, fail };
