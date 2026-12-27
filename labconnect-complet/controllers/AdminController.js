/* ============================================================
   LabConnect – Contrôleur Administration (Back-office)
   ============================================================ */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const { PUBLIC_DIR, ORD_UPLOADS_DIR, STATUSES, ROLES, PRICE_VARIATION_MAX } = require('../config/env');
const LabModel = require('../models/LabModel');
const AnalyseModel = require('../models/AnalyseModel');
const UserModel = require('../models/UserModel');
const AppointmentModel = require('../models/AppointmentModel');
const NotificationModel = require('../models/NotificationModel');
const AuthModel = require('../models/AuthModel');
const StatsModel = require('../models/StatsModel');
const mailer = require('../utils/mailer');
const { hashPassword } = require('../utils/crypto');
const { localDateStr, parseDateOnly, isSunday, isHHMM, slotsForLab, isEmail, isPhone, strongPassword } = require('../utils/domain');
const { validateLabHours, formatApptFr } = require('../utils/helpers');
const { parseImageUpload } = require('../middlewares/upload');

/* ---------- Stats, Notifications, Journal ---------- */
async function getStats(req, res) {
  const today = localDateStr();
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(localDateStr(d));
  }
  const s = await StatsModel.stats(days[0], days[days.length - 1], today);
  const perDay = days.map((date) => ({ date, count: s.perDayMap[date] || 0 }));
  res.json({ ok: true, totals: s.totals, perDay, perLab: s.perLab, perExam: s.perExam, perCity: s.perCity });
}

async function getNotifications(req, res) {
  const items = await AppointmentModel.newAppointments();
  res.json({ ok: true, count: items.length, items });
}

async function markNotificationsRead(req, res) {
  const id = Number((req.body && req.body.id) || 0);
  if (id > 0) await AppointmentModel.markSeen(id);
  else await AppointmentModel.markAllSeen();
  res.json({ ok: true });
}

async function getAudit(req, res) {
  const items = await AuthModel.listAudit(req.query.limit || 100);
  res.json({ ok: true, items });
}

async function getChecks(req, res) {
  res.json({ ok: true, checks: await LabModel.checks() });
}

/* ---------- Rendez-vous ---------- */
async function listAppointments(req, res) {
  let list = await AppointmentModel.listAppointments();
  if (req.query.status && STATUSES.includes(req.query.status)) {
    list = list.filter((a) => a.status === req.query.status);
  }
  res.json(list.map((a) => ({ ...a, ordonnanceUrl: a.ordonnance ? `/api/appointments/${a.id}/ordonnance` : null })));
}

