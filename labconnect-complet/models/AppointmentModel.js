/* ============================================================
   LabConnect – Modèle Rendez-vous & Créneaux
   (`rendez_vous`, `rendez_vous_analyses`, `creneau`)
   ============================================================ */
'use strict';

const db = require('../config/database');
const { nowSql, toIso, slotsForLab, toMin, fromMin, localDateStr } = require('../utils/domain');
const { getLab } = require('./LabModel');

const ph = (n) => Array(n).fill('?').join(',');

const APPT_SELECT = 'SELECT r.*, l.nom AS labo, (SELECT COUNT(*) FROM resultats res WHERE res.id_rdv = r.id_rdv) AS nb_resultats FROM rendez_vous r JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire';
const APPT_COLS = {
  labId: 'id_laboratoire',
  name: 'nom_patient',
  email: 'email_patient',
  phone: 'telephone',
  date: 'date_rdv',
  time: 'heure',
  domicile: 'domicile',
  message: 'message',
  ordonnance: 'ordonnance',
  motifRefus: 'motif_refus',
  status: 'statut',
  isNew: 'nouveau',
  cancelledBy: 'annule_par'
};

async function toAppts(rows, x = db) {
  const ids = rows.map((r) => r.id_rdv);
  const map = {};
  if (ids.length) {
    (await x.query(`SELECT id_rdv, id_analyse, nom, prix FROM rendez_vous_analyses WHERE id_rdv IN (${ph(ids.length)}) ORDER BY id`, ids))
      .forEach((i) => { (map[i.id_rdv] = map[i.id_rdv] || []).push({ id: i.id_analyse, name: i.nom, price: Number(i.prix) }); });
  }
  return rows.map((r) => {
    const analyses = map[r.id_rdv] || [];
    return {
      id: r.id_rdv,
      userId: r.id_utilisateur,
      name: r.nom_patient,
      email: r.email_patient,
      phone: r.telephone || '',
      date: r.date_rdv,
      time: r.heure || '',
      labId: r.id_laboratoire,
      labo: r.labo,
      analyses,
      exam: analyses.map((a) => a.name).join(', '),
      total: Math.round(analyses.reduce((s, a) => s + a.price, 0) * 100) / 100,
      domicile: !!r.domicile,
      message: r.message || '',
      ordonnance: r.ordonnance || null,
      motifRefus: r.motif_refus || null,
      status: r.statut,
      isNew: !!r.nouveau,
      cancelledBy: r.annule_par || null,
      resultsCount: Number(r.nb_resultats || 0),
      createdAt: toIso(r.cree_le),
      updatedAt: toIso(r.modifie_le)
    };
  });
}

const listAppointments = async () => toAppts(await db.query(`${APPT_SELECT} ORDER BY r.id_rdv DESC`));
const listAppointmentsForUser = async (user) => toAppts(await db.query(`${APPT_SELECT} WHERE r.id_utilisateur = ? ORDER BY r.id_rdv DESC`, [user.id]));
const getAppointment = async (id, x = db) => (await toAppts(await x.query(`${APPT_SELECT} WHERE r.id_rdv = ?`, [id]), x))[0] || null;

async function bookedMap(labId, date, ignoreId = 0, x = db) {
  const rows = await x.query(
    "SELECT heure, COUNT(*) AS c FROM rendez_vous WHERE id_laboratoire = ? AND date_rdv = ? AND statut NOT IN ('annulé', 'refusé') AND heure IS NOT NULL AND id_rdv <> ? GROUP BY heure",
    [labId, date, ignoreId]
  );
  const m = {};
  rows.forEach((r) => { m[r.heure] = Number(r.c); });
  return m;
}

const userHasSlot = async (userId, date, time, ignoreId = 0, x = db) =>
  (await x.query(
    "SELECT id_rdv FROM rendez_vous WHERE id_utilisateur = ? AND date_rdv = ? AND heure = ? AND statut NOT IN ('annulé', 'refusé') AND id_rdv <> ?",
    [userId, date, time, ignoreId]
  )).length > 0;

const countUserAppointmentsForDate = async (userId, date, ignoreId = 0, x = db) =>
  Number((await x.query(
    "SELECT COUNT(*) AS c FROM rendez_vous WHERE id_utilisateur = ? AND date_rdv = ? AND statut NOT IN ('annulé', 'refusé') AND id_rdv <> ?",
    [userId, date, ignoreId]
  ))[0].c);

