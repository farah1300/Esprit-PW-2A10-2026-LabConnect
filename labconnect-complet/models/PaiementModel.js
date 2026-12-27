/* ============================================================
   LabConnect – Modèle Paiements des résultats (`paiements`), en dinars
   Mode démonstration : aucune somme n'est débitée et aucune donnée de carte n'est enregistrée.
   ============================================================ */
'use strict';

const db = require('../config/database');
const { nowSql, inSql, toIso } = require('../utils/domain');
const { httpError } = require('../utils/helpers');
const { dinars } = require('../utils/valeurs');
const ResultatModel = require('./ResultatModel');
const NotificationModel = require('./NotificationModel');

const CARTE_ACCEPTEE = '4242424242424242';
const CARTE_REFUSEE = '4000000000000002';

/* Mêmes règles que lc-paiement.js, revérifiées côté serveur */
function verifierCarteTest(carte) {
  const c = carte && typeof carte === 'object' ? carte : {};
  const numero = String(c.numero || '').replace(/[\s-]/g, '');
  const exp = /^(\d{1,2})\s*\/\s*(\d{2}|\d{4})$/.exec(String(c.expiration || '').trim());
  if (!/^[\p{L}' -]{2,60}$/u.test(String(c.nom || '').trim())) throw httpError(400, 'Saisissez le nom du titulaire (lettres uniquement).');
  if (!/^\d{16}$/.test(numero)) throw httpError(400, 'Le numéro de carte doit contenir 16 chiffres.');
  if (!exp || Number(exp[1]) < 1 || Number(exp[1]) > 12) throw httpError(400, 'Date d’expiration invalide (exemple : 12/28).');
  if (new Date(2000 + Number(exp[2].slice(-2)), Number(exp[1]), 1) <= new Date()) throw httpError(400, 'Cette carte est expirée.');
  if (!/^\d{3}$/.test(String(c.cvc || ''))) throw httpError(400, 'Le code de sécurité (CVC) doit contenir 3 chiffres.');
  if (numero === CARTE_REFUSEE) throw httpError(402, 'Paiement refusé par la banque (carte de test refusée).');
  if (numero !== CARTE_ACCEPTEE) throw httpError(400, 'Mode démonstration : utilisez la carte de test 4242 4242 4242 4242.');
}

/* montantVu : prix affiché au patient. S'il a changé entre-temps, rien n'est payé et le patient voit le nouveau prix. */
async function payer(id, userId, carte, montantVu) {
  const r = await ResultatModel.detail(id, userId);
  if (r.paye) return { dejaPaye: true, montant: r.montant };
  verifierCarteTest(carte);
  try {
    /* Montant relu en base, ligne verrouillée : celui envoyé par le navigateur sert seulement à détecter un changement */
    r.montant = await db.tx(async (x) => {
      const montant = Number((await ResultatModel.lire(id, x, db.forUpdate)).montant);
      if (montantVu !== undefined && Number(montantVu) !== montant) throw httpError(409, `Le prix a changé : ${dinars(montant)}. Actualisez la page avant de payer.`);
      await x.exec("INSERT INTO paiements (id_resultat, montant, mode, paye_le) VALUES (?, ?, 'demo', ?)", [id, montant, nowSql()]);
      return montant;
    });
  } catch (e) {
    if (db.isDuplicate(e)) return { dejaPaye: true, montant: r.montant };   /* double clic */
    throw e;
  }
  return { dejaPaye: false, montant: r.montant, titre: r.titre };
}

/* Tous les résultats, avec leur état : 'paye', 'impaye' (publié) ou 'facturer' (pas encore publié) */
const lister = async () => (await db.query(
  `SELECT r.id_resultat, r.titre, r.statut, r.montant, r.publie_le, rv.nom_patient, rv.email_patient, p.paye_le,
      (SELECT MAX(j.cree_le) FROM journal_securite j WHERE j.id_resultat = r.id_resultat AND j.action = 'payment_reminder') AS relance_le
     FROM resultats r JOIN rendez_vous rv ON rv.id_rdv = r.id_rdv LEFT JOIN paiements p ON p.id_resultat = r.id_resultat
    ORDER BY (r.statut = 'publie' AND p.paye_le IS NULL) DESC, COALESCE(p.paye_le, r.publie_le, r.cree_le) DESC, r.id_resultat DESC`))
  .map((r) => ({
    id: r.id_resultat, titre: r.titre, montant: Number(r.montant), patient: r.nom_patient, email: r.email_patient,
    publieLe: toIso(r.publie_le), etat: r.paye_le ? 'paye' : r.statut === 'publie' ? 'impaye' : 'facturer', payeLe: toIso(r.paye_le), relanceLe: toIso(r.relance_le)
  }));

/* Change seulement le prix d'un résultat pas encore payé. Son étape, ses valeurs et son compte rendu restent identiques. */
async function changerMontant(id, brut) {
  const montant = ResultatModel.montantValide(brut);
  return db.tx(async (x) => {
    const r = await ResultatModel.lire(id, x, db.forUpdate);
    const ancien = Number(r.montant);
    if (r.paye_le) throw httpError(409, 'Ce résultat est déjà payé : son prix ne peut plus changer.');
    if (ancien === montant) throw httpError(400, 'Le prix est identique.');
    await x.exec('UPDATE resultats SET montant = ? WHERE id_resultat = ?', [montant, id]);
    if (r.statut === 'publie') {
      await NotificationModel.createNotification(r.id_rdv, r.id_utilisateur, `Le prix de votre résultat « ${r.titre} » a changé : ${dinars(montant)} au lieu de ${dinars(ancien)}.`, x, id);
    }
    return `prix (${dinars(ancien)} → ${dinars(montant)})`;
  });
}

/* Rappel au patient, au plus une fois par 24 h */
async function relancer(id) {
  const r = await ResultatModel.lire(id);
  if (r.statut !== 'publie') throw httpError(409, 'Seul un résultat publié peut être relancé.');
  if (r.paye_le) throw httpError(409, 'Ce résultat est déjà payé.');
  const recents = await db.query("SELECT id FROM journal_securite WHERE id_resultat = ? AND action = 'payment_reminder' AND cree_le > ?", [id, inSql(-86400000)]);
  if (recents.length) throw httpError(409, 'Ce patient a déjà été relancé il y a moins de 24 h.');
  await NotificationModel.createNotification(r.id_rdv, r.id_utilisateur,
    `Rappel : ${dinars(r.montant)} à régler pour consulter votre résultat « ${r.titre} ».`, db, id);
  return `${r.titre} (${r.nom_patient})`;
}

module.exports = { payer, lister, changerMontant, relancer };
