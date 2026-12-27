/* ============================================================
   LabConnect – Routeur API principal (/api/*)
   ============================================================ */
'use strict';

const express = require('express');
const labRoutes = require('./labRoutes');
const authRoutes = require('./authRoutes');
const appointmentRoutes = require('./appointmentRoutes');
const panierRoutes = require('./panierRoutes');
const resultatRoutes = require('./resultatRoutes');
const adminRoutes = require('./adminRoutes');
const { apiNotFoundHandler } = require('../middlewares/errorHandler');

const router = express.Router();

router.use('/', labRoutes);
router.use('/', authRoutes);
router.use('/', appointmentRoutes);
router.use('/', panierRoutes);
router.use('/', resultatRoutes);
router.use('/admin', adminRoutes);
router.use(apiNotFoundHandler);

module.exports = router;
