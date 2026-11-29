// Error terkontrol yang aman ditampilkan ke client. Error lain (bug, SQL)
// selalu dibalas sebagai INTERNAL_ERROR tanpa detail.
class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }

  static badRequest(message, fields) {
    return new AppError(400, 'VALIDATION_ERROR', message, fields);
  }

  static unauthorized(message = 'Sesi tidak valid. Silakan login kembali.') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'Anda tidak memiliki akses ke fitur ini.') {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'Data tidak ditemukan.') {
    return new AppError(404, 'NOT_FOUND', message);
  }

  static conflict(message) {
    return new AppError(409, 'CONFLICT', message);
  }
}

module.exports = AppError;
