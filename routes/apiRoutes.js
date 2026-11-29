const express = require('express');
const authRoutes = require('./authRoutes');
const publicRoutes = require('./publicRoutes');
const adminRoutes = require('./adminRoutes');

/** Router utama yang dipasang di /api. */
module.exports = function apiRoutes(limiters) {
  const router = express.Router();
  router.use(authRoutes(limiters));
  router.use('/admin', adminRoutes(limiters));
  router.use(publicRoutes(limiters));
  return router;
};
