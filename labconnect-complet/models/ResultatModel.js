/* ============================================================
   LabConnect – Modèle Résultats
   (`resultats`, `valeurs_resultat`, `corrections_resultat`)
   Circuit : brouillon → valide → publie. Un résultat publié ne change que par une correction validée.
   ============================================================ */
'use strict';

const db = require('../config/database');
const { nowSql, toIso, localDateStr, parseDateOnly } = require('../utils/domain');
const { httpError, normText } = require('../utils/helpers');
const V = require('../utils/valeurs');
const NotificationModel = require('./NotificationModel');
const UserModel = require('./UserModel');
const LabModel = require('./LabModel');
const AnalyseModel = require('./AnalyseModel');
const AppointmentModel = require('./AppointmentModel');

const MONTANT_MIN = 0.5, MONTANT_MAX = 1000;

const SELECT = `SELECT r.*, rv.id_utilisateur, rv.id_laboratoire, rv.nom_patient, rv.email_patient, rv.date_rdv, l.nom AS labo,
    p.paye_le, p.mode AS mode_paiement, c.statut AS cor_statut, c.titre AS cor_titre, c.compte_rendu AS cor_texte, c.medecin AS cor_medecin, c.valide_le AS cor_valide_le
  FROM resultats r
  JOIN rendez_vous rv ON rv.id_rdv = r.id_rdv
  JOIN laboratoires l ON l.id_laboratoire = rv.id_laboratoire
  LEFT JOIN paiements p ON p.id_resultat = r.id_resultat
  LEFT JOIN corrections_resultat c ON c.id_resultat = r.id_resultat`;

/* ---------- Valeurs mesurées ---------- */
const num = (v) => (v === null || v === undefined ? null : Number(v));
const toValeur = (r) => ({
  parametre: r.parametre, unite: r.unite, valeur: Number(r.valeur), refMin: num(r.ref_min), refMax: num(r.ref_max),
  critiqueMin: num(r.critique_min), critiqueMax: num(r.critique_max)
});
const decrire = (v) => ({ ...v, etat: V.etat(v), niveau: V.niveau(v) });

/* Toutes les valeurs triées de la plus ancienne à la plus récente, avec leur contexte */
async function mesures(where = '', params = [], x = db) {
  const rows = await x.query(
    `SELECT v.*, r.statut, rv.id_utilisateur, rv.nom_patient, rv.date_rdv, p.paye_le
       FROM valeurs_resultat v
       JOIN resultats r ON r.id_resultat = v.id_resultat
       JOIN rendez_vous rv ON rv.id_rdv = r.id_rdv
       LEFT JOIN paiements p ON p.id_resultat = r.id_resultat
      ${where} ORDER BY rv.date_rdv, r.id_resultat, v.id`, params);
  return rows.map((r) => ({
    ...toValeur(r), resultatId: r.id_resultat, date: r.date_rdv, patientId: r.id_utilisateur, patient: r.nom_patient,
    publie: r.statut === 'publie', paye: !!r.paye_le
  }));
}
const valeursDe = (id, x = db) => mesures('WHERE v.id_resultat = ?', [id], x);

async function enregistrerValeurs(id, valeurs, x) {
  await x.exec('DELETE FROM valeurs_resultat WHERE id_resultat = ?', [id]);
  for (const v of valeurs) {
    await x.exec(
      'INSERT INTO valeurs_resultat (id_resultat, parametre, valeur, unite, ref_min, ref_max, critique_min, critique_max) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, v.parametre, v.valeur, v.unite, v.refMin, v.refMax, v.critiqueMin, v.critiqueMax]
    );
  }
}

