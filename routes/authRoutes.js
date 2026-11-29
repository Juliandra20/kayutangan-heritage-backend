const express = require('express');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const schemas = require('../validators/schemas');
const authController = require('../controllers/authController');
const userController = require('../controllers/userController');

/** /api/auth/* dan /api/users/me* */
module.exports = function authRoutes(limiters) {
  const router = express.Router();

  router.post('/auth/register', limiters.register, validate({ body: schemas.register }), authController.register);
  router.post('/auth/login', limiters.login, validate({ body: schemas.login }), authController.login);
  router.get('/auth/me', authenticate, authController.me);

  router.get('/users/me', authenticate, userController.getMe);
  router.put('/users/me', authenticate, validate({ body: schemas.updateProfil }), userController.updateMe);
  router.put(
    '/users/me/kata-sandi',
    authenticate,
    limiters.login,
    validate({ body: schemas.gantiKataSandi }),
    userController.changePassword,
  );

  return router;
};
