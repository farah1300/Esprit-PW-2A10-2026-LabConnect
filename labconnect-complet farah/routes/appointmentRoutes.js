/* ============================================================
   LabConnect – Routes Patient (Rendez-vous & Notifications)
   ============================================================ */
'use strict';

const express = require('express');
const AppointmentController = require('../controllers/AppointmentController');
const { requireAuth } = require('../middlewares/auth');
const { wrap } = require('../utils/helpers');

const router = express.Router();

router.get('/notifications', requireAuth, wrap(AppointmentController.listNotifications));
router.post('/notifications/read', requireAuth, wrap(AppointmentController.markNotificationsRead));

router.get('/appointments/my', requireAuth, wrap(AppointmentController.listMyAppointments));
router.get('/appointments/:id', requireAuth, wrap(AppointmentController.getAppointment));
router.get('/appointments/:id/ordonnance', requireAuth, wrap(AppointmentController.getOrdonnance));
router.post('/appointments', requireAuth, wrap(AppointmentController.createAppointment));
router.patch('/appointments/:id', requireAuth, wrap(AppointmentController.updateAppointment));
router.post('/appointments/:id/cancel', requireAuth, wrap(AppointmentController.cancelAppointment));

module.exports = router;
