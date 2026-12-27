/* ============================================================
   LabConnect – Routes Administration (/api/admin/*)
   ============================================================ */
'use strict';

const express = require('express');
const AdminController = require('../controllers/AdminController');
const ResultatAdminController = require('../controllers/ResultatAdminController');
const { requireAdmin } = require('../middlewares/auth');
const { wrap } = require('../utils/helpers');

const router = express.Router();

/* Toutes les routes de ce routeur exigent le rôle admin */
router.use(requireAdmin);

/* Stats, notifications & journal de sécurité */
router.get('/stats', wrap(AdminController.getStats));
router.get('/notifications', wrap(AdminController.getNotifications));
router.post('/notifications/read', wrap(AdminController.markNotificationsRead));
router.get('/audit', wrap(AdminController.getAudit));

router.get('/checks', wrap(AdminController.getChecks));

/* Rendez-vous */
router.get('/appointments', wrap(AdminController.listAppointments));
router.patch('/appointments/:id', wrap(AdminController.updateAppointment));
router.delete('/appointments/:id', wrap(AdminController.deleteAppointment));

/* Laboratoires */
router.get('/labs', wrap(AdminController.listLabs));
router.post('/labs', wrap(AdminController.createLab));
router.patch('/labs/:id', wrap(AdminController.updateLab));
router.get('/labs/:id/impact', wrap(AdminController.getLabImpact));
router.get('/labs/:id/price-history', wrap(AdminController.getLabPriceHistory));
router.delete('/labs/:id', wrap(AdminController.deleteLab));
router.post('/labs/:id/image', wrap(AdminController.uploadLabImage));
router.delete('/labs/:id/image', wrap(AdminController.deleteLabImage));

/* Analyses */
router.get('/analyses', wrap(AdminController.listAnalyses));
router.post('/analyses', wrap(AdminController.createAnalyse));
router.patch('/analyses/:id', wrap(AdminController.updateAnalyse));
router.get('/analyses/:id/impact', wrap(AdminController.getAnalyseImpact));
router.delete('/analyses/:id', wrap(AdminController.deleteAnalyse));

/* Utilisateurs */
router.get('/users', wrap(AdminController.listUsers));
router.get('/users/:id', wrap(AdminController.getUser));
router.get('/users/:id/impact', wrap(AdminController.getUserImpact));
router.post('/users', wrap(AdminController.createUser));
router.patch('/users/:id', wrap(AdminController.updateUser));
router.delete('/users/:id', wrap(AdminController.deleteUser));

/* Résultats & paiements */
router.get('/resultats', wrap(ResultatAdminController.list));
router.get('/resultats/stats', wrap(ResultatAdminController.stats));
router.get('/resultats/dossier/:id', wrap(ResultatAdminController.patientFile));
router.get('/resultats/:id', wrap(ResultatAdminController.get));
router.get('/resultats/:id/pdf', wrap(ResultatAdminController.pdf));
router.post('/resultats', wrap(ResultatAdminController.create));
router.post('/resultats/apercu', wrap(ResultatAdminController.preview));
router.post('/medecins', wrap(ResultatAdminController.createDoctor));
router.delete('/medecins/:id', wrap(ResultatAdminController.deleteDoctor));
router.patch('/resultats/:id', wrap(ResultatAdminController.update));
router.post('/resultats/:id/valider', wrap(ResultatAdminController.validate));
router.post('/resultats/:id/confirmer-critique', wrap(ResultatAdminController.confirmCritical));
router.post('/resultats/:id/publier', wrap(ResultatAdminController.publish));
router.delete('/resultats/:id', wrap(ResultatAdminController.remove));
router.get('/paiements', wrap(ResultatAdminController.listPayments));
router.patch('/paiements/:id', wrap(ResultatAdminController.updatePrice));
router.post('/paiements/:id/relancer', wrap(ResultatAdminController.remind));

module.exports = router;
