-- ====================================================================
-- LabConnect - Module Gestion des rendez-vous : BASE COMPLETE
-- Import : phpMyAdmin > Importer (ne pas sélectionner de base avant)
--
-- Contenu :
--   1) base rendez_vous : creneau, rendez_vous, notification
--   2) 168 créneaux (03/12/2026 au 31/12/2026, lundi-vendredi, 08:00-12:00)
--   3) base labconnect : table users (module utilisateurs) créée SEULEMENT
--      si elle n'existe pas, avec 1 admin et 3 patients de test
--
-- Le script est sans danger : IF NOT EXISTS / INSERT IGNORE, il n'écrase rien.
-- Pour repartir de zéro : supprime d'abord la base rendez_vous
-- (phpMyAdmin > rendez_vous > Opérations > Supprimer la base), puis importe.
-- ====================================================================

CREATE DATABASE IF NOT EXISTS rendez_vous CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE rendez_vous;

-- --------------------------------------------------------------------
-- 1) Créneaux
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS creneau (
    id_creneau   INT AUTO_INCREMENT PRIMARY KEY,
    date_creneau DATE NOT NULL,
    heure_debut  TIME NOT NULL,
    heure_fin    TIME NOT NULL,
    capacite     INT NOT NULL DEFAULT 1,
    statut       ENUM('disponible','complet','ferme') NOT NULL DEFAULT 'disponible',
    UNIQUE KEY uq_creneau (date_creneau, heure_debut)
);

-- --------------------------------------------------------------------
-- 2) Rendez-vous (id_patient = labconnect.users.id)
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rendez_vous (
    id_rdv        INT AUTO_INCREMENT PRIMARY KEY,
    id_creneau    INT NOT NULL,
    id_patient    INT NOT NULL,
    type_analyse  VARCHAR(100) NOT NULL,
    remarque      TEXT NULL,
    ordonnance    VARCHAR(255) NULL,
    motif_refus   VARCHAR(255) NULL,
    statut        ENUM('en_attente','confirme','refuse','annule') NOT NULL DEFAULT 'en_attente',
    date_creation DATETIME DEFAULT CURRENT_TIMESTAMP,
    KEY idx_rdv_patient (id_patient),
    CONSTRAINT fk_rdv_creneau FOREIGN KEY (id_creneau)
        REFERENCES creneau(id_creneau)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

-- --------------------------------------------------------------------
-- 3) Notifications
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notification (
    id_notification INT AUTO_INCREMENT PRIMARY KEY,
    id_rdv          INT NOT NULL,
    message         VARCHAR(255) NOT NULL,
    lu              BOOLEAN NOT NULL DEFAULT FALSE,
    date_envoi      DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_rdv FOREIGN KEY (id_rdv)
        REFERENCES rendez_vous(id_rdv)
        ON DELETE CASCADE
);