async function updateAppointment(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await AppointmentModel.getAppointment(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Introuvable' });

  const { status, motifRefus, name, email, phone, date, time, labId, analyseIds, domicile, message } = req.body || {};
  const updates = {};

  if (status !== undefined) {
    if (!STATUSES.includes(status)) return res.status(400).json({ ok: false, error: 'Statut invalide' });
    if (status === 'refusé') {
      const m = String(motifRefus || '').trim();
      if (m.length < 3 || m.length > 255) {
        return res.status(400).json({ ok: false, error: 'Le motif du refus est obligatoire (3 à 255 caractères).' });
      }
      updates.motifRefus = m;
    }
    if (status === 'annulé') updates.cancelledBy = 'admin';
    updates.status = status;
    updates.isNew = false;
  }

  if (name !== undefined) updates.name = String(name).trim().slice(0, 100) || existing.name;
  if (email !== undefined) {
    const e = String(email).trim().toLowerCase();
    if (isEmail(e)) updates.email = e.slice(0, 150);
  }
  if (phone !== undefined) updates.phone = String(phone).trim().slice(0, 30);
  if (domicile !== undefined) updates.domicile = !!domicile;
  if (message !== undefined) updates.message = String(message).trim().slice(0, 1000);

  const targetLabId = labId !== undefined ? Number(labId) : existing.labId;
  const targetDate = date !== undefined ? parseDateOnly(date) : parseDateOnly(existing.date);
  const targetTime = time !== undefined ? String(time).trim() : existing.time;

  if (!targetDate) return res.status(400).json({ ok: false, error: 'Date invalide.' });
  if (time !== undefined && !isHHMM(targetTime)) return res.status(400).json({ ok: false, error: 'Créneau horaire invalide.' });

  const scheduleChanged = (date !== undefined && targetDate.str !== existing.date) ||
    (time !== undefined && targetTime !== existing.time) ||
    (labId !== undefined && targetLabId !== existing.labId);

  /* Un résultat est rattaché au rendez-vous : sa date, son laboratoire, ses analyses et son statut sont figés */
  if (existing.resultsCount) {
    const ids = Array.isArray(analyseIds) ? analyseIds.map(Number) : [];
    const analysesChanged = ids.length > 0 && (ids.length !== existing.analyses.length || existing.analyses.some((a) => !ids.includes(a.id)));
    if (scheduleChanged || analysesChanged || (status !== undefined && status !== existing.status)) {
      return res.status(409).json({ ok: false, error: 'Ce rendez-vous a des résultats : son horaire, ses analyses et son statut ne peuvent plus changer.' });
    }
  }

  if (scheduleChanged) {
    if (targetDate.str < localDateStr()) {
      return res.status(400).json({ ok: false, error: 'Impossible de déplacer un rendez-vous dans le passé.' });
    }
    if (isSunday(targetDate.str)) {
      return res.status(400).json({ ok: false, error: 'Non disponible le dimanche : le laboratoire est fermé ce jour-là.' });
    }
  }

  try {
    await db.tx(async (x) => {
      if (scheduleChanged) {
        const lab = await LabModel.getLab(targetLabId, { lock: true }, x);
        if (!lab) throw Object.assign(new Error('Laboratoire introuvable.'), { status: 400 });
        const booked = await AppointmentModel.bookedMap(lab.id, targetDate.str, existing.id, x);
        const slots = slotsForLab(lab, targetDate.str, booked);
        const slot = slots.find((s) => s.time === targetTime);
        if (!slot || !slot.available) {
          throw Object.assign(new Error('Ce créneau n’est pas disponible pour ce laboratoire.'), { status: 400 });
        }
        updates.labId = lab.id;
        updates.date = targetDate.str;
        updates.time = targetTime;
        updates.isNew = false;
      }

      if (Array.isArray(analyseIds) && analyseIds.length) {
        const cleanIds = [...new Set(analyseIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
        const priced = await AnalyseModel.labPrices(targetLabId, cleanIds, x);
        if (priced.length !== cleanIds.length) {
          throw Object.assign(new Error('Analyses non proposées par ce laboratoire.'), { status: 400 });
        }
        await AppointmentModel.setAppointmentItems(
          existing.id,
          priced.map((p) => ({ id: p.id_analyse, name: p.nom, price: Number(p.prix) })),
          x
        );
      }

      await AppointmentModel.updateAppointment(existing.id, updates, x);
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ ok: false, error: err.message });
    throw err;
  }

  const updated = await AppointmentModel.getAppointment(id);
  let notifMsg = '';
  if (status && status !== existing.status) {
    if (status === 'confirmé') notifMsg = `Votre rendez-vous du ${formatApptFr(updated.date, updated.time)} chez ${updated.labo} est confirmé.`;
    else if (status === 'refusé') notifMsg = `Votre rendez-vous du ${formatApptFr(updated.date, updated.time)} a été refusé. Motif : ${updated.motifRefus}.`;
    else if (status === 'annulé') notifMsg = `Votre rendez-vous du ${formatApptFr(updated.date, updated.time)} a été annulé par le laboratoire.`;
  } else if (scheduleChanged) {
    notifMsg = `Votre rendez-vous du ${formatApptFr(existing.date, existing.time)} a été déplacé au ${formatApptFr(updated.date, updated.time)} (${updated.labo}).`;
  }

  if (notifMsg) {
    await NotificationModel.createNotification(updated.id, updated.userId, notifMsg);
    if (updated.email && process.env.SMTP_HOST) {
      mailer.sendMail({ to: updated.email, subject: 'LabConnect – Mise à jour de votre rendez-vous', text: notifMsg }).catch(() => {});
    }
  }

  res.json({ ok: true, appointment: { ...updated, ordonnanceUrl: updated.ordonnance ? `/api/appointments/${updated.id}/ordonnance` : null } });
}

async function deleteAppointment(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await AppointmentModel.getAppointment(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Introuvable' });
  if (!req.body || req.body.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ ok: false, needsConfirm: true, error: 'Veuillez confirmer la suppression (confirm: "SUPPRIMER").' });
  }
  if (existing.resultsCount) {
    return res.status(409).json({ ok: false, error: 'Ce rendez-vous a des résultats : supprimez-les d’abord (un résultat payé est conservé).' });
  }
  if (existing.ordonnance) {
    const p = path.join(ORD_UPLOADS_DIR, path.basename(existing.ordonnance));
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  await AppointmentModel.deleteAppointment(id);
  await AuthModel.audit(req.user.id, 'appointment_deleted', `RDV #${id} supprimé`, req.ip);
  res.json({ ok: true });
}

/* ---------- Laboratoires ---------- */
async function parseAndValidateLab(body, existing = null) {
  const name = body.name !== undefined ? String(body.name).trim() : existing?.name || '';
  const city = body.city !== undefined ? String(body.city).trim() : existing?.city || '';
  const address = body.address !== undefined ? String(body.address).trim() : existing?.address || '';
  const phone = body.phone !== undefined ? String(body.phone).trim() : existing?.phone || '';
  const email = body.email !== undefined ? String(body.email).trim().toLowerCase() : existing?.email || '';
  const description = body.description !== undefined ? String(body.description || '').trim() : existing?.description || '';
  const lat = body.lat !== undefined ? (body.lat === null || body.lat === '' ? null : Number(body.lat)) : existing?.lat ?? null;
  const lng = body.lng !== undefined ? (body.lng === null || body.lng === '' ? null : Number(body.lng)) : existing?.lng ?? null;
  const slotMinutes = body.slotMinutes !== undefined ? Number(body.slotMinutes) : existing?.slotMinutes ?? 30;
  const capacity = body.capacity !== undefined ? Number(body.capacity) : existing?.capacity ?? 2;
  const homeCollection = body.homeCollection !== undefined ? !!body.homeCollection : existing?.homeCollection ?? false;
  const active = body.active !== undefined ? !!body.active : existing?.active ?? true;
  const image = existing ? existing.image : null;

  if (name.length < 2) return { error: 'Nom du laboratoire invalide.' };
  if (city.length < 2) return { error: 'Ville invalide.' };
  if (address.length < 3) return { error: 'Adresse invalide.' };
  if (!isPhone(phone)) return { error: 'Numéro de téléphone invalide.' };
  if (!isEmail(email)) return { error: 'Adresse e-mail invalide.' };
  if (![10, 15, 20, 30, 45, 60].includes(slotMinutes)) return { error: 'Durée de créneau invalide.' };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) return { error: 'Capacité invalide (1 à 50).' };

  const hours = body.hours !== undefined ? validateLabHours(body.hours) : existing?.hours;
  if (!hours) return { error: 'Horaires invalides (heure de fermeture doit être après l’ouverture).' };

  let analyses = existing ? existing.analyses.map((a) => ({ id: a.id, price: a.price })) : null;
  if (body.analyses !== undefined) {
    if (!Array.isArray(body.analyses) || !body.analyses.length) {
      return { error: 'Veuillez sélectionner au moins une analyse avec un tarif.' };
    }
    analyses = [];
    const seen = new Set();
    for (const item of body.analyses) {
      const aid = Number(item.id);
      const price = Number(item.price);
      if (!Number.isInteger(aid) || aid <= 0 || isNaN(price) || price <= 0) {
        return { error: 'Chaque analyse doit avoir un prix positif (> 0).' };
      }
      if (!seen.has(aid)) {
        seen.add(aid);
        analyses.push({ id: aid, price: Math.round(price * 100) / 100 });
      }
    }
    const found = await AnalyseModel.analysesByIds(analyses.map((a) => a.id));
    if (found.length !== analyses.length) return { error: 'Analyse inconnue dans la sélection.' };
  }
  if (!analyses || !analyses.length) return { error: 'Au moins une analyse est requise.' };
  /* Un laboratoire visible par les patients doit avoir au moins une analyse réservable */
  if (active && !(await AnalyseModel.analysesByIds(analyses.map((a) => a.id))).some((a) => a.actif)) {
    return { error: 'Un laboratoire actif doit proposer au moins une analyse active.' };
  }

  const exceptId = existing ? existing.id : 0;
  if (await LabModel.labNameTaken(name, city, exceptId)) return { error: 'Un laboratoire avec ce nom existe déjà dans cette ville.' };
  if (await LabModel.labEmailTaken(email, exceptId)) return { error: 'Cette adresse e-mail de laboratoire est déjà utilisée.' };

  return {
    lab: {
      name: name.slice(0, 120),
      city: city.slice(0, 80),
      address: address.slice(0, 255),
      phone: phone.slice(0, 20),
      email: email.slice(0, 120),
      description,
      lat,
      lng,
      image,
      hours,
      slotMinutes,
      capacity,
      homeCollection,
      active,
      analyses
    }
  };
}

async function listLabs(req, res) {
  res.json({ ok: true, labs: await LabModel.listLabs({ onlyActive: false }) });
}

async function createLab(req, res) {
  const parsed = await parseAndValidateLab(req.body || {});
  if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });
  const id = await LabModel.createLab(parsed.lab, req.user.id);
  await AuthModel.audit(req.user.id, 'lab_created', parsed.lab.name, req.ip);
  res.status(201).json({ ok: true, lab: await LabModel.getLab(id) });
}

