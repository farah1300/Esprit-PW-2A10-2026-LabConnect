/* ============================================================
   LabConnect – Contrôleur Patient (Rendez-vous & Notifications)
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const { ORD_UPLOADS_DIR, MAX_ANALYSES, MAX_APPT_PER_DAY, MIN_ADVANCE_HOURS } = require('../config/env');
const LabModel = require('../models/LabModel');
const AnalyseModel = require('../models/AnalyseModel');
const AppointmentModel = require('../models/AppointmentModel');
const PanierModel = require('../models/PanierModel');
const NotificationModel = require('../models/NotificationModel');
const AuthModel = require('../models/AuthModel');
const { localDateStr, parseDateOnly, isSunday, isHHMM, slotsForLab, isEmail, isPhone } = require('../utils/domain');
const { enrichPatientAppt } = require('../utils/helpers');
const { parseOrdonnanceUpload } = require('../middlewares/upload');

async function listNotifications(req, res) {
  const notifications = await NotificationModel.listNotificationsForUser(req.user.id);
  const unreadCount = notifications.filter((n) => !n.read).length;
  res.json({ ok: true, notifications, unreadCount });
}

async function markNotificationsRead(req, res) {
  const id = Number((req.body && req.body.id) || 0);
  if (id > 0) await NotificationModel.markNotificationRead(id, req.user.id);
  else await NotificationModel.markAllNotificationsRead(req.user.id);
  res.json({ ok: true });
}

async function listMyAppointments(req, res) {
  const appointments = (await AppointmentModel.listAppointmentsForUser(req.user)).map(enrichPatientAppt);
  const unreadNotifications = await NotificationModel.countUnreadNotifications(req.user.id);
  res.json({ ok: true, appointments, unreadNotifications });
}

async function getAppointment(req, res) {
  const id = Number(req.params.id);
  const appt = Number.isInteger(id) && id > 0 ? await AppointmentModel.getAppointment(id) : null;
  if (!appt || (req.user.role !== 'admin' && appt.userId !== req.user.id)) {
    return res.status(404).json({ ok: false, error: 'Rendez-vous introuvable.' });
  }
  const notifications = await NotificationModel.listNotificationsForRdv(appt.id);
  res.json({ ok: true, appointment: enrichPatientAppt(appt), notifications });
}

async function getOrdonnance(req, res) {
  const id = Number(req.params.id);
  const appt = Number.isInteger(id) && id > 0 ? await AppointmentModel.getAppointment(id) : null;
  if (!appt || !appt.ordonnance || (req.user.role !== 'admin' && appt.userId !== req.user.id)) {
    return res.status(404).json({ ok: false, error: 'Ordonnance introuvable.' });
  }
  const filePath = path.join(ORD_UPLOADS_DIR, path.basename(appt.ordonnance));
  if (!fs.existsSync(filePath)) return res.status(404).json({ ok: false, error: 'Fichier introuvable.' });
  res.sendFile(filePath);
}

async function createAppointment(req, res) {
  const body = req.body || {};
  const nameText = String(body.name || req.user.name || '').trim();
  const emailText = String(body.email || req.user.email || '').trim().toLowerCase();
  const phoneText = String(body.phone || req.user.phone || '').trim();
  const messageText = String(body.message || '').trim();
  const domicile = !!body.domicile;

  const labId = Number(body.labId || 0);
  const analyseIds = Array.isArray(body.analyseIds)
    ? [...new Set(body.analyseIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : [];
  const parsedDate = parseDateOnly(body.date);
  const time = String(body.time || '').trim();

  if (nameText.length < 2) return res.status(400).json({ ok: false, error: 'Nom complet invalide.' });
  if (!isEmail(emailText)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });
  if (!isPhone(phoneText)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });
  if (!Number.isInteger(labId) || labId <= 0) return res.status(400).json({ ok: false, error: 'Laboratoire requis.' });
  if (!analyseIds.length || analyseIds.length > MAX_ANALYSES) {
    return res.status(400).json({ ok: false, error: `Veuillez choisir entre 1 et ${MAX_ANALYSES} analyses.` });
  }
  if (!parsedDate) return res.status(400).json({ ok: false, error: 'Date invalide.' });
  const today = localDateStr();
  if (parsedDate.str < today) return res.status(400).json({ ok: false, error: 'Impossible de réserver dans le passé.' });
  if (isSunday(parsedDate.str)) {
    return res.status(400).json({ ok: false, error: 'Non disponible le dimanche : le laboratoire est fermé ce jour-là.' });
  }
  if (parsedDate.str > localDateStr(new Date(Date.now() + 180 * 86400 * 1000))) {
    return res.status(400).json({ ok: false, error: 'Date hors de la période de réservation (180 jours max).' });
  }
  if (!isHHMM(time)) return res.status(400).json({ ok: false, error: 'Créneau horaire invalide.' });

  if (MIN_ADVANCE_HOURS > 0) {
    const slotDt = new Date(`${parsedDate.str}T${time}:00`);
    if (slotDt.getTime() < Date.now() + MIN_ADVANCE_HOURS * 3600 * 1000) {
      return res.status(400).json({ ok: false, error: `Les réservations se font au moins ${MIN_ADVANCE_HOURS} h à l'avance.` });
    }
  }

  let ordonnanceFile = null;
  if (body.ordonnanceData) {
    const up = parseOrdonnanceUpload(body.ordonnanceData, body.ordonnanceName);
    if (up.error) return res.status(400).json({ ok: false, error: up.error });
    ordonnanceFile = up;
  }

  let createdId;
  try {
    createdId = await db.tx(async (x) => {
      const lab = await LabModel.getLab(labId, { onlyActive: true, lock: true }, x);
      if (!lab) throw Object.assign(new Error('Laboratoire introuvable ou inactif.'), { status: 400 });
      if (domicile && !lab.homeCollection) {
        throw Object.assign(new Error('Ce laboratoire ne propose pas le prélèvement à domicile.'), { status: 400 });
      }
      const priced = await AnalyseModel.labPrices(lab.id, analyseIds, x, { onlyActive: true });
      if (priced.length !== analyseIds.length) {
        throw Object.assign(new Error('Certaines analyses ne sont pas proposées par ce laboratoire.'), { status: 400 });
      }
      /* Le total affiché au patient sert seulement à détecter un changement de tarif : le prix enregistré vient de la base */
      if (body.expectedTotal !== undefined) {
        const total = Math.round(priced.reduce((s, p) => s + Number(p.prix), 0) * 100) / 100;
        if (total !== Number(body.expectedTotal)) {
          throw Object.assign(new Error('Les tarifs de ce laboratoire ont changé. Vérifiez le nouveau total, puis confirmez.'), { status: 409 });
        }
      }
      const booked = await AppointmentModel.bookedMap(lab.id, parsedDate.str, 0, x);
      const slots = slotsForLab(lab, parsedDate.str, booked);
      if (!slots.length) throw Object.assign(new Error('Le laboratoire est fermé ce jour-là.'), { status: 400 });
      const slot = slots.find((s) => s.time === time);
      if (!slot) throw Object.assign(new Error('Ce créneau horaire n’existe pas pour ce laboratoire.'), { status: 400 });
      if (!slot.available) throw Object.assign(new Error('Ce créneau n’est plus disponible.'), { status: 400 });

      if (await AppointmentModel.userHasSlot(req.user.id, parsedDate.str, time, 0, x)) {
        throw Object.assign(new Error('Vous avez déjà un rendez-vous à cet horaire.'), { status: 400 });
      }
      if (MAX_APPT_PER_DAY > 0 && (await AppointmentModel.countUserAppointmentsForDate(req.user.id, parsedDate.str, 0, x)) >= MAX_APPT_PER_DAY) {
        throw Object.assign(new Error(`Maximum ${MAX_APPT_PER_DAY} rendez-vous actifs par jour.`), { status: 400 });
      }

      if (ordonnanceFile) {
        fs.writeFileSync(path.join(ORD_UPLOADS_DIR, ordonnanceFile.filename), ordonnanceFile.buf);
      }

      const items = priced.map((p) => ({ id: p.id_analyse, name: p.nom, price: Number(p.prix) }));
      await PanierModel.removeItems(req.user.id, analyseIds, x);   /* analyses réservées : elles quittent le panier */
      return AppointmentModel.insertAppointment({
        userId: req.user.id,
        labId: lab.id,
        name: nameText.slice(0, 100),
        email: emailText.slice(0, 150),
        phone: phoneText.slice(0, 30),
        date: parsedDate.str,
        time,
        domicile,
        message: messageText.slice(0, 1000),
        ordonnance: ordonnanceFile ? ordonnanceFile.filename : null,
        items
      }, x);
    });
  } catch (err) {
    if (ordonnanceFile) {
      const p = path.join(ORD_UPLOADS_DIR, ordonnanceFile.filename);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    if (err.status) return res.status(err.status).json({ ok: false, error: err.message });
    throw err;
  }

  const appointment = enrichPatientAppt(await AppointmentModel.getAppointment(createdId));
  await AuthModel.audit(req.user.id, 'appointment_created', `RDV #${createdId} (${appointment.labo} - ${appointment.date} ${appointment.time})`, req.ip);
  res.status(201).json({ ok: true, id: createdId, appointment });
}