-- --------------------------------------------------------------------
-- 4) Créneaux de décembre 2026 (un créneau = un patient)
-- --------------------------------------------------------------------
INSERT IGNORE INTO creneau (date_creneau, heure_debut, heure_fin, capacite, statut) VALUES
('2026-12-03','08:00','08:30',1,'disponible'),
('2026-12-03','08:30','09:00',1,'disponible'),
('2026-12-03','09:00','09:30',1,'disponible'),
('2026-12-03','09:30','10:00',1,'disponible'),
('2026-12-03','10:00','10:30',1,'disponible'),
('2026-12-03','10:30','11:00',1,'disponible'),
('2026-12-03','11:00','11:30',1,'disponible'),
('2026-12-03','11:30','12:00',1,'disponible'),
('2026-12-04','08:00','08:30',1,'disponible'),
('2026-12-04','08:30','09:00',1,'disponible'),
('2026-12-04','09:00','09:30',1,'disponible'),
('2026-12-04','09:30','10:00',1,'disponible'),
('2026-12-04','10:00','10:30',1,'disponible'),
('2026-12-04','10:30','11:00',1,'disponible'),
('2026-12-04','11:00','11:30',1,'disponible'),
('2026-12-04','11:30','12:00',1,'disponible'),
('2026-12-07','08:00','08:30',1,'disponible'),
('2026-12-07','08:30','09:00',1,'disponible'),
('2026-12-07','09:00','09:30',1,'disponible'),
('2026-12-07','09:30','10:00',1,'disponible'),
('2026-12-07','10:00','10:30',1,'disponible'),
('2026-12-07','10:30','11:00',1,'disponible'),
('2026-12-07','11:00','11:30',1,'disponible'),
('2026-12-07','11:30','12:00',1,'disponible'),
('2026-12-08','08:00','08:30',1,'disponible'),
('2026-12-08','08:30','09:00',1,'disponible'),
('2026-12-08','09:00','09:30',1,'disponible'),
('2026-12-08','09:30','10:00',1,'disponible'),
('2026-12-08','10:00','10:30',1,'disponible'),
('2026-12-08','10:30','11:00',1,'disponible'),
('2026-12-08','11:00','11:30',1,'disponible'),
('2026-12-08','11:30','12:00',1,'disponible'),
('2026-12-09','08:00','08:30',1,'disponible'),
('2026-12-09','08:30','09:00',1,'disponible'),
('2026-12-09','09:00','09:30',1,'disponible'),
('2026-12-09','09:30','10:00',1,'disponible'),
('2026-12-09','10:00','10:30',1,'disponible'),
('2026-12-09','10:30','11:00',1,'disponible'),
('2026-12-09','11:00','11:30',1,'disponible'),
('2026-12-09','11:30','12:00',1,'disponible'),
('2026-12-10','08:00','08:30',1,'disponible'),
('2026-12-10','08:30','09:00',1,'disponible'),
('2026-12-10','09:00','09:30',1,'disponible'),
('2026-12-10','09:30','10:00',1,'disponible'),
('2026-12-10','10:00','10:30',1,'disponible'),
('2026-12-10','10:30','11:00',1,'disponible'),
('2026-12-10','11:00','11:30',1,'disponible'),
('2026-12-10','11:30','12:00',1,'disponible'),
('2026-12-11','08:00','08:30',1,'disponible'),
('2026-12-11','08:30','09:00',1,'disponible'),
('2026-12-11','09:00','09:30',1,'disponible'),
('2026-12-11','09:30','10:00',1,'disponible'),
('2026-12-11','10:00','10:30',1,'disponible'),
('2026-12-11','10:30','11:00',1,'disponible'),
('2026-12-11','11:00','11:30',1,'disponible'),
('2026-12-11','11:30','12:00',1,'disponible'),
('2026-12-14','08:00','08:30',1,'disponible'),
('2026-12-14','08:30','09:00',1,'disponible'),
('2026-12-14','09:00','09:30',1,'disponible'),
('2026-12-14','09:30','10:00',1,'disponible'),
('2026-12-14','10:00','10:30',1,'disponible'),
('2026-12-14','10:30','11:00',1,'disponible'),
('2026-12-14','11:00','11:30',1,'disponible'),
('2026-12-14','11:30','12:00',1,'disponible'),
('2026-12-15','08:00','08:30',1,'disponible'),
('2026-12-15','08:30','09:00',1,'disponible'),
('2026-12-15','09:00','09:30',1,'disponible'),
('2026-12-15','09:30','10:00',1,'disponible'),
('2026-12-15','10:00','10:30',1,'disponible'),
('2026-12-15','10:30','11:00',1,'disponible'),
('2026-12-15','11:00','11:30',1,'disponible'),
('2026-12-15','11:30','12:00',1,'disponible'),
('2026-12-16','08:00','08:30',1,'disponible'),
('2026-12-16','08:30','09:00',1,'disponible'),
('2026-12-16','09:00','09:30',1,'disponible'),
('2026-12-16','09:30','10:00',1,'disponible'),
('2026-12-16','10:00','10:30',1,'disponible'),
('2026-12-16','10:30','11:00',1,'disponible'),
('2026-12-16','11:00','11:30',1,'disponible'),
('2026-12-16','11:30','12:00',1,'disponible'),
('2026-12-17','08:00','08:30',1,'disponible'),
('2026-12-17','08:30','09:00',1,'disponible'),
('2026-12-17','09:00','09:30',1,'disponible'),
('2026-12-17','09:30','10:00',1,'disponible'),
('2026-12-17','10:00','10:30',1,'disponible'),
('2026-12-17','10:30','11:00',1,'disponible'),
('2026-12-17','11:00','11:30',1,'disponible'),
('2026-12-17','11:30','12:00',1,'disponible'),
('2026-12-18','08:00','08:30',1,'disponible'),
('2026-12-18','08:30','09:00',1,'disponible'),
('2026-12-18','09:00','09:30',1,'disponible'),
('2026-12-18','09:30','10:00',1,'disponible'),
('2026-12-18','10:00','10:30',1,'disponible'),
('2026-12-18','10:30','11:00',1,'disponible'),
('2026-12-18','11:00','11:30',1,'disponible'),
('2026-12-18','11:30','12:00',1,'disponible'),
('2026-12-21','08:00','08:30',1,'disponible'),
('2026-12-21','08:30','09:00',1,'disponible'),
('2026-12-21','09:00','09:30',1,'disponible'),
('2026-12-21','09:30','10:00',1,'disponible'),
('2026-12-21','10:00','10:30',1,'disponible'),
('2026-12-21','10:30','11:00',1,'disponible'),
('2026-12-21','11:00','11:30',1,'disponible'),
('2026-12-21','11:30','12:00',1,'disponible'),
('2026-12-22','08:00','08:30',1,'disponible'),
('2026-12-22','08:30','09:00',1,'disponible'),
('2026-12-22','09:00','09:30',1,'disponible'),
('2026-12-22','09:30','10:00',1,'disponible'),
('2026-12-22','10:00','10:30',1,'disponible'),
('2026-12-22','10:30','11:00',1,'disponible'),
('2026-12-22','11:00','11:30',1,'disponible'),
('2026-12-22','11:30','12:00',1,'disponible'),
('2026-12-23','08:00','08:30',1,'disponible'),
('2026-12-23','08:30','09:00',1,'disponible'),
('2026-12-23','09:00','09:30',1,'disponible'),
('2026-12-23','09:30','10:00',1,'disponible'),
('2026-12-23','10:00','10:30',1,'disponible'),
('2026-12-23','10:30','11:00',1,'disponible'),
('2026-12-23','11:00','11:30',1,'disponible'),
('2026-12-23','11:30','12:00',1,'disponible'),
('2026-12-24','08:00','08:30',1,'disponible'),
('2026-12-24','08:30','09:00',1,'disponible'),
('2026-12-24','09:00','09:30',1,'disponible'),
('2026-12-24','09:30','10:00',1,'disponible'),
('2026-12-24','10:00','10:30',1,'disponible'),
('2026-12-24','10:30','11:00',1,'disponible'),
('2026-12-24','11:00','11:30',1,'disponible'),
('2026-12-24','11:30','12:00',1,'disponible'),
('2026-12-25','08:00','08:30',1,'disponible'),
('2026-12-25','08:30','09:00',1,'disponible'),
('2026-12-25','09:00','09:30',1,'disponible'),
('2026-12-25','09:30','10:00',1,'disponible'),
('2026-12-25','10:00','10:30',1,'disponible'),
('2026-12-25','10:30','11:00',1,'disponible'),
('2026-12-25','11:00','11:30',1,'disponible'),
('2026-12-25','11:30','12:00',1,'disponible'),
('2026-12-28','08:00','08:30',1,'disponible'),
('2026-12-28','08:30','09:00',1,'disponible'),
('2026-12-28','09:00','09:30',1,'disponible'),
('2026-12-28','09:30','10:00',1,'disponible'),
('2026-12-28','10:00','10:30',1,'disponible'),
('2026-12-28','10:30','11:00',1,'disponible'),
('2026-12-28','11:00','11:30',1,'disponible'),
('2026-12-28','11:30','12:00',1,'disponible'),
('2026-12-29','08:00','08:30',1,'disponible'),
('2026-12-29','08:30','09:00',1,'disponible'),
('2026-12-29','09:00','09:30',1,'disponible'),
('2026-12-29','09:30','10:00',1,'disponible'),
('2026-12-29','10:00','10:30',1,'disponible'),
('2026-12-29','10:30','11:00',1,'disponible'),
('2026-12-29','11:00','11:30',1,'disponible'),
('2026-12-29','11:30','12:00',1,'disponible'),
('2026-12-30','08:00','08:30',1,'disponible'),
('2026-12-30','08:30','09:00',1,'disponible'),
('2026-12-30','09:00','09:30',1,'disponible'),
('2026-12-30','09:30','10:00',1,'disponible'),
('2026-12-30','10:00','10:30',1,'disponible'),
('2026-12-30','10:30','11:00',1,'disponible'),
('2026-12-30','11:00','11:30',1,'disponible'),
('2026-12-30','11:30','12:00',1,'disponible'),
('2026-12-31','08:00','08:30',1,'disponible'),
('2026-12-31','08:30','09:00',1,'disponible'),
('2026-12-31','09:00','09:30',1,'disponible'),
('2026-12-31','09:30','10:00',1,'disponible'),
('2026-12-31','10:00','10:30',1,'disponible'),
('2026-12-31','10:30','11:00',1,'disponible'),
('2026-12-31','11:00','11:30',1,'disponible'),
('2026-12-31','11:30','12:00',1,'disponible');

