/* ============================================================
   LabConnect – Routes publiques Laboratoires, Analyses & Créneaux
   ============================================================ */
'use strict';

const express = require('express');
const LabController = require('../controllers/LabController');
const { wrap } = require('../utils/helpers');

const router = express.Router();

router.get('/labs', wrap(LabController.listLabs));
router.get('/labs/:id', wrap(LabController.getLab));
router.get('/labs/:id/slots', wrap(LabController.getLabSlots));

router.get('/analyses', wrap(LabController.listAnalyses));
router.get('/analyses/:id', wrap(LabController.getAnalyse));
router.get('/exams', wrap(LabController.listExams));

module.exports = router;
