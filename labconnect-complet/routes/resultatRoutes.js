/* ============================================================
   LabConnect – Routes Résultats (/api/resultats)
   ============================================================ */
'use strict';

const express = require('express');
const ResultatController = require('../controllers/ResultatController');
const { requireAuth } = require('../middlewares/auth');
const { wrap } = require('../utils/helpers');

const router = express.Router();

/* Public : vérification d'un PDF et consultation d'un lien de partage */
router.get('/resultats/verifier', wrap(ResultatController.verifier));
router.post('/resultats/partage', wrap(ResultatController.consulterPartage));

/* Patient connecté : uniquement ses propres résultats publiés */
router.get('/resultats', requireAuth, wrap(ResultatController.list));
router.get('/resultats/evolution', requireAuth, wrap(ResultatController.evolution));
router.get('/resultats/partages', requireAuth, wrap(ResultatController.listPartages));
router.post('/resultats/partages/:id/revoquer', requireAuth, wrap(ResultatController.revoquerPartage));
router.get('/resultats/:id', requireAuth, wrap(ResultatController.get));
router.get('/resultats/:id/pdf', requireAuth, wrap(ResultatController.pdf));
router.post('/resultats/:id/payer', requireAuth, wrap(ResultatController.payer));
router.post('/resultats/:id/partager', requireAuth, wrap(ResultatController.partager));

module.exports = router;