/* ---------- Présentation ---------- */
/* Vue patient : le contenu médical n'est jamais joint ici, il est ajouté par detail() après paiement. */
function toResultat(r) {
  return {
    id: r.id_resultat, rdvId: r.id_rdv, titre: r.titre, analyse: r.analyse, medecin: r.medecin, labo: r.labo, patient: r.nom_patient,
    dateAnalyse: r.date_rdv, statut: r.statut, montant: Number(r.montant), paye: !!r.paye_le, payeLe: toIso(r.paye_le),
    valideLe: toIso(r.valide_le), publieLe: toIso(r.publie_le)
  };
}
function toResultatAdmin(r, valeurs) {
  const etats = valeurs.map(V.etat);
  return {
    ...toResultat(r), analyseId: r.id_analyse, labId: r.id_laboratoire, patientId: r.id_utilisateur, patientEmail: r.email_patient, creeLe: toIso(r.cree_le),
    critique: etats.includes('critique'), critiqueConfirmee: !!r.critique_confirme_le, horsNorme: etats.filter((e) => e !== 'normal').length,
    correction: r.cor_statut ? { statut: r.cor_statut, titre: r.cor_titre, compteRendu: r.cor_texte, medecin: r.cor_medecin } : null
  };
}

const parResultat = (liste) => liste.reduce((m, v) => m.set(v.resultatId, [...(m.get(v.resultatId) || []), v]), new Map());

/* Alertes qualité de chaque résultat : la valeur est comparée à la mesure précédente du même patient */
function alertesQualite(toutes) {
  const derniere = new Map(), alertes = new Map();
  for (const v of toutes) {
    const cle = `${v.patientId}|${normText(v.parametre)}`;
    const a = V.controler(v, v.date, derniere.get(cle));
    if (a.length) alertes.set(v.resultatId, [...(alertes.get(v.resultatId) || []), ...a]);
    derniere.set(cle, v);
  }
  return alertes;
}

async function listAdmin() {
  const [rows, toutes] = await Promise.all([db.query(`${SELECT} ORDER BY r.id_resultat DESC`), mesures()]);
  const valeurs = parResultat(toutes), alertes = alertesQualite(toutes);
  return rows.map((row) => {
    const r = { ...toResultatAdmin(row, valeurs.get(row.id_resultat) || []), alertes: alertes.get(row.id_resultat) || [] };
    /* etape : place du dossier dans le circuit (une correction en cours remet un résultat publié dans le circuit) */
    r.etape = r.correction ? r.correction.statut : r.statut;
    r.priorite = V.priorite({ ...r, ouvert: r.etape !== 'publie', critiqueConfirmee: r.critiqueConfirmee || r.statut === 'publie' });
    return r;
  });
}

async function listPourPatient(userId) {
  const [rows, valeurs] = await Promise.all([
    db.query(`${SELECT} WHERE rv.id_utilisateur = ? AND r.statut = 'publie' ORDER BY r.publie_le DESC, r.id_resultat DESC`, [userId]),
    mesures("WHERE rv.id_utilisateur = ? AND r.statut = 'publie'", [userId])
  ]);
  const groupes = parResultat(valeurs);
  /* horsNorme reste inconnu (null) tant que le résultat n'est pas réglé */
  return rows.map(toResultat).map((r) => ({ ...r, horsNorme: r.paye ? (groupes.get(r.id) || []).filter((v) => V.etat(v) !== 'normal').length : null }));
}

async function lire(id, x = db, verrou = '') {
  if (verrou) await x.query(`SELECT id_resultat FROM resultats WHERE id_resultat = ?${verrou}`, [id]);
  const row = (await x.query(`${SELECT} WHERE r.id_resultat = ?`, [id]))[0];
  if (!row) throw httpError(404, 'Résultat introuvable.');
  return row;
}

