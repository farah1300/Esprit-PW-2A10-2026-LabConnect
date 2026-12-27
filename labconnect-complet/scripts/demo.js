/* LabConnect – ajoute un patient de démonstration avec des résultats (données fictives).
   Usage : npm run demo      (sans effet si le patient existe déjà)
           node scripts/demo.js email mot_de_passe "Nom"   (autre patient)
   Compte créé par défaut : patient.demo@example.com / Patient@2026 – à ne pas utiliser sur un site public. */
'use strict';
const db = require('../config/database');
const { ensureSchema, seedSamples } = require('../config/schema');
const UserModel = require('../models/UserModel');
const ResultatModel = require('../models/ResultatModel');
const PaiementModel = require('../models/PaiementModel');
const { hashPassword } = require('../utils/crypto');
const { localDateStr, nowSql } = require('../utils/domain');

const [EMAIL = 'patient.demo@example.com', PASSWORD = 'Patient@2026', NOM = 'Patient Démo'] = process.argv.slice(2);
const TELEPHONE = '20000000';
const MEDECINS = ['Dr Leila Trabelsi', 'Dr Karim Mansour'];
const CARTE_TEST = { nom: 'Patient Demo', numero: '4242424242424242', expiration: '12/40', cvc: '123' };

const v = (parametre, unite, valeur, refMin, refMax, critiqueMin = null, critiqueMax = null) => ({ parametre, unite, valeur, refMin, refMax, critiqueMin, critiqueMax });
const glycemie = (x) => [v('Glycémie', 'g/L', x, 0.7, 1.1, 0.4, 2.5)];
const lipides = (total, ldl, hdl) => [v('Cholestérol total', 'g/L', total, 1.2, 2, null, 3), v('LDL', 'g/L', ldl, 0, 1.3, null, 2.2), v('HDL', 'g/L', hdl, 0.4, 0.9)];
const nfs = (hb) => [v('Hémoglobine', 'g/dL', hb, 12, 16, 7, 20), v('Leucocytes', 'G/L', 6.4, 4, 10, 1, 30), v('Plaquettes', 'G/L', 245, 150, 400, 50, 1000)];

/* [jours écoulés, début du nom de l'analyse, valeurs, compte rendu, étape finale] */
const RESULTATS = [
  [270, 'Glyc', glycemie(0.92), 'Glycémie à jeun normale.', 'paye'],
  [180, 'Glyc', glycemie(1.01), 'Glycémie à jeun normale, en légère hausse.', 'paye'],
  [170, 'Bilan lipid', lipides(2.35, 1.6, 0.42), 'Cholestérol total et LDL au-dessus de la référence. Conseils alimentaires.', 'paye'],
  [90, 'Glyc', glycemie(1.08), 'Glycémie proche de la limite haute. Contrôle conseillé dans trois mois.', 'paye'],
  [60, 'Bilan lipid', lipides(2.05, 1.35, 0.5), 'Nette amélioration. Poursuivre les mesures alimentaires.', 'paye'],
  [40, 'NFS', nfs(13.4), 'Numération sans anomalie.', 'paye'],
  [6, 'Glyc', glycemie(1.19), 'Glycémie au-dessus de la référence. Consultation conseillée.', 'publie'],
  [3, 'NFS', nfs(13.1), 'Numération sans anomalie.', 'valide'],
  [2, 'Bilan lipid', lipides(3.2, 2.1, 0.45), 'Cholestérol total très élevé, à confirmer avant la publication.', 'brouillon'],
  [1, 'Glyc', null, '', 'attente']
];

/* Saisie le jour du prélèvement, validation et publication le lendemain, paiement deux jours plus tard */
async function dater(patientId) {
  const rows = await db.query('SELECT r.id_resultat AS id, rv.date_rdv AS jour FROM resultats r JOIN rendez_vous rv ON rv.id_rdv = r.id_rdv WHERE rv.id_utilisateur = ?', [patientId]);
  for (const r of rows) {
    const apres = (heures) => new Date(Date.parse(`${r.jour}T14:00:00Z`) + heures * 3600000).toISOString().slice(0, 19).replace('T', ' ');
    const validation = 16 + (r.id % 4) * 2;
    await db.exec('UPDATE resultats SET cree_le = ?, valide_le = CASE WHEN valide_le IS NULL THEN NULL ELSE ? END, publie_le = CASE WHEN publie_le IS NULL THEN NULL ELSE ? END WHERE id_resultat = ?',
      [apres(0), apres(validation), apres(validation + 1), r.id]);
    await db.exec('UPDATE paiements SET paye_le = ? WHERE id_resultat = ?', [apres(68), r.id]);
    await db.exec('UPDATE notifications SET date_envoi = ? WHERE id_resultat = ?', [apres(validation + 1), r.id]);
  }
}

(async () => {
  await db.init();
  await ensureSchema();
  await seedSamples();
  if (await UserModel.findUserByEmail(EMAIL)) {
    console.log(`Le patient de démonstration existe déjà : ${EMAIL}`);
    await db.close();
    return;
  }
  await UserModel.createUser({ name: NOM, email: EMAIL, phone: TELEPHONE, role: 'user', active: true, passwordHash: hashPassword(PASSWORD) });
  const patient = await UserModel.findUserByEmail(EMAIL);

  let i = 0;
  for (const [jours, debut, valeurs, compteRendu, etape] of RESULTATS) {
    const a = (await db.query(
      `SELECT a.id_analyse, a.nom, la.prix, la.id_laboratoire FROM analyses a JOIN laboratoire_analyse la ON la.id_analyse = a.id_analyse
        WHERE a.nom LIKE ? ORDER BY la.id_laboratoire LIMIT 1`, [`${debut}%`]))[0];
    if (!a) { console.log(`Analyse « ${debut} » absente du catalogue : ignorée.`); continue; }
    const rdv = await db.exec(
      `INSERT INTO rendez_vous (id_utilisateur, id_laboratoire, nom_patient, email_patient, telephone, date_rdv, heure, statut, cree_le)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmé', ?)`,
      [patient.id, a.id_laboratoire, NOM, EMAIL, TELEPHONE, localDateStr(new Date(Date.now() - jours * 86400000)), '08:00', nowSql()]);
    await db.exec('INSERT INTO rendez_vous_analyses (id_rdv, id_analyse, nom, prix) VALUES (?, ?, ?, ?)', [rdv.insertId, a.id_analyse, a.nom, a.prix]);
    if (etape === 'attente') continue;
    const id = await ResultatModel.creer({ rdvId: rdv.insertId, analyseId: a.id_analyse, titre: a.nom, medecin: MEDECINS[i++ % 2], compteRendu, montant: a.prix, valeurs });
    if (etape !== 'brouillon') await ResultatModel.valider(id);
    if (etape === 'publie' || etape === 'paye') await ResultatModel.publier(id);
    if (etape === 'paye') await PaiementModel.payer(id, patient.id, CARTE_TEST);
  }
  await dater(patient.id);
  console.log(`Patient de démonstration créé : ${EMAIL}  |  Mot de passe : ${PASSWORD}`);
  await db.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
