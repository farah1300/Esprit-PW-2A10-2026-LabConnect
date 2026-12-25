/* ============================================================
   LabConnect – Routes Authentification (Patient & Admin)
   ============================================================ */
'use strict';

const express = require('express');
const AuthController = require('../controllers/AuthController');
const { requireAuth, requireAdmin } = require('../middlewares/auth');
const { wrap } = require('../utils/helpers');

const router = express.Router();

/* Patient & sessions communes */
router.post('/auth/register', wrap(AuthController.register));
router.post('/auth/login', wrap(AuthController.login));
router.post('/auth/logout', AuthController.logout);
router.get('/auth/me', wrap(AuthController.me));
router.patch('/auth/profile', requireAuth, wrap(AuthController.updateProfile));
router.post('/auth/forgot-password', wrap(AuthController.forgotPassword));
router.post('/auth/reset-password', wrap(AuthController.resetPassword));

/* Aliases admin auth */
router.post('/admin/login', wrap(AuthController.adminLogin));
router.post('/admin/logout', AuthController.logout);
router.get('/admin/me', requireAdmin, AuthController.adminMe);

module.exports = router;
