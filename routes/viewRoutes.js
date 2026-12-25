/* ============================================================
   LabConnect – Routes Vues HTML (Front patient & Admin)
   ============================================================ */
'use strict';

const express = require('express');
const ViewController = require('../controllers/ViewController');
const { VIEWS_FRONT_DIR } = require('../config/env');
const { wrap } = require('../utils/helpers');

const router = express.Router();

/* Espace administrateur protégé */
router.get(['/admin', '/admin/', '/admin/index.html'], wrap(ViewController.adminDashboard));
router.get('/admin/login.html', ViewController.adminLoginPage);

/* Pages patient (views/front/*.html) */
router.get('/', ViewController.frontHome);
router.use(express.static(VIEWS_FRONT_DIR, { extensions: ['html'] }));

module.exports = router;
