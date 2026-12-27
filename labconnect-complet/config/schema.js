/* ============================================================
   LabConnect – Schéma de la base « labconnect » + migrations douces
   - Compatible avec les tables PHP existantes (`utilisateurs`, `roles`,
     `laboratoires`, `analyses`, `laboratoire_analyse`) ainsi qu'avec
     une base fraîche ou SQLite (tests).
   ============================================================ */
'use strict';
const db = require('./database');
const { parseHoraires, summarizeHoraires, emptyHours } = require('../utils/domain');

function ddl(userPk = 'id_utilisateur') {
  const sqlite = db.dialect === 'sqlite';
  const PK = sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT AUTO_INCREMENT PRIMARY KEY';
  const ENG = sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
  return [
    `CREATE TABLE IF NOT EXISTS laboratoires (
      id_laboratoire INT NOT NULL, nom VARCHAR(120) NOT NULL, adresse VARCHAR(255) NOT NULL, ville VARCHAR(80) NOT NULL,
      telephone VARCHAR(20) NOT NULL, email VARCHAR(120) NOT NULL UNIQUE, horaires VARCHAR(120) NULL, description TEXT NULL,
      latitude DECIMAL(10,7) NULL, longitude DECIMAL(10,7) NULL, image VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE (nom, ville)
    )${ENG}`.replace('id_laboratoire INT NOT NULL', 'id_laboratoire ' + PK),
    `CREATE TABLE IF NOT EXISTS analyses (
      id_analyse ${PK}, nom VARCHAR(120) NOT NULL UNIQUE, description TEXT NULL, categorie VARCHAR(80) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS laboratoire_analyse (
      id_laboratoire INT NOT NULL, id_analyse INT NOT NULL, prix DECIMAL(8,2) NOT NULL,
      PRIMARY KEY (id_laboratoire, id_analyse), CONSTRAINT chk_prix_positif CHECK (prix > 0),
      CONSTRAINT fk_la_laboratoire FOREIGN KEY (id_laboratoire) REFERENCES laboratoires(id_laboratoire) ON DELETE CASCADE,
      CONSTRAINT fk_la_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE CASCADE
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS utilisateurs (
      id_utilisateur ${PK}, nom VARCHAR(100) NOT NULL, email VARCHAR(150) NOT NULL UNIQUE, identifiant VARCHAR(50) NULL UNIQUE,
      telephone VARCHAR(30) NOT NULL DEFAULT '', role VARCHAR(20) NOT NULL DEFAULT 'patient', actif TINYINT NOT NULL DEFAULT 1,
      mot_de_passe VARCHAR(255) NOT NULL, version_session INT NOT NULL DEFAULT 1, tentatives_echec INT NOT NULL DEFAULT 0,
      verrouille_jusqua DATETIME NULL, derniere_connexion DATETIME NULL, cree_le DATETIME NOT NULL
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS rendez_vous (
      id_rdv ${PK}, id_utilisateur INT NULL, id_laboratoire INT NOT NULL, nom_patient VARCHAR(100) NOT NULL, email_patient VARCHAR(150) NOT NULL,
      telephone VARCHAR(30) NOT NULL DEFAULT '', date_rdv DATE NOT NULL, heure CHAR(5) NULL, domicile TINYINT NOT NULL DEFAULT 0, message TEXT NULL,
      ordonnance VARCHAR(255) NULL, motif_refus VARCHAR(255) NULL,
      statut VARCHAR(20) NOT NULL DEFAULT 'en attente', nouveau TINYINT NOT NULL DEFAULT 0, annule_par VARCHAR(20) NULL,
      cree_le DATETIME NOT NULL, modifie_le DATETIME NULL,
      CONSTRAINT fk_rdv_utilisateur FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(${userPk}) ON DELETE SET NULL,
      CONSTRAINT fk_rdv_laboratoire FOREIGN KEY (id_laboratoire) REFERENCES laboratoires(id_laboratoire) ON DELETE RESTRICT
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS rendez_vous_analyses (
      id ${PK}, id_rdv INT NOT NULL, id_analyse INT NULL, nom VARCHAR(120) NOT NULL, prix DECIMAL(8,2) NOT NULL DEFAULT 0,
      CONSTRAINT fk_rva_rdv FOREIGN KEY (id_rdv) REFERENCES rendez_vous(id_rdv) ON DELETE CASCADE,
      CONSTRAINT fk_rva_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE SET NULL
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id_notification ${PK}, id_rdv INT NOT NULL, id_utilisateur INT NULL, message VARCHAR(255) NOT NULL,
      lu TINYINT NOT NULL DEFAULT 0, date_envoi DATETIME NOT NULL,
      CONSTRAINT fk_notif_rdv FOREIGN KEY (id_rdv) REFERENCES rendez_vous(id_rdv) ON DELETE CASCADE,
      CONSTRAINT fk_notif_user FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(${userPk}) ON DELETE CASCADE
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS reinitialisations_mdp (
      id ${PK}, id_utilisateur INT NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE, expire_le DATETIME NOT NULL, utilise_le DATETIME NULL,
      ip VARCHAR(45) NULL, cree_le DATETIME NOT NULL,
      CONSTRAINT fk_rmdp_utilisateur FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(${userPk}) ON DELETE CASCADE
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS journal_securite (
      id ${PK}, id_utilisateur INT NULL, action VARCHAR(50) NOT NULL, details VARCHAR(255) NULL, ip VARCHAR(45) NULL, cree_le DATETIME NOT NULL
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS creneau (
      id_creneau ${PK}, id_laboratoire INT NOT NULL, date_creneau DATE NOT NULL, heure_debut TIME NOT NULL, heure_fin TIME NOT NULL,
      capacite INT NOT NULL DEFAULT 1, statut VARCHAR(20) NOT NULL DEFAULT 'disponible',
      CONSTRAINT uq_creneau UNIQUE (id_laboratoire, date_creneau, heure_debut),
      CONSTRAINT fk_creneau_laboratoire FOREIGN KEY (id_laboratoire) REFERENCES laboratoires(id_laboratoire) ON DELETE CASCADE
    )${ENG}`,
    /* Module Laboratoires : panier du patient et historique des tarifs */
    `CREATE TABLE IF NOT EXISTS panier_analyses (
      id_utilisateur INT NOT NULL, id_analyse INT NOT NULL, ajoute_le DATETIME NOT NULL,
      PRIMARY KEY (id_utilisateur, id_analyse),
      CONSTRAINT fk_panier_utilisateur FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(${userPk}) ON DELETE CASCADE,
      CONSTRAINT fk_panier_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE CASCADE
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS historique_prix (
      id_historique ${PK}, id_laboratoire INT NOT NULL, id_analyse INT NOT NULL,
      ancien_prix DECIMAL(8,2) NULL, nouveau_prix DECIMAL(8,2) NULL, id_utilisateur INT NULL, cree_le DATETIME NOT NULL,
      CONSTRAINT fk_hp_laboratoire FOREIGN KEY (id_laboratoire) REFERENCES laboratoires(id_laboratoire) ON DELETE CASCADE,
      CONSTRAINT fk_hp_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE CASCADE,
      CONSTRAINT fk_hp_utilisateur FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(${userPk}) ON DELETE SET NULL
    )${ENG}`,
    /* Module Résultats : un résultat par analyse d'un rendez-vous confirmé.
       Le patient, le laboratoire et la date viennent du rendez-vous : ils ne sont pas recopiés ici. */
    `CREATE TABLE IF NOT EXISTS medecins (
      id_medecin ${PK}, nom VARCHAR(100) NOT NULL UNIQUE, specialite VARCHAR(100) NOT NULL DEFAULT ''
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS resultats (
      id_resultat ${PK}, id_rdv INT NOT NULL, id_analyse INT NULL, analyse VARCHAR(120) NOT NULL, medecin VARCHAR(100) NOT NULL,
      titre VARCHAR(120) NOT NULL, compte_rendu TEXT NOT NULL, statut VARCHAR(20) NOT NULL DEFAULT 'brouillon', montant DECIMAL(8,2) NOT NULL,
      cree_le DATETIME NOT NULL, valide_le DATETIME NULL, publie_le DATETIME NULL, critique_confirme_le DATETIME NULL, critique_confirme_par INT NULL,
      CONSTRAINT uq_resultat_analyse UNIQUE (id_rdv, id_analyse),
      CONSTRAINT fk_res_rdv FOREIGN KEY (id_rdv) REFERENCES rendez_vous(id_rdv) ON DELETE RESTRICT,
      CONSTRAINT fk_res_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE SET NULL,
      CONSTRAINT fk_res_confirme FOREIGN KEY (critique_confirme_par) REFERENCES utilisateurs(${userPk}) ON DELETE SET NULL
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS valeurs_resultat (
      id ${PK}, id_resultat INT NOT NULL, parametre VARCHAR(80) NOT NULL, valeur DECIMAL(10,3) NOT NULL, unite VARCHAR(20) NOT NULL DEFAULT '',
      ref_min DECIMAL(10,3) NULL, ref_max DECIMAL(10,3) NULL, critique_min DECIMAL(10,3) NULL, critique_max DECIMAL(10,3) NULL,
      CONSTRAINT fk_val_resultat FOREIGN KEY (id_resultat) REFERENCES resultats(id_resultat) ON DELETE CASCADE
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS corrections_resultat (
      id_resultat INT NOT NULL PRIMARY KEY, medecin VARCHAR(100) NOT NULL, titre VARCHAR(120) NOT NULL, compte_rendu TEXT NOT NULL,
      statut VARCHAR(20) NOT NULL DEFAULT 'brouillon', valide_le DATETIME NULL,
      CONSTRAINT fk_cor_resultat FOREIGN KEY (id_resultat) REFERENCES resultats(id_resultat) ON DELETE CASCADE
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS paiements (
      id_resultat INT NOT NULL PRIMARY KEY, montant DECIMAL(8,2) NOT NULL, mode VARCHAR(20) NOT NULL DEFAULT 'demo', paye_le DATETIME NOT NULL,
      CONSTRAINT fk_pay_resultat FOREIGN KEY (id_resultat) REFERENCES resultats(id_resultat) ON DELETE RESTRICT
    )${ENG}`,
    `CREATE TABLE IF NOT EXISTS partages_resultat (
      id_partage ${PK}, id_resultat INT NOT NULL, jeton_hash CHAR(64) NOT NULL UNIQUE, destinataire VARCHAR(100) NOT NULL,
      cree_le DATETIME NOT NULL, expire_le DATETIME NOT NULL, revoque_le DATETIME NULL, consultations INT NOT NULL DEFAULT 0, derniere_consultation DATETIME NULL,
      CONSTRAINT fk_par_resultat FOREIGN KEY (id_resultat) REFERENCES resultats(id_resultat) ON DELETE CASCADE
    )${ENG}`
  ];
}