/* Détail complet. userId = null : administrateur ; sinon seulement un résultat publié de ce patient. */
async function detail(id, userId = null) {
  const row = await lire(id);
  const admin = userId === null;
  if (!admin && (row.id_utilisateur !== userId || row.statut !== 'publie')) throw httpError(404, 'Résultat introuvable.');
  const brutes = await valeursDe(id);
  const resultat = admin ? toResultatAdmin(row, brutes) : toResultat(row);
  if (!admin && !row.paye_le) return resultat;   /* paiement obligatoire avant de voir les valeurs */

  /* Le patient n'est comparé qu'à ses résultats déjà réglés : la comparaison ne contourne pas le paiement */
  const avant = new Map();
  if (row.id_utilisateur) {
    const historique = await mesures("WHERE rv.id_utilisateur = ? AND r.statut = 'publie' AND r.id_resultat <> ?", [row.id_utilisateur, id]);
    historique.filter((v) => (admin || v.paye) && (v.date < row.date_rdv || (v.date === row.date_rdv && v.resultatId < id)))
      .forEach((v) => avant.set(normText(v.parametre), v));
  }
  resultat.patientEmail = row.email_patient;
  resultat.compteRendu = row.compte_rendu;
  resultat.valeurs = brutes.map((b) => {
    const { parametre, unite, valeur, refMin, refMax, critiqueMin, critiqueMax } = b;
    return { ...decrire({ parametre, unite, valeur, refMin, refMax, critiqueMin, critiqueMax }), precedent: V.comparer(b, avant.get(normText(parametre))) };
  });
  return resultat;
}

/* ---------- Saisie ---------- */
function texte(brut, min, max, nom) {
  const t = String(brut === undefined || brut === null ? '' : brut).trim();
  if (t.length < min || t.length > max) throw httpError(400, `${nom} doit contenir de ${min} à ${max} caractères.`);
  return t;
}
function montantValide(brut) {
  const n = Number(String(brut === undefined || brut === null ? '' : brut).trim().replace(',', '.') || NaN);
  if (!Number.isFinite(n) || n < MONTANT_MIN || n > MONTANT_MAX || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) {
    throw httpError(400, `Les frais doivent être compris entre ${V.dinars(MONTANT_MIN)} et ${V.dinars(MONTANT_MAX)}.`);
  }
  return Math.round(n * 100) / 100;
}
const champs = (d) => ({
  titre: texte(d.titre, 3, 120, 'Le titre'),
  medecin: texte(d.medecin, 3, 100, 'Le nom du médecin'),
  compteRendu: texte(d.compteRendu, 5, 5000, 'Le compte rendu')
});

/* Analyses qui attendent un résultat : rendez-vous confirmés, passés ou du jour, d'un compte patient */
const analysesEnAttente = async () => (await db.query(
  `SELECT rva.id_rdv, rva.id_analyse, rva.nom, rva.prix, rv.nom_patient, rv.date_rdv, rv.id_laboratoire, l.nom AS labo
     FROM rendez_vous_analyses rva
     JOIN rendez_vous rv ON rv.id_rdv = rva.id_rdv
     JOIN laboratoires l ON l.id_laboratoire = rv.id_laboratoire
     LEFT JOIN resultats r ON r.id_rdv = rva.id_rdv AND r.id_analyse = rva.id_analyse
    WHERE rv.statut = 'confirmé' AND rv.id_utilisateur IS NOT NULL AND rva.id_analyse IS NOT NULL AND rv.date_rdv <= ? AND r.id_resultat IS NULL
    ORDER BY rv.date_rdv, rva.id`, [localDateStr()]))
  .map((r) => ({ rdvId: r.id_rdv, analyseId: r.id_analyse, analyse: r.nom, prix: Number(r.prix), patient: r.nom_patient, date: r.date_rdv, labId: r.id_laboratoire, labo: r.labo }));

