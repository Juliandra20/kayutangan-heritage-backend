// Validasi request dengan skema zod. Hasil yang sudah bersih & ter-coerce
// disimpan di `req.validated` (req.query bersifat read-only di Express 5).
const AppError = require('../utils/AppError');

function toFields(issues) {
  const fields = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

function validate(schemas) {
  return (req, _res, next) => {
    const validated = {};
    const fields = {};
    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) validated[part] = result.data;
      else Object.assign(fields, toFields(result.error.issues));
    }
    if (Object.keys(fields).length > 0) {
      const first = Object.values(fields)[0];
      throw AppError.badRequest(first || 'Data yang dikirim tidak valid.', fields);
    }
    // Digabung agar beberapa validate() berurutan (params lalu body) tidak saling menimpa.
    req.validated = { ...(req.validated || {}), ...validated };
    next();
  };
}

module.exports = validate;
