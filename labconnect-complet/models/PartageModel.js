/* ============================================================
   LabConnect – Modèle Partage d'un résultat avec un médecin (`partages_resultat`)
   Le jeton n'est montré qu'une fois : la base ne garde que son empreinte SHA-256.
   ============================================================ */
'use strict';

const crypto = require('crypto');
const db = require('../config/database');
const { nowSql, inSql, toIso } = require('../utils/domain');
const { httpError } = require('../utils/helpers');
const ResultatModel = require('./ResultatModel');

const DUREES = { 24: '24 heures', 72: '3 jours', 168: '7 jours' };
const MAX_ACTIFS = 5;
const empreinte = (jeton) => crypto.createHash('sha256').update(jeton).digest('hex');

async function creer(id, userId, { destinataire, duree } = {}) {
  const nom = String(destinataire || '').trim();
  if (!/^[\p{L}.' -]{2,100}$/u.test(nom)) throw httpError(400, 'Indiquez le nom du médecin (2 à 100 lettres).');
  if (!Object.hasOwn(DUREES, String(duree))) throw httpError(400, 'Choisissez une durée de partage valide.');
  const r = await ResultatModel.detail(id, userId);
  if (!r.paye) throw httpError(402, 'Réglez les frais du résultat avant de le partager.');
  const [{ c }] = await db.query('SELECT COUNT(*) AS c FROM partages_resultat WHERE id_resultat = ? AND revoque_le IS NULL AND expire_le > ?', [id, nowSql()]);
  if (Number(c) >= MAX_ACTIFS) throw httpError(409, `Vous avez déjà ${MAX_ACTIFS} liens actifs pour ce résultat : révoquez-en un.`);
  const jeton = crypto.randomBytes(32).toString('hex');
  const expire = inSql(Number(duree) * 3600000);
  await db.exec('INSERT INTO partages_resultat (id_resultat, jeton_hash, destinataire, cree_le, expire_le) VALUES (?, ?, ?, ?, ?)', [id, empreinte(jeton), nom, nowSql(), expire]);
  return { jeton, destinataire: nom, expireLe: toIso(expire), duree: DUREES[duree] };
}

const SELECT_PATIENT = `SELECT s.*, r.titre FROM partages_resultat s JOIN resultats r ON r.id_resultat = s.id_resultat
  JOIN rendez_vous rv ON rv.id_rdv = r.id_rdv WHERE rv.id_utilisateur = ?`;

const lister = async (userId) => (await db.query(`${SELECT_PATIENT} ORDER BY s.id_partage DESC LIMIT 50`, [userId])).map((s) => ({
  id: s.id_partage, resultatId: s.id_resultat, titre: s.titre, destinataire: s.destinataire, creeLe: toIso(s.cree_le), expireLe: toIso(s.expire_le),
  consultations: s.consultations, derniereConsultation: toIso(s.derniere_consultation),
  etat: s.revoque_le ? 'revoque' : s.expire_le <= nowSql() ? 'expire' : 'actif'
}));

async function revoquer(id, userId) {
  const s = (await db.query(`${SELECT_PATIENT} AND s.id_partage = ?`, [userId, id]))[0];
  if (!s) throw httpError(404, 'Lien de partage introuvable.');
  if (!s.revoque_le) await db.exec('UPDATE partages_resultat SET revoque_le = ? WHERE id_partage = ?', [nowSql(), id]);
  return { resultatId: s.id_resultat, destinataire: s.destinataire };
}

/* Consultation publique par le lien : lecture seule, sans e-mail ni information de paiement */
async function consulter(jeton) {
  const s = /^[0-9a-f]{64}$/.test(String(jeton || ''))
    ? (await db.query('SELECT * FROM partages_resultat WHERE jeton_hash = ?', [empreinte(jeton)]))[0] : null;
  if (!s) throw httpError(404, 'Lien de partage invalide.');
  if (s.revoque_le) throw httpError(410, 'Ce lien a été révoqué par le patient.');
  if (s.expire_le <= nowSql()) throw httpError(410, 'Ce lien a expiré.');
  const row = await ResultatModel.lire(s.id_resultat);
  if (!row.id_utilisateur) throw httpError(404, 'Lien de partage invalide.');   /* sans patient, detail() donnerait la vue administrateur */
  const r = await ResultatModel.detail(s.id_resultat, row.id_utilisateur);
  await db.exec('UPDATE partages_resultat SET consultations = consultations + 1, derniere_consultation = ? WHERE id_partage = ?', [nowSql(), s.id_partage]);
  return {
    resultatId: r.id, destinataire: s.destinataire, expireLe: toIso(s.expire_le), patient: r.patient, titre: r.titre, analyse: r.analyse,
    medecin: r.medecin, labo: r.labo, dateAnalyse: r.dateAnalyse, publieLe: r.publieLe, compteRendu: r.compteRendu, valeurs: r.valeurs
  };
}

module.exports = { creer, lister, revoquer, consulter };
