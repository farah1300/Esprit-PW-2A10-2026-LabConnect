-- ============================================================
-- LabConnect – schéma MySQL / MariaDB (base « labconnect »)
-- Généré à partir de lib/schema.js. Import manuel facultatif :
-- le serveur Node crée / complète automatiquement ces tables au démarrage.
-- Compatible avec le module PHP « laboratoires » (mêmes tables et colonnes).
-- Nécessite MySQL 8.0.16+ ou MariaDB 10.3+ (contrainte CHECK). Peut être ré-importé sans erreur.
-- ============================================================
SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS labconnect CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE labconnect;

CREATE TABLE IF NOT EXISTS laboratoires (
    id_laboratoire INT AUTO_INCREMENT PRIMARY KEY, nom VARCHAR(120) NOT NULL, adresse VARCHAR(255) NOT NULL, ville VARCHAR(80) NOT NULL,
    telephone VARCHAR(20) NOT NULL, email VARCHAR(120) NOT NULL UNIQUE, horaires VARCHAR(120) NULL, description TEXT NULL,
    latitude DECIMAL(10,7) NULL, longitude DECIMAL(10,7) NULL, image VARCHAR(255) NULL,
    horaires_json TEXT NULL, creneau_minutes INT NOT NULL DEFAULT 30, capacite INT NOT NULL DEFAULT 2,
    domicile TINYINT NOT NULL DEFAULT 0, actif TINYINT NOT NULL DEFAULT 1, version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE (nom, ville)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analyses (
    id_analyse INT AUTO_INCREMENT PRIMARY KEY, nom VARCHAR(120) NOT NULL UNIQUE, description TEXT NULL, categorie VARCHAR(80) NOT NULL,
    a_jeun TINYINT NOT NULL DEFAULT 0, actif TINYINT NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS laboratoire_analyse (
    id_laboratoire INT NOT NULL, id_analyse INT NOT NULL, prix DECIMAL(8,2) NOT NULL,
    PRIMARY KEY (id_laboratoire, id_analyse), CONSTRAINT chk_prix_positif CHECK (prix > 0),
    CONSTRAINT fk_la_laboratoire FOREIGN KEY (id_laboratoire) REFERENCES laboratoires(id_laboratoire) ON DELETE CASCADE,
    CONSTRAINT fk_la_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS utilisateurs (
    id_utilisateur INT AUTO_INCREMENT PRIMARY KEY, nom VARCHAR(100) NOT NULL, email VARCHAR(150) NOT NULL UNIQUE, identifiant VARCHAR(50) NULL UNIQUE,
    telephone VARCHAR(30) NOT NULL DEFAULT '', role VARCHAR(20) NOT NULL DEFAULT 'patient', actif TINYINT NOT NULL DEFAULT 1,
    mot_de_passe VARCHAR(255) NOT NULL, version_session INT NOT NULL DEFAULT 1, tentatives_echec INT NOT NULL DEFAULT 0,
    verrouille_jusqua DATETIME NULL, derniere_connexion DATETIME NULL, cree_le DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rendez_vous (
    id_rdv INT AUTO_INCREMENT PRIMARY KEY, id_utilisateur INT NULL, id_laboratoire INT NOT NULL, nom_patient VARCHAR(100) NOT NULL, email_patient VARCHAR(150) NOT NULL,
    telephone VARCHAR(30) NOT NULL DEFAULT '', date_rdv DATE NOT NULL, heure CHAR(5) NULL, domicile TINYINT NOT NULL DEFAULT 0, message TEXT NULL,
    ordonnance VARCHAR(255) NULL, motif_refus VARCHAR(255) NULL,
    statut VARCHAR(20) NOT NULL DEFAULT 'en attente', nouveau TINYINT NOT NULL DEFAULT 0, annule_par VARCHAR(20) NULL,
    cree_le DATETIME NOT NULL, modifie_le DATETIME NULL,
    INDEX idx_rdv_lab_date (id_laboratoire, date_rdv), INDEX idx_rdv_user (id_utilisateur), INDEX idx_rdv_statut (statut),
    CONSTRAINT fk_rdv_utilisateur FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id_utilisateur) ON DELETE SET NULL,
    CONSTRAINT fk_rdv_laboratoire FOREIGN KEY (id_laboratoire) REFERENCES laboratoires(id_laboratoire) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rendez_vous_analyses (
    id INT AUTO_INCREMENT PRIMARY KEY, id_rdv INT NOT NULL, id_analyse INT NULL, nom VARCHAR(120) NOT NULL, prix DECIMAL(8,2) NOT NULL DEFAULT 0,
    CONSTRAINT fk_rva_rdv FOREIGN KEY (id_rdv) REFERENCES rendez_vous(id_rdv) ON DELETE CASCADE,
    CONSTRAINT fk_rva_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
    id_notification INT AUTO_INCREMENT PRIMARY KEY, id_rdv INT NOT NULL, id_utilisateur INT NULL, message VARCHAR(255) NOT NULL,
    lu TINYINT NOT NULL DEFAULT 0, date_envoi DATETIME NOT NULL,
    INDEX idx_notif_user_lu (id_utilisateur, lu), INDEX idx_notif_rdv (id_rdv),
    CONSTRAINT fk_notif_rdv FOREIGN KEY (id_rdv) REFERENCES rendez_vous(id_rdv) ON DELETE CASCADE,
    CONSTRAINT fk_notif_user FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id_utilisateur) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reinitialisations_mdp (
    id INT AUTO_INCREMENT PRIMARY KEY, id_utilisateur INT NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE, expire_le DATETIME NOT NULL, utilise_le DATETIME NULL,
    ip VARCHAR(45) NULL, cree_le DATETIME NOT NULL,
    CONSTRAINT fk_rmdp_utilisateur FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id_utilisateur) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS journal_securite (
    id INT AUTO_INCREMENT PRIMARY KEY, id_utilisateur INT NULL, action VARCHAR(50) NOT NULL, details VARCHAR(255) NULL, ip VARCHAR(45) NULL, cree_le DATETIME NOT NULL,
    INDEX idx_journal_date (cree_le)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Créneaux horaires des laboratoires (remplis automatiquement par le serveur Node :
-- « disponible » tant qu'il reste de la capacité, « complet » sinon)
CREATE TABLE IF NOT EXISTS creneau (
    id_creneau INT AUTO_INCREMENT PRIMARY KEY, id_laboratoire INT NOT NULL, date_creneau DATE NOT NULL,
    heure_debut TIME NOT NULL, heure_fin TIME NOT NULL, capacite INT NOT NULL DEFAULT 1,
    statut VARCHAR(20) NOT NULL DEFAULT 'disponible',
    INDEX idx_creneau_date (date_creneau, statut),
    CONSTRAINT uq_creneau UNIQUE (id_laboratoire, date_creneau, heure_debut),
    CONSTRAINT fk_creneau_laboratoire FOREIGN KEY (id_laboratoire) REFERENCES laboratoires(id_laboratoire) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Module Laboratoires : panier du patient (une analyse au plus une fois) et historique des tarifs
CREATE TABLE IF NOT EXISTS panier_analyses (
    id_utilisateur INT NOT NULL, id_analyse INT NOT NULL, ajoute_le DATETIME NOT NULL,
    PRIMARY KEY (id_utilisateur, id_analyse),
    CONSTRAINT fk_panier_utilisateur FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id_utilisateur) ON DELETE CASCADE,
    CONSTRAINT fk_panier_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS historique_prix (
    id_historique INT AUTO_INCREMENT PRIMARY KEY, id_laboratoire INT NOT NULL, id_analyse INT NOT NULL,
    ancien_prix DECIMAL(8,2) NULL, nouveau_prix DECIMAL(8,2) NULL, id_utilisateur INT NULL, cree_le DATETIME NOT NULL,
    CONSTRAINT fk_hp_laboratoire FOREIGN KEY (id_laboratoire) REFERENCES laboratoires(id_laboratoire) ON DELETE CASCADE,
    CONSTRAINT fk_hp_analyse FOREIGN KEY (id_analyse) REFERENCES analyses(id_analyse) ON DELETE CASCADE,
    CONSTRAINT fk_hp_utilisateur FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs(id_utilisateur) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