/* Résultat d'une analyse du catalogue, pour un patient venu sans réservation : un rendez-vous confirmé est créé avec le résultat */
async function verifierPrelevement(d) {
  const [patient, labo, analyse] = await Promise.all([UserModel.getUser(Number(d.patientId) || 0), LabModel.getLab(Number(d.labId) || 0), AnalyseModel.getAnalyse(Number(d.analyseId) || 0)]);
  if (!patient || patient.role === 'admin') throw httpError(400, 'Choisissez un patient.');
  if (!labo) throw httpError(400, 'Choisissez un laboratoire.');
  if (!analyse) throw httpError(400, 'Choisissez une analyse.');
  const jour = parseDateOnly(String(d.date || ''));
  if (!jour) throw httpError(400, 'Indiquez la date du prélèvement.');
  if (jour.str > localDateStr()) throw httpError(400, 'Le prélèvement n’a pas encore eu lieu.');
  const deja = await db.query(
    "SELECT rva.id FROM rendez_vous_analyses rva JOIN rendez_vous rv ON rv.id_rdv = rva.id_rdv WHERE rv.id_utilisateur = ? AND rva.id_analyse = ? AND rv.date_rdv = ? AND rv.statut IN ('en attente', 'confirmé')",
    [patient.id, analyse.id, jour.str]);
  if (deja.length) throw httpError(409, 'Ce patient a déjà cette analyse à cette date.');
  return { patient, labo, analyse, date: jour.str };
}
async function creerPrelevement({ patient, labo, analyse, date }, prix, x) {
  const id = await AppointmentModel.insertAppointment({
    userId: patient.id, labId: labo.id, name: patient.name, email: patient.email, phone: patient.phone || '', date, time: null,
    items: [{ id: analyse.id, name: analyse.name, price: prix }]
  }, x);
  await x.exec("UPDATE rendez_vous SET statut = 'confirmé', nouveau = 0 WHERE id_rdv = ?", [id]);
  return id;
}

/* Le laboratoire appartient au rendez-vous : il change avec lui, sauf si un autre résultat en dépend. Renvoie true si changé. */
async function changerLabo(rdvId, actuel, labId, resultatId, x) {
  const nouveau = Number(labId) || 0;
  if (!nouveau || nouveau === actuel) return false;
  if (!await LabModel.getLab(nouveau, {}, x)) throw httpError(400, 'Choisissez un laboratoire.');
  const autres = await x.query('SELECT id_resultat FROM resultats WHERE id_rdv = ? AND id_resultat <> ?', [rdvId, resultatId]);
  if (autres.length) throw httpError(409, 'Un autre résultat vient du même rendez-vous : le laboratoire ne peut plus changer.');
  await AppointmentModel.updateAppointment(rdvId, { labId: nouveau }, x);
  return true;
}

/* d.rdvId : analyse d'un rendez-vous existant ; sinon d.patientId, d.labId et d.date */
async function creer(d) {
  const c = champs(d), montant = montantValide(d.montant), valeurs = V.validerValeurs(d.valeurs);
  const prelevement = d.rdvId ? null : await verifierPrelevement(d);
  try {
    return await db.tx(async (x) => {
      const rdvId = prelevement ? await creerPrelevement(prelevement, montant, x) : Number(d.rdvId) || 0;
      const rdv = (await x.query(`SELECT * FROM rendez_vous WHERE id_rdv = ?${db.forUpdate}`, [rdvId]))[0];
      if (!rdv || rdv.statut !== 'confirmé') throw httpError(400, 'Choisissez une analyse d’un rendez-vous confirmé.');
      if (!rdv.id_utilisateur) throw httpError(400, 'Ce rendez-vous n’est plus lié à un compte patient.');
      if (rdv.date_rdv > localDateStr()) throw httpError(400, 'Le prélèvement n’a pas encore eu lieu.');
      const ligne = (await x.query('SELECT nom FROM rendez_vous_analyses WHERE id_rdv = ? AND id_analyse = ?', [rdv.id_rdv, Number(d.analyseId) || 0]))[0];
      if (!ligne) throw httpError(400, 'Cette analyse ne fait pas partie du rendez-vous.');
      if (!prelevement) await changerLabo(rdv.id_rdv, rdv.id_laboratoire, d.labId, 0, x);
      const r = await x.exec(
        'INSERT INTO resultats (id_rdv, id_analyse, analyse, medecin, titre, compte_rendu, montant, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [rdv.id_rdv, Number(d.analyseId), ligne.nom, c.medecin, c.titre, c.compteRendu, montant, nowSql()]
      );
      await enregistrerValeurs(r.insertId, valeurs, x);
      return r.insertId;
    });
  } catch (e) {
    if (db.isDuplicate(e)) throw httpError(409, 'Cette analyse a déjà un résultat.');
    throw e;
  }
}