async function updateLab(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await LabModel.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  const parsed = await parseAndValidateLab(req.body || {}, existing);
  if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });

  /* Écart de tarif important : confirmation demandée (protège d'une virgule mal placée) */
  if (!req.body.confirmVariation) {
    const oldPrices = Object.fromEntries(existing.analyses.map((a) => [a.id, a]));
    const jumps = parsed.lab.analyses
      .filter((a) => oldPrices[a.id] && Math.abs(a.price - oldPrices[a.id].price) / oldPrices[a.id].price > PRICE_VARIATION_MAX)
      .map((a) => `${oldPrices[a.id].name} : ${oldPrices[a.id].price} DT → ${a.price} DT`);
    if (jumps.length) {
      return res.status(409).json({ ok: false, needsConfirm: 'variation', error: `Écart de tarif de plus de ${PRICE_VARIATION_MAX * 100} % à confirmer. ${jumps.join(' ; ')}` });
    }
  }

  const version = req.body.version !== undefined ? Number(req.body.version) : existing.version;
  if (!(await LabModel.updateLab(id, parsed.lab, { version, userId: req.user.id }))) {
    return res.status(409).json({ ok: false, error: 'Un autre administrateur a modifié ce laboratoire pendant votre saisie. Rien n’a été enregistré : fermez cette fenêtre, actualisez, puis refaites votre modification.' });
  }
  const action = parsed.lab.active === existing.active ? 'lab_updated' : (parsed.lab.active ? 'lab_activated' : 'lab_deactivated');
  await AuthModel.audit(req.user.id, action, parsed.lab.name, req.ip);
  /* Désactiver reste possible (fermeture urgente), mais on signale les patients déjà engagés */
  const upcoming = action === 'lab_deactivated' ? (await LabModel.labImpact(id, localDateStr())).upcoming : 0;
  res.json({ ok: true, lab: await LabModel.getLab(id), upcoming });
}