const EXTRA_COLUMNS = [
  ['utilisateurs', 'identifiant', 'VARCHAR(50) NULL UNIQUE'],
  ['utilisateurs', 'version_session', 'INT NOT NULL DEFAULT 1'],
  ['utilisateurs', 'tentatives_echec', 'INT NOT NULL DEFAULT 0'],
  ['utilisateurs', 'verrouille_jusqua', 'DATETIME NULL'],
  ['utilisateurs', 'derniere_connexion', 'DATETIME NULL'],
  ['laboratoires', 'horaires_json', 'TEXT NULL'],
  ['laboratoires', 'creneau_minutes', 'INT NOT NULL DEFAULT 30'],
  ['laboratoires', 'capacite', 'INT NOT NULL DEFAULT 2'],
  ['laboratoires', 'domicile', 'TINYINT NOT NULL DEFAULT 0'],
  ['laboratoires', 'actif', 'TINYINT NOT NULL DEFAULT 1'],
  ['laboratoires', 'version', 'INT NOT NULL DEFAULT 1'],
  ['analyses', 'a_jeun', 'TINYINT NOT NULL DEFAULT 0'],
  ['analyses', 'actif', 'TINYINT NOT NULL DEFAULT 1'],
  ['rendez_vous', 'ordonnance', 'VARCHAR(255) NULL'],
  ['rendez_vous', 'motif_refus', 'VARCHAR(255) NULL'],
  /* Les notifications et le journal existants servent aussi aux résultats */
  ['notifications', 'id_resultat', 'INT NULL'],
  ['journal_securite', 'id_resultat', 'INT NULL']
];