async function syncCreneaux(labId, date, x = db) {
  try {
    if (!labId || !date) return;
    const lab = await getLab(labId, {}, x);
    if (!lab) return;
    const booked = await bookedMap(labId, date, 0, x);
    const slots = slotsForLab(lab, date, booked);
    const step = Number(lab.slotMinutes) || 30;
    const existing = await x.query('SELECT id_creneau, heure_debut FROM creneau WHERE id_laboratoire = ? AND date_creneau = ?', [labId, date]);
    const byStart = {};
    existing.forEach((r) => { byStart[String(r.heure_debut).slice(0, 5)] = r.id_creneau; });
    for (const s of slots) {
      const statut = s.remaining > 0 ? 'disponible' : 'complet';
      const start = s.time + ':00';
      const end = fromMin(toMin(s.time) + step) + ':00';
      if (byStart[s.time]) {
        await x.exec('UPDATE creneau SET heure_fin = ?, capacite = ?, statut = ? WHERE id_creneau = ?', [end, lab.capacity, statut, byStart[s.time]]);
      } else {
        await x.exec(
          'INSERT INTO creneau (id_laboratoire, date_creneau, heure_debut, heure_fin, capacite, statut) VALUES (?, ?, ?, ?, ?, ?)',
          [labId, date, start, end, lab.capacity, statut]
        );
      }
    }
  } catch (e) {
    console.error('[LabConnect] synchronisation des créneaux :', e.message);
  }
}

async function generateCreneaux(days = 30) {
  const labs = await db.query('SELECT id_laboratoire FROM laboratoires WHERE actif = 1');
  for (const l of labs) {
    for (let i = 0; i < days; i++) {
      await syncCreneaux(l.id_laboratoire, localDateStr(new Date(Date.now() + i * 86400000)));
    }
  }
}

async function setAppointmentItems(id, items, x) {
  await x.exec('DELETE FROM rendez_vous_analyses WHERE id_rdv = ?', [id]);
  for (const it of items) {
    await x.exec('INSERT INTO rendez_vous_analyses (id_rdv, id_analyse, nom, prix) VALUES (?, ?, ?, ?)', [id, it.id, it.name, it.price]);
  }
}

async function insertAppointment(a, x) {
  const r = await x.exec(
    `INSERT INTO rendez_vous (id_utilisateur, id_laboratoire, nom_patient, email_patient, telephone, date_rdv, heure, domicile, message, ordonnance, statut, nouveau, cree_le)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'en attente', 1, ?)`,
    [a.userId, a.labId, a.name, a.email, a.phone, a.date, a.time, a.domicile ? 1 : 0, a.message || null, a.ordonnance || null, nowSql()]
  );
  await setAppointmentItems(r.insertId, a.items, x);
  await syncCreneaux(a.labId, a.date, x);
  return r.insertId;
}

async function updateAppointment(id, fields, x = db) {
  const before = (await x.query('SELECT id_laboratoire, date_rdv FROM rendez_vous WHERE id_rdv = ?', [id]))[0];
  const sets = [], vals = [];
  for (const [k, v] of Object.entries(fields)) {
    if (APPT_COLS[k]) {
      sets.push(`${APPT_COLS[k]} = ?`);
      vals.push(typeof v === 'boolean' ? (v ? 1 : 0) : v);
    }
  }
  sets.push('modifie_le = ?');
  vals.push(nowSql());
  await x.exec(`UPDATE rendez_vous SET ${sets.join(', ')} WHERE id_rdv = ?`, [...vals, id]);
  const after = (await x.query('SELECT id_laboratoire, date_rdv FROM rendez_vous WHERE id_rdv = ?', [id]))[0];
  if (before) await syncCreneaux(before.id_laboratoire, String(before.date_rdv).slice(0, 10), x);
  if (after && (!before || after.id_laboratoire !== before.id_laboratoire || String(after.date_rdv) !== String(before.date_rdv))) {
    await syncCreneaux(after.id_laboratoire, String(after.date_rdv).slice(0, 10), x);
  }
}

async function deleteAppointment(id) {
  const before = (await db.query('SELECT id_laboratoire, date_rdv FROM rendez_vous WHERE id_rdv = ?', [id]))[0];
  const r = await db.exec('DELETE FROM rendez_vous WHERE id_rdv = ?', [id]);
  if (before) await syncCreneaux(before.id_laboratoire, String(before.date_rdv).slice(0, 10));
  return r;
}

const markSeen = (id) => db.exec('UPDATE rendez_vous SET nouveau = 0 WHERE id_rdv = ? AND nouveau = 1', [id]);
const markAllSeen = () => db.exec('UPDATE rendez_vous SET nouveau = 0 WHERE nouveau = 1');
const newAppointments = async () => toAppts(await db.query(`${APPT_SELECT} WHERE r.nouveau = 1 ORDER BY r.id_rdv DESC`));

module.exports = {
  listAppointments,
  listAppointmentsForUser,
  getAppointment,
  bookedMap,
  userHasSlot,
  countUserAppointmentsForDate,
  insertAppointment,
  setAppointmentItems,
  updateAppointment,
  deleteAppointment,
  syncCreneaux,
  generateCreneaux,
  markSeen,
  markAllSeen,
  newAppointments
};