async function updateAppointment(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await AppointmentModel.getAppointment(id) : null;
  if (!existing || existing.userId !== req.user.id) {
    return res.status(404).json({ ok: false, error: 'Rendez-vous introuvable.' });
  }
  if (existing.status === 'annulé' || existing.status === 'refusé') {
    return res.status(400).json({ ok: false, error: 'Un rendez-vous clôturé ne peut plus être modifié.' });
  }
  if (existing.resultsCount) {
    return res.status(409).json({ ok: false, error: 'Les résultats de ce rendez-vous sont déjà en cours : il ne peut plus être modifié.' });
  }

  const body = req.body || {};
  const nextDate = body.date !== undefined ? parseDateOnly(body.date) : parseDateOnly(existing.date);
  if (!nextDate) return res.status(400).json({ ok: false, error: 'Date invalide.' });
  if (nextDate.str < localDateStr()) return res.status(400).json({ ok: false, error: 'Date passée interdite.' });
  if (isSunday(nextDate.str)) {
    return res.status(400).json({ ok: false, error: 'Non disponible le dimanche : le laboratoire est fermé ce jour-là.' });
  }

  const nextTime = body.time !== undefined ? String(body.time).trim() : existing.time;
  if (!isHHMM(nextTime)) return res.status(400).json({ ok: false, error: 'Créneau horaire invalide.' });

  const nextPhone = body.phone !== undefined ? String(body.phone).trim() : existing.phone;
  if (!isPhone(nextPhone)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });

  const nextDomicile = body.domicile !== undefined ? !!body.domicile : existing.domicile;
  const nextMessage = body.message !== undefined ? String(body.message).trim().slice(0, 1000) : existing.message;
  const nextAnalyseIds = body.analyseIds !== undefined
    ? [...new Set((Array.isArray(body.analyseIds) ? body.analyseIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : existing.analyses.map((a) => a.id).filter(Boolean);

  if (!nextAnalyseIds.length || nextAnalyseIds.length > 8) {
    return res.status(400).json({ ok: false, error: 'Veuillez choisir entre 1 et 8 analyses.' });
  }

  let ordonnanceFile = null;
  if (body.ordonnanceData) {
    const up = parseOrdonnanceUpload(body.ordonnanceData, body.ordonnanceName);
    if (up.error) return res.status(400).json({ ok: false, error: up.error });
    ordonnanceFile = up;
  }

  try {
    await db.tx(async (x) => {
      const lab = await LabModel.getLab(existing.labId, { onlyActive: true, lock: true }, x);
      if (!lab) throw Object.assign(new Error('Laboratoire indisponible.'), { status: 400 });
      if (nextDomicile && !lab.homeCollection) {
        throw Object.assign(new Error('Prélèvement à domicile non proposé par ce laboratoire.'), { status: 400 });
      }
      const priced = await AnalyseModel.labPrices(lab.id, nextAnalyseIds, x);
      if (priced.length !== nextAnalyseIds.length) {
        throw Object.assign(new Error('Analyses non disponibles dans ce laboratoire.'), { status: 400 });
      }
      const booked = await AppointmentModel.bookedMap(lab.id, nextDate.str, existing.id, x);
      const slots = slotsForLab(lab, nextDate.str, booked);
      const slot = slots.find((s) => s.time === nextTime);
      if (!slots.length) throw Object.assign(new Error('Le laboratoire est fermé ce jour-là.'), { status: 400 });
      if (!slot || !slot.available) throw Object.assign(new Error('Ce créneau n’est plus disponible.'), { status: 400 });
      if (await AppointmentModel.userHasSlot(req.user.id, nextDate.str, nextTime, existing.id, x)) {
        throw Object.assign(new Error('Vous avez déjà un rendez-vous à cet horaire.'), { status: 400 });
      }

      if (ordonnanceFile) {
        fs.writeFileSync(path.join(ORD_UPLOADS_DIR, ordonnanceFile.filename), ordonnanceFile.buf);
        if (existing.ordonnance) {
          const oldP = path.join(ORD_UPLOADS_DIR, path.basename(existing.ordonnance));
          if (fs.existsSync(oldP)) fs.unlinkSync(oldP);
        }
      }

      const fields = {
        date: nextDate.str,
        time: nextTime,
        phone: nextPhone.slice(0, 30),
        domicile: nextDomicile,
        message: nextMessage,
        status: existing.status === 'confirmé' ? 'en attente' : existing.status,
        isNew: true
      };
      if (ordonnanceFile) fields.ordonnance = ordonnanceFile.filename;
      await AppointmentModel.updateAppointment(existing.id, fields, x);
      await AppointmentModel.setAppointmentItems(
        existing.id,
        priced.map((p) => ({ id: p.id_analyse, name: p.nom, price: Number(p.prix) })),
        x
      );
    });
  } catch (err) {
    if (ordonnanceFile) {
      const p = path.join(ORD_UPLOADS_DIR, ordonnanceFile.filename);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    if (err.status) return res.status(err.status).json({ ok: false, error: err.message });
    throw err;
  }

  const updated = enrichPatientAppt(await AppointmentModel.getAppointment(id));
  res.json({ ok: true, appointment: updated });
}

async function cancelAppointment(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await AppointmentModel.getAppointment(id) : null;
  if (!existing || existing.userId !== req.user.id) {
    return res.status(404).json({ ok: false, error: 'Rendez-vous introuvable.' });
  }
  /* Sécurité serveur : interdiction d'annuler un rendez-vous confirmé ou refusé par l'admin */
  if (existing.status === 'confirmé') {
    return res.status(403).json({ ok: false, error: 'Impossible d’annuler un rendez-vous déjà confirmé par l’administrateur.' });
  }
  if (existing.status === 'refusé') {
    return res.status(403).json({ ok: false, error: 'Impossible d’annuler un rendez-vous refusé par l’administrateur.' });
  }
  if (existing.status === 'annulé') {
    return res.status(400).json({ ok: false, error: 'Ce rendez-vous est déjà annulé.' });
  }
  await AppointmentModel.updateAppointment(id, { status: 'annulé', cancelledBy: 'patient', isNew: false });
  await AuthModel.audit(req.user.id, 'appointment_cancelled', `RDV #${id} annulé par patient`, req.ip);
  const updated = enrichPatientAppt(await AppointmentModel.getAppointment(id));
  res.json({ ok: true, appointment: updated });
}

module.exports = {
  listNotifications,
  markNotificationsRead,
  listMyAppointments,
  getAppointment,
  getOrdonnance,
  createAppointment,
  updateAppointment,
  cancelAppointment
};
