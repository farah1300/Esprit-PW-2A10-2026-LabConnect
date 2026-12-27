-- Module : Gestion des équipements et maintenance
-- Même base que les autres modules (labconnect_db)
CREATE DATABASE IF NOT EXISTS labconnect_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

SET NAMES utf8mb4;
USE labconnect_db;

CREATE TABLE IF NOT EXISTS equipement (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reference VARCHAR(30) NOT NULL UNIQUE,
  nom VARCHAR(100) NOT NULL,
  categorie VARCHAR(50) NOT NULL,
  localisation VARCHAR(100) NOT NULL,
  date_acquisition DATE NOT NULL,
  etat ENUM('fonctionnel','defectueux','en_maintenance','hors_service')
       NOT NULL DEFAULT 'fonctionnel',
  description VARCHAR(255) NULL,
  date_creation DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Petite table de référence : les techniciens de maintenance
-- (à remplacer par la table des utilisateurs quand le module utilisateurs sera intégré)
CREATE TABLE IF NOT EXISTS technicien (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(80) NOT NULL,
  specialite VARCHAR(80) NOT NULL
);

CREATE TABLE IF NOT EXISTS intervention (
  id INT AUTO_INCREMENT PRIMARY KEY,
  id_equipement INT NOT NULL,
  type ENUM('corrective','preventive') NOT NULL DEFAULT 'corrective',
  description VARCHAR(255) NOT NULL,
  urgence ENUM('faible','moyenne','haute') NOT NULL DEFAULT 'moyenne',
  statut ENUM('en_attente','en_cours','terminee') NOT NULL DEFAULT 'en_attente',
  id_technicien INT NULL,
  date_planifiee DATE NULL,
  date_signalement DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  date_debut DATETIME NULL,
  date_fin DATETIME NULL,
  rapport VARCHAR(255) NULL,
  id_utilisateur INT NOT NULL DEFAULT 1,
  FOREIGN KEY (id_equipement) REFERENCES equipement(id) ON DELETE CASCADE,
  FOREIGN KEY (id_technicien) REFERENCES technicien(id) ON DELETE SET NULL
);

-- ===================== Données de test =====================
INSERT INTO technicien (nom, specialite) VALUES
  ('Mohamed Trabelsi', 'Appareils d''analyse'),
  ('Sana Ben Salah', 'Électronique et calibrage'),
  ('Karim Jlassi', 'Froid et stockage'),
  ('Ines Gharbi', 'Informatique de laboratoire');

INSERT INTO equipement (reference, nom, categorie, localisation, date_acquisition, etat, description) VALUES
  ('EQ-001', 'Centrifugeuse Eppendorf 5424', 'Centrifugation', 'Laboratoire A - Salle 1', '2023-03-15', 'fonctionnel', 'Centrifugeuse de paillasse 24 tubes'),
  ('EQ-002', 'Microscope optique Olympus CX23', 'Microscopie', 'Laboratoire A - Salle 2', '2022-09-01', 'defectueux', 'Microscope binoculaire pour frottis'),
  ('EQ-003', 'Analyseur d''hématologie Sysmex XN-550', 'Analyse', 'Laboratoire B - Salle 1', '2024-01-20', 'en_maintenance', 'Numération formule sanguine automatisée'),
  ('EQ-004', 'Réfrigérateur de laboratoire 2-8°C', 'Stockage', 'Laboratoire B - Réserve', '2021-06-10', 'fonctionnel', 'Conservation des réactifs'),
  ('EQ-005', 'Autoclave Tuttnauer 2540', 'Stérilisation', 'Salle de stérilisation', '2020-11-05', 'hors_service', 'Stérilisation à la vapeur - à remplacer'),
  ('EQ-006', 'Spectrophotomètre UV-Vis', 'Analyse', 'Laboratoire A - Salle 3', '2023-07-12', 'fonctionnel', 'Dosages biochimiques');

INSERT INTO intervention (id_equipement, type, description, urgence, statut, id_technicien, date_planifiee, date_signalement, date_debut, date_fin, rapport, id_utilisateur) VALUES
  (2, 'corrective', 'La lentille 40x est floue et la lampe clignote.', 'haute', 'en_attente', NULL, NULL, NOW(), NULL, NULL, NULL, 1),
  (3, 'preventive', 'Maintenance préventive semestrielle et calibrage.', 'moyenne', 'en_cours', 2, CURDATE(), NOW(), NOW(), NULL, NULL, 1),
  (1, 'corrective', 'Bruit anormal pendant la rotation.', 'moyenne', 'terminee', 1, NULL, DATE_SUB(NOW(), INTERVAL 10 DAY), DATE_SUB(NOW(), INTERVAL 9 DAY), DATE_SUB(NOW(), INTERVAL 8 DAY), 'Roulement remplacé, test à 15000 tr/min OK.', 1),
  (4, 'preventive', 'Contrôle annuel de la température et du joint de porte.', 'faible', 'en_attente', 3, DATE_ADD(CURDATE(), INTERVAL 14 DAY), NOW(), NULL, NULL, NULL, 1);
