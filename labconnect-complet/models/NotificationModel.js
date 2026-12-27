/* ============================================================
   LabConnect – Modèle Notifications patient (`notifications`)
   ============================================================ */
'use strict';

const db = require('../config/database');
const { nowSql, toIso } = require('../utils/domain');

async function createNotification(rdvId, userId, message, x = db, resultId = null) {
  const r = await x.exec(
    'INSERT INTO notifications (id_rdv, id_utilisateur, message, lu, date_envoi, id_resultat) VALUES (?, ?, ?, 0, ?, ?)',
    [rdvId, userId || null, String(message).slice(0, 255), nowSql(), resultId]
  );
  return r.insertId;
}

async function listNotificationsForUser(userId) {
  const rows = await db.query(
    `SELECT n.*, r.date_rdv, r.heure, r.statut, l.nom AS labo
       FROM notifications n
       JOIN rendez_vous r ON r.id_rdv = n.id_rdv
       JOIN laboratoires l ON l.id_laboratoire = r.id_laboratoire
      WHERE n.id_utilisateur = ? OR r.id_utilisateur = ?
      ORDER BY n.date_envoi DESC, n.id_notification DESC`,
    [userId, userId]
  );
  return rows.map((n) => ({
    id: n.id_notification,
    rdvId: n.id_rdv,
    resultId: n.id_resultat || null,
    message: n.message,
    read: !!n.lu,
    sentAt: toIso(n.date_envoi),
    date: n.date_rdv,
    time: n.heure || '',
    status: n.statut,
    labo: n.labo
  }));
}

async function countUnreadNotifications(userId) {
  const [r] = await db.query(
    `SELECT COUNT(*) AS c FROM notifications n JOIN rendez_vous r ON r.id_rdv = n.id_rdv
      WHERE (n.id_utilisateur = ? OR r.id_utilisateur = ?) AND n.lu = 0`,
    [userId, userId]
  );
  return Number(r.c);
}

async function listNotificationsForRdv(rdvId) {
  const rows = await db.query(
    'SELECT * FROM notifications WHERE id_rdv = ? ORDER BY date_envoi DESC, id_notification DESC',
    [rdvId]
  );
  return rows.map((n) => ({
    id: n.id_notification,
    rdvId: n.id_rdv,
    message: n.message,
    read: !!n.lu,
    sentAt: toIso(n.date_envoi)
  }));
}

async function markNotificationRead(notifId, userId) {
  await db.exec(
    'UPDATE notifications SET lu = 1 WHERE id_notification = ? AND (id_utilisateur = ? OR id_rdv IN (SELECT id_rdv FROM rendez_vous WHERE id_utilisateur = ?))',
    [notifId, userId, userId]
  );
}

async function markAllNotificationsRead(userId) {
  await db.exec(
    'UPDATE notifications SET lu = 1 WHERE id_utilisateur = ? OR id_rdv IN (SELECT id_rdv FROM rendez_vous WHERE id_utilisateur = ?)',
    [userId, userId]
  );
}

module.exports = {
  createNotification,
  listNotificationsForUser,
  countUnreadNotifications,
  listNotificationsForRdv,
  markNotificationRead,
  markAllNotificationsRead
};