/* Modifie un brouillon, ou prépare une correction si le résultat est déjà publié.
   Renvoie { correction, changements } pour le journal. */
async function modifier(id, d) {
  const c = champs(d);
  return db.tx(async (x) => {
    const r = await lire(id, x, db.forUpdate);
    const changements = [['titre', r.titre, c.titre], ['médecin', r.medecin, c.medecin], ['compte rendu', r.compte_rendu, c.compteRendu]]
      .filter(([, a, b]) => a !== b).map(([nom]) => nom);
    if (r.statut === 'publie') {
      if (!changements.length) throw httpError(400, 'Aucune différence avec le résultat publié.');
      await x.exec('DELETE FROM corrections_resultat WHERE id_resultat = ?', [id]);
      await x.exec('INSERT INTO corrections_resultat (id_resultat, medecin, titre, compte_rendu) VALUES (?, ?, ?, ?)', [id, c.medecin, c.titre, c.compteRendu]);
      return { correction: true, changements };
    }
    const montant = montantValide(d.montant), valeurs = V.validerValeurs(d.valeurs);
    const signature = (l) => JSON.stringify(l.map((v) => [v.parametre, v.valeur, v.unite, v.refMin, v.refMax, v.critiqueMin, v.critiqueMax]));
    if (Number(r.montant) !== montant) changements.push(`frais (${V.dinars(r.montant)} → ${V.dinars(montant)})`);
    if (signature(await valeursDe(id, x)) !== signature(valeurs)) changements.push('valeurs mesurées');
    if (await changerLabo(r.id_rdv, r.id_laboratoire, d.labId, id, x)) changements.push('laboratoire');
    /* Toute modification redemande une validation, et la confirmation d'une valeur critique */
    await x.exec(
      `UPDATE resultats SET medecin = ?, titre = ?, compte_rendu = ?, montant = ?, statut = 'brouillon', valide_le = NULL,
        critique_confirme_le = NULL, critique_confirme_par = NULL WHERE id_resultat = ?`,
      [c.medecin, c.titre, c.compteRendu, montant, id]
    );
    await enregistrerValeurs(id, valeurs, x);
    return { correction: false, changements };
  });
}

/* ---------- Circuit de validation ---------- */
const contientCritique = (valeurs) => valeurs.some((v) => V.etat(v) === 'critique');
const notifier = (r, message, x) => NotificationModel.createNotification(r.id_rdv, r.id_utilisateur, message, x, r.id_resultat);

async function valider(id) {
  return db.tx(async (x) => {
    const r = await lire(id, x, db.forUpdate);
    if (r.statut === 'publie') {
      if (r.cor_statut !== 'brouillon') throw httpError(409, 'Aucune correction à valider pour ce résultat publié.');
      await x.exec("UPDATE corrections_resultat SET statut = 'valide', valide_le = ? WHERE id_resultat = ?", [nowSql(), id]);
      return { correction: true };
    }
    if (r.statut !== 'brouillon') throw httpError(409, 'Seul un brouillon peut être validé.');
    await x.exec("UPDATE resultats SET statut = 'valide', valide_le = ? WHERE id_resultat = ?", [nowSql(), id]);
    return { correction: false };
  });
}

