const { query } = require('../config/db');

async function list() {
  return query('SELECT id, pertanyaan, jawaban_saran, target_tempat_id FROM ai_prompt_templates ORDER BY id ASC');
}

module.exports = { list };