async function getLabImpact(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await LabModel.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  res.json({ ok: true, impact: await LabModel.labImpact(id, localDateStr()) });
}

async function getLabPriceHistory(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  res.json({ ok: true, items: await LabModel.priceHistory(id) });
}

async function deleteLab(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await LabModel.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  if (!req.body || req.body.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ ok: false, needsConfirm: true, error: 'Confirmation requise (confirm: "SUPPRIMER").' });
  }
  const impact = await LabModel.labImpact(id, localDateStr());
  if (impact.appointments > 0) {
    return res.status(409).json({ ok: false, error: 'Ce laboratoire a des rendez-vous enregistrés : désactivez-le plutôt que de le supprimer.' });
  }
  await LabModel.deleteLab(id);
  await AuthModel.audit(req.user.id, 'lab_deleted', existing.name, req.ip);
  res.json({ ok: true });
}

async function uploadLabImage(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await LabModel.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  const parsed = parseImageUpload(req.body && req.body.data);
  if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });

  const rel = `assets/uploads/laboratoires/lab-${id}-${crypto.randomBytes(6).toString('hex')}.${parsed.ext}`;
  fs.writeFileSync(path.join(PUBLIC_DIR, rel), parsed.buf);
  if (existing.image && existing.image.startsWith('assets/uploads/laboratoires/')) {
    const oldFile = path.join(PUBLIC_DIR, existing.image);
    if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
  }
  await LabModel.setLabImage(id, rel);
  res.json({ ok: true, image: rel });
}

