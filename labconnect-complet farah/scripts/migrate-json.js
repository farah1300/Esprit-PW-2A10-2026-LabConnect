#!/usr/bin/env node
/* ============================================================
   Import des anciennes données JSON (data/users.json, appointments.json,
   labs.json) vers la base MySQL « labconnect ».
   - À lancer UNE FOIS, idéalement AVANT le premier démarrage du serveur
     (sinon le compte admin créé automatiquement aura la priorité).
   - Ne supprime rien. Rejouable : les éléments déjà présents sont ignorés.
   Usage :  node scripts/migrate-json.js [--default-price=10]
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const { ensureSchema } = require('../config/schema');
const { emptyHours, summarizeHoraires, nowSql } = require('../utils/domain');

const arg = process.argv.find((a) => a.startsWith('--default-price='));
const DEFAULT_PRICE = arg ? Number(arg.split('=')[1]) : 10;
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8')); } catch { return []; } };
const sqlDate = (iso) => (iso ? new Date(iso).toISOString().slice(0, 19).replace('T', ' ') : nowSql());

(async () => {
  await db.init(); await ensureSchema();
  const labs = read('labs.json'), users = read('users.json'), appts = read('appointments.json');
  const stat = { labs: 0, users: 0, appts: 0, skipped: 0, placeholders: [] };
  const labMap = {}, userMap = {};

  /* --- Laboratoires + analyses --- */
  for (const l of labs) {
    let row = (await db.query('SELECT id_laboratoire FROM laboratoires WHERE email = ? OR (nom = ? AND ville = ?)', [(l.email || '').toLowerCase(), l.name, l.city]))[0];
    let id;
    if (row) id = row.id_laboratoire;
    else {
      const email = (l.email || `labo${l.id}@labconnect.tn`).toLowerCase();
      id = (await db.exec(
        `INSERT INTO laboratoires (nom, adresse, ville, telephone, email, horaires, description, latitude, longitude, image, horaires_json, creneau_minutes, capacite, domicile, actif)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [l.name, l.address, l.city, String(l.phone || '').slice(0, 20), email, summarizeHoraires(l.hours), l.description || null, l.lat ?? null, l.lng ?? null, l.image || null,
          JSON.stringify(l.hours || emptyHours()), l.slotMinutes || 30, l.capacity || 2, l.homeCollection ? 1 : 0, l.active === false ? 0 : 1])).insertId;
      stat.labs++;
    }
    labMap[l.id] = id; labMap['n:' + l.name] = id;
    for (const svc of l.services || []) {
      let a = (await db.query('SELECT id_analyse FROM analyses WHERE nom = ?', [svc]))[0];
      const aid = a ? a.id_analyse : (await db.exec('INSERT INTO analyses (nom, description, categorie) VALUES (?, NULL, ?)', [svc, 'Autres'])).insertId;
      const has = await db.query('SELECT 1 AS x FROM laboratoire_analyse WHERE id_laboratoire = ? AND id_analyse = ?', [id, aid]);
      if (!has.length) { await db.exec('INSERT INTO laboratoire_analyse (id_laboratoire, id_analyse, prix) VALUES (?, ?, ?)', [id, aid, DEFAULT_PRICE]); stat.placeholders.push(`${l.name} – ${svc}`); }
    }
  }

  /* --- Utilisateurs (les mots de passe déjà hachés sont conservés tels quels) --- */
  for (const u of users) {
    const email = String(u.email).toLowerCase();
    const ex = (await db.query('SELECT id_utilisateur FROM utilisateurs WHERE email = ?', [email]))[0];
    if (ex) { userMap[u.id] = ex.id_utilisateur; stat.skipped++; continue; }
    userMap[u.id] = (await db.exec(
      `INSERT INTO utilisateurs (nom, email, identifiant, telephone, role, actif, mot_de_passe, derniere_connexion, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [u.name, email, u.username || null, u.phone || '', u.role === 'admin' ? 'admin' : 'patient', u.active === false ? 0 : 1, u.passwordHash, u.lastLogin ? sqlDate(u.lastLogin) : null, sqlDate(u.createdAt)])).insertId;
    stat.users++;
  }

  /* --- Rendez-vous --- */
  for (const a of appts) {
    const labId = labMap[a.labId] || labMap['n:' + a.labo];
    if (!labId) { console.warn(`  ! rendez-vous #${a.id} ignoré : laboratoire « ${a.labo} » introuvable`); stat.skipped++; continue; }
    let userId = a.userId ? userMap[a.userId] : null;
    if (!userId && a.email) { const u = (await db.query('SELECT id_utilisateur FROM utilisateurs WHERE email = ?', [String(a.email).toLowerCase()]))[0]; userId = u ? u.id_utilisateur : null; }
    const dup = await db.query('SELECT id_rdv FROM rendez_vous WHERE id_laboratoire = ? AND date_rdv = ? AND COALESCE(heure, \'\') = ? AND email_patient = ? AND cree_le = ?',
      [labId, a.date, a.time || '', String(a.email).toLowerCase(), sqlDate(a.createdAt)]);
    if (dup.length) { stat.skipped++; continue; }
    const id = (await db.exec(
      `INSERT INTO rendez_vous (id_utilisateur, id_laboratoire, nom_patient, email_patient, telephone, date_rdv, heure, domicile, message, statut, nouveau, annule_par, cree_le)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, labId, a.name, String(a.email).toLowerCase(), a.phone || '', a.date, a.time || null, a.domicile ? 1 : 0, a.message || null, a.status || 'en attente', a.isNew ? 1 : 0, a.cancelledBy || null, sqlDate(a.createdAt)])).insertId;
    const an = (await db.query('SELECT id_analyse FROM analyses WHERE nom = ?', [a.exam]))[0];
    const price = an ? (await db.query('SELECT prix FROM laboratoire_analyse WHERE id_laboratoire = ? AND id_analyse = ?', [labId, an.id_analyse]))[0] : null;
    await db.exec('INSERT INTO rendez_vous_analyses (id_rdv, id_analyse, nom, prix) VALUES (?, ?, ?, ?)', [id, an ? an.id_analyse : null, a.exam || 'Analyse', price ? price.prix : 0]);
    stat.appts++;
  }

  console.log(`\nMigration terminée : ${stat.labs} laboratoire(s), ${stat.users} utilisateur(s), ${stat.appts} rendez-vous importés ; ${stat.skipped} déjà présents/ignorés.`);
  if (stat.placeholders.length) {
    console.log(`\nAttention : ${stat.placeholders.length} analyse(s) importée(s) avec un prix provisoire de ${DEFAULT_PRICE} DT (les anciennes données n'avaient pas de prix).`);
    console.log('Corrigez-les dans Admin > Laboratoires :\n  - ' + stat.placeholders.join('\n  - '));
  }
  await db.close();
})().catch((e) => { console.error('Échec de la migration :', e.message); process.exit(1); });
