/* ============================================================
   LabConnect – Routeur API principal (/api/*)
   ============================================================ */
'use strict';

const express = require('express');
const labRoutes = require('./labRoutes');
const authRoutes = require('./authRoutes');
const appointmentRoutes = require('./appointmentRoutes');
const panierRoutes = require('./panierRoutes');
const adminRoutes = require('./adminRoutes');
const { apiNotFoundHandler } = require('../middlewares/errorHandler');

const router = express.Router();

router.use('/', labRoutes);
router.use('/', authRoutes);
router.use('/', appointmentRoutes);
router.use('/', panierRoutes);
router.use('/admin', adminRoutes);
router.use(apiNotFoundHandler);

module.exports = router;