const INDEXES = [
  'CREATE INDEX idx_rdv_lab_date ON rendez_vous (id_laboratoire, date_rdv)',
  'CREATE INDEX idx_rdv_user ON rendez_vous (id_utilisateur)',
  'CREATE INDEX idx_rdv_statut ON rendez_vous (statut)',
  'CREATE INDEX idx_notif_user_lu ON notifications (id_utilisateur, lu)',
  'CREATE INDEX idx_notif_rdv ON notifications (id_rdv)',
  'CREATE INDEX idx_journal_date ON journal_securite (cree_le)',
  'CREATE INDEX idx_creneau_date ON creneau (date_creneau, statut)',
  'CREATE INDEX idx_resultat_statut ON resultats (statut)',
  'CREATE INDEX idx_journal_resultat ON journal_securite (id_resultat)'
];

const SAMPLE_LABS = [
  { nom: 'Laboratoire Avicenne', adresse: '12 Avenue Habib Bourguiba', ville: 'Tunis', telephone: '71234567', email: 'contact@avicenne-labo.tn', horaires: 'Lun-Sam 7h30-17h', description: "Laboratoire d'analyses médicales au centre de Tunis, résultats en 24h.", lat: 36.8065, lng: 10.1815, image: 'assets/images/lab-1.jpg', domicile: 1 },
  { nom: 'Laboratoire El Manar', adresse: '5 Rue de la Liberté', ville: 'Sousse', telephone: '73456789', email: 'info@elmanar-labo.tn', horaires: 'Lun-Ven 8h-16h', description: 'Prélèvements sans rendez-vous.', lat: 35.8256, lng: 10.6084, image: 'assets/images/lab-2.jpg', domicile: 1 },
  { nom: 'Laboratoire Ibn Sina', adresse: '27 Avenue de la République', ville: 'Sfax', telephone: '74234567', email: 'contact@ibnsina-labo.tn', horaires: 'Lun-Sam 7h-18h', description: null, lat: 34.7406, lng: 10.7603, image: 'assets/images/lab-3.jpg', domicile: 0 },
  { nom: 'Laboratoire Carthage', adresse: '3 Rue du Lac Biwa', ville: 'Tunis', telephone: '71987654', email: 'accueil@carthage-labo.tn', horaires: 'Lun-Sam 7h-19h', description: 'Ouvert le samedi après-midi.', lat: 36.8528, lng: 10.3233, image: null, domicile: 0 }
];
const SAMPLE_ANALYSES = [
  ['NFS (Numération formule sanguine)', 'Hémogramme complet', 'Hématologie'], ['Ferritine', 'Dosage des réserves en fer', 'Hématologie'],
  ['Glycémie à jeun', 'Dosage du glucose sanguin', 'Biochimie'], ['Bilan lipidique', 'Cholestérol total, HDL, LDL, triglycérides', 'Biochimie'],
  ['Vitamine D', 'Dosage de la 25-OH vitamine D', 'Biochimie'], ['TSH', 'Fonction thyroïdienne', 'Hormonologie'], ['CRP', 'Protéine C réactive (inflammation)', 'Immunologie']
];
const SAMPLE_PRICES = {
  'contact@avicenne-labo.tn': [['NFS (Numération formule sanguine)', 12], ['Glycémie à jeun', 5.5], ['Bilan lipidique', 25], ['TSH', 30]],
  'info@elmanar-labo.tn': [['NFS (Numération formule sanguine)', 10], ['Glycémie à jeun', 6], ['Bilan lipidique', 22.5]],
  'contact@ibnsina-labo.tn': [['NFS (Numération formule sanguine)', 13.5], ['Ferritine', 20], ['Vitamine D', 45]],
  'accueil@carthage-labo.tn': [['Glycémie à jeun', 5], ['Vitamine D', 42], ['CRP', 15], ['TSH', 28]]
};