async function deleteLabImage(req, res) {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await LabModel.getLab(id) : null;
  if (!existing) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  if (existing.image && existing.image.startsWith('assets/uploads/laboratoires/')) {
    const oldFile = path.join(PUBLIC_DIR, existing.image);
    if (fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
  }
  await LabModel.setLabImage(id, null);
  res.json({ ok: true });
}

/* ---------- Analyses ---------- */
async function listAnalyses(req, res) {
  res.json({ ok: true, analyses: await AnalyseModel.analyseAdminRows() });
}

async function createAnalyse(req, res) {
  const { name, description, category, fasting } = req.body || {};
  const n = String(name || '').trim();
  const c = String(category || 'Divers').trim();
  if (n.length < 2) return res.status(400).json({ ok: false, error: 'Nom d’analyse invalide.' });
  if (await AnalyseModel.analyseNameTaken(n)) return res.status(400).json({ ok: false, error: 'Une analyse avec ce nom existe déjà.' });
  const id = await AnalyseModel.createAnalyse({ name: n.slice(0, 120), description: String(description || '').trim(), category: c.slice(0, 80), fasting: !!fasting });
  await AuthModel.audit(req.user.id, 'analyse_created', n, req.ip);
  res.status(201).json({ ok: true, id, analyse: await AnalyseModel.getAnalyseRow(id) });
}

async function updateAnalyse(req, res) {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) && id > 0 ? await AnalyseModel.getAnalyseRow(id) : null;
  if (!row) return res.status(404).json({ ok: false, error: 'Analyse introuvable.' });
  const n = req.body.name !== undefined ? String(req.body.name).trim() : row.nom;
  const c = req.body.category !== undefined ? String(req.body.category).trim() : row.categorie;
  const d = req.body.description !== undefined ? String(req.body.description || '').trim() : (row.description || '');
  const fasting = req.body.fasting !== undefined ? !!req.body.fasting : !!row.a_jeun;
  const active = req.body.active !== undefined ? !!req.body.active : !!row.actif;
  if (n.length < 2) return res.status(400).json({ ok: false, error: 'Nom d’analyse invalide.' });
  if (await AnalyseModel.analyseNameTaken(n, id)) return res.status(400).json({ ok: false, error: 'Ce nom est déjà utilisé.' });
  await AnalyseModel.updateAnalyse(id, { name: n.slice(0, 120), category: c.slice(0, 80), description: d, fasting, active });
  const action = active === !!row.actif ? 'analyse_updated' : (active ? 'analyse_activated' : 'analyse_deactivated');
  await AuthModel.audit(req.user.id, action, n, req.ip);
  res.json({ ok: true });
}