-- --------------------------------------------------------------------
-- 5) Module utilisateurs : table users (créée seulement si absente)
-- --------------------------------------------------------------------
CREATE DATABASE IF NOT EXISTS labconnect CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS labconnect.users (
    id                INT(11) NOT NULL AUTO_INCREMENT PRIMARY KEY,
    nom               VARCHAR(100) NOT NULL,
    prenom            VARCHAR(100) NOT NULL,
    email             VARCHAR(150) NOT NULL,
    mot_de_passe      VARCHAR(255) NOT NULL,
    telephone         VARCHAR(20) NULL DEFAULT NULL,
    date_naissance    DATE NULL DEFAULT NULL,
    sexe              ENUM('H','F') NULL DEFAULT NULL,
    adresse           VARCHAR(255) NULL DEFAULT NULL,
    role              ENUM('ADMIN','PATIENT') NOT NULL DEFAULT 'PATIENT',
    actif             TINYINT(1) NOT NULL DEFAULT 1,
    date_creation     DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
    date_modification DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_users_email (email)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Comptes de test, insérés seulement si la table users est vide.
-- Mot de passe de tous les comptes : Test1234
INSERT INTO labconnect.users (nom, prenom, email, mot_de_passe, telephone, sexe, role)
SELECT * FROM (
    SELECT 'Admin' AS nom, 'LabConnect' AS prenom, 'admin@labconnect.tn' AS email, '$2y$10$a.r5YNPLfFcxRsLiPL0gHOo2rMmsjj7b6oG9Of4ylK04flTEIIJLy' AS mot_de_passe, '71000000' AS telephone, 'H' AS sexe, 'ADMIN' AS role
    UNION ALL SELECT 'Ben Ali',  'Sarra',   'sarra.benali@example.com',   '$2y$10$a.r5YNPLfFcxRsLiPL0gHOo2rMmsjj7b6oG9Of4ylK04flTEIIJLy', '22123456', 'F', 'PATIENT'
    UNION ALL SELECT 'Trabelsi', 'Mohamed', 'mohamed.trabelsi@example.com','$2y$10$a.r5YNPLfFcxRsLiPL0gHOo2rMmsjj7b6oG9Of4ylK04flTEIIJLy', '98234567', 'H', 'PATIENT'
    UNION ALL SELECT 'Gharbi',   'Ines',    'ines.gharbi@example.com',    '$2y$10$a.r5YNPLfFcxRsLiPL0gHOo2rMmsjj7b6oG9Of4ylK04flTEIIJLy', '55345678', 'F', 'PATIENT'
) AS t
WHERE (SELECT COUNT(*) FROM labconnect.users) = 0;