async function detectUserMeta() {
  const hasId = await db.columnExists('utilisateurs', 'id');
  const hasIdUtilisateur = await db.columnExists('utilisateurs', 'id_utilisateur');
  const pk = (hasId && !hasIdUtilisateur) ? 'id' : 'id_utilisateur';
  const hasPrenom = await db.columnExists('utilisateurs', 'prenom');
  const hasIdRole = await db.columnExists('utilisateurs', 'id_role');
  const activeCol = (await db.columnExists('utilisateurs', 'statut')) ? 'statut' : 'actif';
  const createdCol = (await db.columnExists('utilisateurs', 'date_creation')) ? 'date_creation' : 'cree_le';
  return { pk, hasPrenom, hasIdRole, activeCol, createdCol };
}

/* Les tables créées par l'ancien module PHP ont des identifiants UNSIGNED : MySQL refuserait
   les clés étrangères de cette application. On l'explique clairement au lieu d'échouer plus loin. */
async function checkLegacyTables() {
  if (db.dialect !== 'mysql') return;
  const rows = await db.query(
    "SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'laboratoires' AND COLUMN_NAME = 'id_laboratoire'"
  );
  if (rows.length && /unsigned/i.test(rows[0].t)) {
    throw new Error('Cette base contient les tables de l’ancien module PHP, incompatibles. Choisissez une autre base dans .env, par exemple DB_NAME=labconnect_app (elle sera créée automatiquement).');
  }
}

