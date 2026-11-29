const { ok } = require('../utils/response');
const routingService = require('../services/routingService');

// GET /api/routing?mode=jalan|kendaraan&titik=lat,lng;lat,lng[;...]
exports.cariRute = async (req, res) => {
  const { mode, titik } = req.validated.query;
  return ok(res, await routingService.cariRute(titik, mode));
};