async function getAnalyseImpact(req, res) {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) && id > 0 ? await AnalyseModel.getAnalyseRow(id) : null;
  if (!row) return res.status(404).json({ ok: false, error: 'Analyse introuvable.' });
  res.json({ ok: true, impact: await AnalyseModel.analyseImpact(id, localDateStr()) });
}

async function deleteAnalyse(req, res) {
  const id = Number(req.params.id);
  const row = Number.isInteger(id) && id > 0 ? await AnalyseModel.getAnalyseRow(id) : null;
  if (!row) return res.status(404).json({ ok: false, error: 'Analyse introuvable.' });
  if (!req.body || req.body.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ ok: false, needsConfirm: true, error: 'Confirmation requise (confirm: "SUPPRIMER").' });
  }
  const impact = await AnalyseModel.analyseImpact(id, localDateStr());
  if (impact.upcoming > 0) {
    return res.status(409).json({ ok: false, error: 'Cette analyse est liée à des rendez-vous à venir.' });
  }
  await AnalyseModel.deleteAnalyse(id);
  await AuthModel.audit(req.user.id, 'analyse_deleted', row.nom, req.ip);
  res.json({ ok: true });
}

/* ---------- Utilisateurs ---------- */
async function listUsers(req, res) {
  res.json(await UserModel.listUsersWithAppointments());
}

async function getUser(req, res) {
  const id = Number(req.params.id);
  const user = Number.isInteger(id) && id > 0 ? await UserModel.getUserWithAppointments(id) : null;
  if (!user) return res.status(404).json({ ok: false, error: 'Utilisateur introuvable.' });
  res.json({ ok: true, user });
}

async function getUserImpact(req, res) {
  const id = Number(req.params.id);
  const user = Number.isInteger(id) && id > 0 ? await UserModel.getUser(id) : null;
  if (!user) return res.status(404).json({ ok: false, error: 'Utilisateur introuvable.' });
  res.json({ ok: true, impact: await UserModel.userImpact(id, localDateStr()) });
}

async function createUser(req, res) {
  const { name, email, phone, password, role = 'user', active = true } = req.body || {};
  const nameText = String(name || '').trim();
  const emailText = String(email || '').trim().toLowerCase();
  const phoneText = String(phone || '').trim();
  const pwdText = String(password || '');

  if (nameText.length < 2) return res.status(400).json({ ok: false, error: 'Nom complet invalide (2 caractères min.).' });
  if (!isEmail(emailText)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });
  if (phoneText && !isPhone(phoneText)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });
  if (!strongPassword(pwdText)) return res.status(400).json({ ok: false, error: 'Mot de passe invalide (8 caractères min., lettres + chiffres).' });
  if (!ROLES.includes(role)) return res.status(400).json({ ok: false, error: 'Rôle invalide.' });
  if (await UserModel.emailTaken(emailText)) return res.status(400).json({ ok: false, error: 'Cette adresse e-mail est déjà utilisée.' });

  const id = await UserModel.createUser({
    name: nameText.slice(0, 100),
    email: emailText.slice(0, 150),
    phone: phoneText.slice(0, 30),
    role,
    active: active !== false,
    passwordHash: hashPassword(pwdText)
  });
  res.status(201).json({ ok: true, user: await UserModel.getUserWithAppointments(id) });
}