async function ensureSchema() {
  await checkLegacyTables();

  // Crée d'abord les tables de base si absentes pour détecter le schéma utilisateurs existant
  const baseStmts = ddl('id_utilisateur').slice(0, 4);
  for (const sql of baseStmts) await db.exec(sql);

  const meta = await detectUserMeta();
  db.userMeta = meta;

  for (const sql of ddl(meta.pk)) await db.exec(sql);
  for (const [t, c, def] of EXTRA_COLUMNS) {
    if (!(await db.columnExists(t, c))) await db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`);
  }
  for (const sql of INDEXES) {
    try { await db.exec(sql); } catch (e) { /* index déjà présent */ }
  }

  const labs = await db.query('SELECT id_laboratoire, horaires FROM laboratoires WHERE horaires_json IS NULL');
  for (const l of labs) {
    const hours = parseHoraires(l.horaires) || (() => { const h = emptyHours(); ['mon', 'tue', 'wed', 'thu', 'fri'].forEach((d) => { h[d] = { open: '08:00', close: '17:00' }; }); return h; })();
    await db.exec('UPDATE laboratoires SET horaires_json = ? WHERE id_laboratoire = ?', [JSON.stringify(hours), l.id_laboratoire]);
    if (!l.horaires) await db.exec('UPDATE laboratoires SET horaires = ? WHERE id_laboratoire = ?', [summarizeHoraires(hours), l.id_laboratoire]);
  }
  return meta;
}

async function seedSamples() {
  const [{ c: nLabs }] = await db.query('SELECT COUNT(*) AS c FROM laboratoires');
  const [{ c: nAn }] = await db.query('SELECT COUNT(*) AS c FROM analyses');
  if (nAn === 0) for (const [nom, desc, cat] of SAMPLE_ANALYSES) await db.exec('INSERT INTO analyses (nom, description, categorie) VALUES (?, ?, ?)', [nom, desc, cat]);
  if (nAn === 0) await db.exec("UPDATE analyses SET a_jeun = 1 WHERE nom IN ('Glycémie à jeun', 'Bilan lipidique')");
  if (nLabs > 0) return;
  for (const l of SAMPLE_LABS) {
    const hours = parseHoraires(l.horaires);
    const r = await db.exec(
      `INSERT INTO laboratoires (nom, adresse, ville, telephone, email, horaires, description, latitude, longitude, image, horaires_json, domicile)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [l.nom, l.adresse, l.ville, l.telephone, l.email, l.horaires, l.description, l.lat, l.lng, l.image, JSON.stringify(hours), l.domicile]);
    for (const [an, prix] of SAMPLE_PRICES[l.email] || []) {
      const a = (await db.query('SELECT id_analyse FROM analyses WHERE nom = ?', [an]))[0];
      if (a) await db.exec('INSERT INTO laboratoire_analyse (id_laboratoire, id_analyse, prix) VALUES (?, ?, ?)', [r.insertId, a.id_analyse, prix]);
    }
  }
}

module.exports = { ensureSchema, seedSamples, ddl, EXTRA_COLUMNS, INDEXES, detectUserMeta };
