-- LabConnect pour XAMPP. Les données préremplies sont fictives.
-- Importer ce fichier depuis l'accueil de phpMyAdmin.
SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS labconnect_resultats CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE labconnect_resultats;

CREATE TABLE IF NOT EXISTS utilisateurs (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    identifiant VARCHAR(80) NULL UNIQUE,
    telephone VARCHAR(30) NOT NULL DEFAULT '',
    role ENUM('user','admin') NOT NULL DEFAULT 'user',
    actif TINYINT(1) NOT NULL DEFAULT 1,
    mot_de_passe VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS medecins (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    specialite VARCHAR(100) NOT NULL,
    UNIQUE KEY medecins_identite (nom, specialite)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS analyses (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    patient_id INT UNSIGNED NOT NULL,
    libelle VARCHAR(120) NOT NULL,
    date_analyse DATE NOT NULL,
    UNIQUE KEY analyses_patient (id, patient_id),
    FOREIGN KEY (patient_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS resultats (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    patient_id INT UNSIGNED NOT NULL,
    analyse_id INT UNSIGNED NOT NULL,
    medecin_id INT UNSIGNED NOT NULL,
    titre VARCHAR(120) NOT NULL,
    compte_rendu TEXT NOT NULL,
    statut ENUM('brouillon','valide','publie') NOT NULL DEFAULT 'brouillon',
    montant_centimes INT UNSIGNED NOT NULL DEFAULT 0,
    cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    valide_le DATETIME NULL,
    publie_le DATETIME NULL,
    critique_confirme_le DATETIME NULL,
    critique_confirme_par INT UNSIGNED NULL,
    FOREIGN KEY (patient_id) REFERENCES utilisateurs(id),
    FOREIGN KEY (critique_confirme_par) REFERENCES utilisateurs(id),
    FOREIGN KEY (analyse_id, patient_id) REFERENCES analyses(id, patient_id),
    FOREIGN KEY (medecin_id) REFERENCES medecins(id)
) ENGINE=InnoDB;

-- Valeurs mesurées d'un résultat (base du tableau de bord et de l'évolution patient).
CREATE TABLE IF NOT EXISTS valeurs_resultat (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    resultat_id INT UNSIGNED NOT NULL,
    parametre VARCHAR(80) NOT NULL,
    valeur DECIMAL(10,3) NOT NULL,
    unite VARCHAR(20) NOT NULL DEFAULT '',
    ref_min DECIMAL(10,3) NULL,
    ref_max DECIMAL(10,3) NULL,
    critique_min DECIMAL(10,3) NULL,
    critique_max DECIMAL(10,3) NULL,
    KEY valeurs_parametre (parametre),
    FOREIGN KEY (resultat_id) REFERENCES resultats(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS corrections (
    resultat_id INT UNSIGNED PRIMARY KEY,
    medecin_id INT UNSIGNED NOT NULL,
    titre VARCHAR(120) NOT NULL,
    compte_rendu TEXT NOT NULL,
    statut ENUM('brouillon','valide') NOT NULL DEFAULT 'brouillon',
    valide_le DATETIME NULL,
    FOREIGN KEY (resultat_id) REFERENCES resultats(id) ON DELETE CASCADE,
    FOREIGN KEY (medecin_id) REFERENCES medecins(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS paiements (
    resultat_id INT UNSIGNED PRIMARY KEY,
    montant_centimes INT UNSIGNED NOT NULL,
    mode ENUM('demo','stripe_test') NOT NULL,
    reference_stripe VARCHAR(40) NULL UNIQUE,
    session_stripe VARCHAR(255) NULL UNIQUE,
    confirme_le DATETIME NULL,
    FOREIGN KEY (resultat_id) REFERENCES resultats(id)
) ENGINE=InnoDB;

-- Fonctions avancées : traçabilité, notifications, clé de signature des PDF.
-- Journal d'audit : pas de clé étrangère sur resultat_id pour conserver l'historique d'un résultat supprimé.
CREATE TABLE IF NOT EXISTS journal_audit (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    resultat_id INT UNSIGNED NOT NULL,
    acteur_id INT UNSIGNED NULL,
    acteur_nom VARCHAR(120) NOT NULL,
    action VARCHAR(30) NOT NULL,
    details TEXT NULL,
    cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY audit_resultat (resultat_id, id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    utilisateur_id INT UNSIGNED NOT NULL,
    resultat_id INT UNSIGNED NULL,
    type VARCHAR(20) NOT NULL,
    message VARCHAR(255) NOT NULL,
    cree_le DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lu_le DATETIME NULL,
    email_envoye_le DATETIME NULL,
    KEY notifications_utilisateur (utilisateur_id, lu_le),
    FOREIGN KEY (utilisateur_id) REFERENCES utilisateurs(id),
    FOREIGN KEY (resultat_id) REFERENCES resultats(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Clé secrète de signature des PDF (créée automatiquement à la première utilisation).
CREATE TABLE IF NOT EXISTS parametres (
    cle VARCHAR(40) PRIMARY KEY,
    valeur VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

-- Partage sécurisé d'un résultat avec un médecin (lien temporaire ; seule l'empreinte SHA-256 du jeton est stockée).
CREATE TABLE IF NOT EXISTS partages (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    resultat_id INT UNSIGNED NOT NULL,
    patient_id INT UNSIGNED NOT NULL,
    jeton_hash CHAR(64) NOT NULL UNIQUE,
    destinataire VARCHAR(100) NOT NULL,
    cree_le DATETIME NOT NULL,
    expire_le DATETIME NOT NULL,
    revoque_le DATETIME NULL,
    consultations INT UNSIGNED NOT NULL DEFAULT 0,
    derniere_consultation DATETIME NULL,
    KEY partages_resultat (resultat_id, patient_id),
    FOREIGN KEY (resultat_id) REFERENCES resultats(id) ON DELETE CASCADE,
    FOREIGN KEY (patient_id) REFERENCES utilisateurs(id)
) ENGINE=InnoDB;

START TRANSACTION;

INSERT INTO utilisateurs (id,nom,email,identifiant,role,mot_de_passe) VALUES
    (1,'Administrateur Démo','admin@labconnect.tn','admin','admin','$2y$12$RvsJC111.LVPrsFNi5yF2evAQKgiXMuM9qKhZQ.d8ETSn03CHTO9q'),
    (2,'Patient Démo','patient.demo@example.test',NULL,'user','$2y$12$WCc6WybgJO/HSOXmpQQuTe4r/NGs1TLOQ80fFp5CAdt8mrz0rRp5O')
ON DUPLICATE KEY UPDATE id=id;

INSERT INTO medecins (id,nom,specialite) VALUES
    (1,'Dr Camille Démo','Biologie médicale'),
    (2,'Dr Sami Démo','Biochimie')
ON DUPLICATE KEY UPDATE id=id;

INSERT INTO analyses (id,patient_id,libelle,date_analyse) VALUES
    (1,2,'Analyse de démonstration','2026-12-02'),
    (2,2,'Bilan sanguin','2026-07-10'),
    (3,2,'Bilan sanguin','2026-09-12'),
    (4,2,'Bilan sanguin','2026-11-20'),
    (5,2,'Bilan lipidique','2026-10-05'),
    (6,2,'Bilan sanguin','2026-12-03')
ON DUPLICATE KEY UPDATE id=id;

INSERT INTO resultats (id,patient_id,analyse_id,medecin_id,titre,compte_rendu,statut,montant_centimes,cree_le,valide_le,publie_le) VALUES
    (1,2,1,1,'Compte rendu de démonstration','Compte rendu fictif pour tester le téléchargement du PDF.','publie',800,'2026-12-01 16:30:00','2026-12-02 10:00:00','2026-12-02 10:00:00'),
    (2,2,1,1,'Bilan de démonstration','Compte rendu fictif pour tester le paiement et le PDF.','publie',500,'2026-12-01 16:30:00','2026-12-02 10:00:00','2026-12-02 10:00:00'),
    (3,2,2,1,'Bilan sanguin de juillet','Compte rendu fictif. Valeurs dans les normes.','publie',2000,'2026-07-10 09:00:00','2026-07-10 15:30:00','2026-07-11 08:00:00'),
    (4,2,3,2,'Bilan sanguin de septembre','Compte rendu fictif. Glycémie légèrement élevée.','publie',1200,'2026-09-12 09:00:00','2026-09-13 11:00:00','2026-09-13 12:00:00'),
    (5,2,5,2,'Bilan lipidique d’octobre','Compte rendu fictif. Cholestérol élevé.','publie',1500,'2026-10-05 10:00:00','2026-10-05 17:00:00','2026-10-06 09:00:00'),
    (6,2,4,1,'Bilan sanguin de novembre','Compte rendu fictif. Glycémie élevée.','publie',1200,'2026-11-20 09:30:00','2026-11-21 10:00:00','2026-11-21 10:30:00'),
    (7,2,6,1,'Bilan sanguin de décembre','Compte rendu fictif avec une valeur critique à confirmer avant publication.','valide',1800,'2026-12-03 08:30:00','2026-12-03 14:00:00',NULL)
ON DUPLICATE KEY UPDATE id=id;

INSERT INTO paiements (resultat_id,montant_centimes,mode,confirme_le) VALUES
    (3,2000,'demo','2026-07-11 09:00:00'),
    (4,1200,'demo','2026-09-13 18:00:00'),
    (5,1500,'demo','2026-10-07 09:00:00'),
    (6,1200,'demo','2026-11-21 19:00:00')
ON DUPLICATE KEY UPDATE resultat_id=resultat_id;

INSERT INTO valeurs_resultat (id,resultat_id,parametre,valeur,unite,ref_min,ref_max,critique_min,critique_max) VALUES
    (1,3,'Glycémie',1.050,'g/L',0.700,1.100,0.400,2.500),
    (2,3,'Hémoglobine',13.800,'g/dL',12.000,16.000,7.000,20.000),
    (3,4,'Glycémie',1.180,'g/L',0.700,1.100,0.400,2.500),
    (4,4,'Hémoglobine',13.200,'g/dL',12.000,16.000,7.000,20.000),
    (5,5,'Cholestérol total',2.350,'g/L',1.200,2.000,NULL,3.000),
    (6,5,'LDL',1.550,'g/L',0.000,1.300,NULL,2.200),
    (7,6,'Glycémie',1.320,'g/L',0.700,1.100,0.400,2.500),
    (8,6,'Hémoglobine',12.400,'g/dL',12.000,16.000,7.000,20.000),
    (9,7,'Glycémie',2.800,'g/L',0.700,1.100,0.400,2.500),
    (10,7,'Hémoglobine',12.100,'g/dL',12.000,16.000,7.000,20.000)
ON DUPLICATE KEY UPDATE id=id;

INSERT INTO journal_audit (id,resultat_id,acteur_id,acteur_nom,action,details,cree_le) VALUES
    (1,3,1,'Administrateur Démo (admin)','creation',NULL,'2026-07-10 09:00:00'),
    (2,3,1,'Administrateur Démo (admin)','validation',NULL,'2026-07-10 15:30:00'),
    (3,3,1,'Administrateur Démo (admin)','publication',NULL,'2026-07-11 08:00:00'),
    (4,4,1,'Administrateur Démo (admin)','creation',NULL,'2026-09-12 09:00:00'),
    (5,4,1,'Administrateur Démo (admin)','modification','{"changements":[{"champ":"Compte rendu","avant":"Compte rendu fictif.","apres":"Compte rendu fictif. Glycémie légèrement élevée."}]}','2026-09-12 16:20:00'),
    (6,4,1,'Administrateur Démo (admin)','validation',NULL,'2026-09-13 11:00:00'),
    (7,4,1,'Administrateur Démo (admin)','publication',NULL,'2026-09-13 12:00:00'),
    (8,6,1,'Administrateur Démo (admin)','creation',NULL,'2026-11-20 09:30:00'),
    (9,6,1,'Administrateur Démo (admin)','validation',NULL,'2026-11-21 10:00:00'),
    (10,6,1,'Administrateur Démo (admin)','publication',NULL,'2026-11-21 10:30:00'),
    (11,7,1,'Administrateur Démo (admin)','creation',NULL,'2026-12-03 08:30:00'),
    (12,7,1,'Administrateur Démo (admin)','validation',NULL,'2026-12-03 14:00:00')
ON DUPLICATE KEY UPDATE id=id;

INSERT INTO notifications (id,utilisateur_id,resultat_id,type,message,cree_le,lu_le) VALUES
    (1,2,3,'publication','Votre résultat « Bilan sanguin de juillet » est disponible dans votre espace patient.','2026-07-11 08:00:00','2026-07-11 09:00:00'),
    (2,2,4,'publication','Votre résultat « Bilan sanguin de septembre » est disponible dans votre espace patient.','2026-09-13 12:00:00','2026-09-13 18:00:00'),
    (3,2,6,'validation','Votre résultat « Bilan sanguin de novembre » a été validé par le médecin. Il sera disponible après publication.','2026-11-21 10:00:00',NULL),
    (4,2,6,'publication','Votre résultat « Bilan sanguin de novembre » est disponible dans votre espace patient.','2026-11-21 10:30:00',NULL),
    (5,2,7,'validation','Votre résultat « Bilan sanguin de décembre » a été validé par le médecin. Il sera disponible après publication.','2026-12-03 14:00:00',NULL)
ON DUPLICATE KEY UPDATE id=id;

COMMIT;
