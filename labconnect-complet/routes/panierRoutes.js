/* ============================================================
   LabConnect – Routes Panier d'analyses (/api/panier)
   ============================================================ */
'use strict';

const express = require('express');
const PanierController = require('../controllers/PanierController');
const { requireAuth } = require('../middlewares/auth');
const { wrap } = require('../utils/helpers');

const router = express.Router();

router.get('/panier', requireAuth, wrap(PanierController.getCart));
router.post('/panier', requireAuth, wrap(PanierController.addToCart));
router.delete('/panier/:id', requireAuth, wrap(PanierController.removeFromCart));
router.delete('/panier', requireAuth, wrap(PanierController.clearCart));

module.exports = router;