async function updateUser(req, res) {
  const id = Number(req.params.id);
  const user = Number.isInteger(id) && id > 0 ? await UserModel.getUser(id) : null;
  if (!user) return res.status(404).json({ ok: false, error: 'Utilisateur introuvable.' });

  const { name, email, phone, password, role, active } = req.body || {};
  const nextRole = role !== undefined ? role : user.role;
  const nextActive = active !== undefined ? !!active : user.active;

  if (!ROLES.includes(nextRole)) return res.status(400).json({ ok: false, error: 'Rôle invalide.' });
  if (req.user.id === user.id && (!nextActive || nextRole !== 'admin')) {
    return res.status(400).json({ ok: false, error: 'Vous ne pouvez pas désactiver ou rétrograder votre propre compte.' });
  }
  if ((user.role === 'admin' && user.active) && (nextRole !== 'admin' || !nextActive)) {
    if ((await UserModel.countActiveAdmins(user.id)) === 0) {
      return res.status(400).json({ ok: false, error: 'Impossible de supprimer le dernier administrateur actif.' });
    }
  }

  const updates = { role: nextRole, active: nextActive };
  let bumpSession = !nextActive || nextRole !== user.role;

  if (name !== undefined) {
    const n = String(name).trim();
    if (n.length < 2) return res.status(400).json({ ok: false, error: 'Nom complet invalide.' });
    updates.name = n.slice(0, 100);
  }
  if (email !== undefined) {
    const e = String(email).trim().toLowerCase();
    if (!isEmail(e)) return res.status(400).json({ ok: false, error: 'Adresse e-mail invalide.' });
    if (await UserModel.emailTaken(e, user.id)) return res.status(400).json({ ok: false, error: 'Cette adresse e-mail est déjà utilisée.' });
    updates.email = e.slice(0, 150);
  }
  if (phone !== undefined) {
    const p = String(phone).trim();
    if (p && !isPhone(p)) return res.status(400).json({ ok: false, error: 'Numéro de téléphone invalide.' });
    updates.phone = p.slice(0, 30);
  }
  if (password !== undefined && String(password) !== '') {
    if (!strongPassword(password)) return res.status(400).json({ ok: false, error: 'Mot de passe invalide (8 caractères min., lettres + chiffres).' });
    updates.passwordHash = hashPassword(password);
    bumpSession = true;
  }

  await UserModel.updateUser(user.id, updates, { bumpSession });
  res.json({ ok: true, user: await UserModel.getUserWithAppointments(id) });
}

async function deleteUser(req, res) {
  const id = Number(req.params.id);
  const user = Number.isInteger(id) && id > 0 ? await UserModel.getUser(id) : null;
  if (!user) return res.status(404).json({ ok: false, error: 'Utilisateur introuvable.' });
  if (req.user.id === id) return res.status(400).json({ ok: false, error: 'Vous ne pouvez pas supprimer votre propre compte.' });
  if (!req.body || req.body.confirm !== 'SUPPRIMER') {
    return res.status(400).json({ ok: false, needsConfirm: true, error: 'Confirmation requise (confirm: "SUPPRIMER").' });
  }
  if (user.role === 'admin' && user.active && (await UserModel.countActiveAdmins(id)) === 0) {
    return res.status(400).json({ ok: false, error: 'Impossible de supprimer le dernier administrateur actif.' });
  }
  const impact = await UserModel.userImpact(id, localDateStr());
  if (impact.upcoming > 0) {
    return res.status(409).json({ ok: false, error: 'Cet utilisateur a des rendez-vous à venir : désactivez le compte plutôt que de le supprimer.' });
  }
  if (impact.results > 0) {
    return res.status(409).json({ ok: false, error: 'Cet utilisateur a des résultats d’analyses : désactivez le compte pour conserver son dossier.' });
  }
  await UserModel.deleteUser(id);
  await AuthModel.audit(req.user.id, 'user_deleted', user.email, req.ip);
  res.json({ ok: true });
}

module.exports = {
  getStats,
  getNotifications,
  markNotificationsRead,
  getAudit,
  getChecks,
  listAppointments,
  updateAppointment,
  deleteAppointment,
  listLabs,
  createLab,
  updateLab,
  getLabImpact,
  getLabPriceHistory,
  deleteLab,
  uploadLabImage,
  deleteLabImage,
  listAnalyses,
  createAnalyse,
  updateAnalyse,
  getAnalyseImpact,
  deleteAnalyse,
  listUsers,
  getUser,
  getUserImpact,
  createUser,
  updateUser,
  deleteUser
};