async function confirmerCritique(id, adminId) {
  return db.tx(async (x) => {
    const r = await lire(id, x, db.forUpdate);
    if (r.statut === 'publie') throw httpError(409, 'Ce résultat est déjà publié.');
    const critiques = (await valeursDe(id, x)).filter((v) => V.etat(v) === 'critique');
    if (!critiques.length) throw httpError(409, 'Ce résultat ne contient aucune valeur critique.');
    await x.exec('UPDATE resultats SET critique_confirme_le = ?, critique_confirme_par = ? WHERE id_resultat = ?', [nowSql(), adminId, id]);
    return critiques.map((v) => `${v.parametre} : ${V.nb(v.valeur)} ${v.unite}`.trim()).join(' ; ');
  });
}

async function publier(id) {
  return db.tx(async (x) => {
    const r = await lire(id, x, db.forUpdate);
    if (r.statut === 'publie') {
      if (r.cor_statut !== 'valide') throw httpError(409, 'Validez la correction avant de la publier.');
      await x.exec('UPDATE resultats SET titre = ?, compte_rendu = ?, medecin = ?, valide_le = ?, publie_le = ? WHERE id_resultat = ?',
        [r.cor_titre, r.cor_texte, r.cor_medecin, r.cor_valide_le, nowSql(), id]);
      await x.exec('DELETE FROM corrections_resultat WHERE id_resultat = ?', [id]);
      await notifier(r, `Votre résultat « ${r.cor_titre} » a été corrigé : la version à jour est disponible.`, x);
      return { correction: true };
    }
    if (r.statut !== 'valide') throw httpError(409, 'Validez le résultat avant de le publier.');
    if (!r.critique_confirme_le && contientCritique(await valeursDe(id, x))) {
      throw httpError(409, 'Valeur critique : confirmez-la explicitement avant la publication.');
    }
    await x.exec("UPDATE resultats SET statut = 'publie', publie_le = ? WHERE id_resultat = ?", [nowSql(), id]);
    await notifier(r, `Votre résultat « ${r.titre} » est disponible. Frais à régler pour le consulter : ${V.dinars(r.montant)}.`, x);
    return { correction: false };
  });
}

async function supprimer(id) {
  return db.tx(async (x) => {
    const r = await lire(id, x, db.forUpdate);
    if (r.paye_le) throw httpError(409, 'Ce résultat est payé : il ne peut plus être supprimé.');
    await x.exec('DELETE FROM notifications WHERE id_resultat = ?', [id]);
    await x.exec('DELETE FROM resultats WHERE id_resultat = ?', [id]);
    return { titre: r.titre, patient: r.nom_patient };
  });
}

/* ---------- Évolution des valeurs ---------- */
function series(liste) {
  const map = new Map();
  for (const v of liste) {
    const cle = `${v.patientId}|${normText(v.parametre)}`;
    const s = map.get(cle) || { patientId: v.patientId, patient: v.patient, parametre: v.parametre, points: [] };
    Object.assign(s, { unite: v.unite, refMin: v.refMin, refMax: v.refMax, critiqueMin: v.critiqueMin, critiqueMax: v.critiqueMax });
    s.points.push({ resultatId: v.resultatId, date: v.date, valeur: v.valeur, etat: V.etat(v), niveau: V.niveau(v) });
    map.set(cle, s);
  }
  return [...map.values()].map((s) => {
    const prevision = V.prevision(s.points, s.refMin, s.refMax, s.parametre, s.unite);
    if (prevision.disponible) prevision.etat = V.etat({ ...s, valeur: prevision.valeurPrevue });
    return { ...s, prevision };
  });
}

/* Seulement les résultats publiés et réglés du patient */
const evolution = async (userId) =>
  series((await mesures("WHERE rv.id_utilisateur = ? AND r.statut = 'publie'", [userId])).filter((v) => v.paye));

module.exports = {
  montantValide, listAdmin, listPourPatient, detail, lire, valeursDe, analysesEnAttente, creer, modifier,
  valider, confirmerCritique, publier, supprimer, evolution, mesures, series
};
