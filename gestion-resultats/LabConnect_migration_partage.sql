-- LabConnect : migration « Partage sécurisé avec un médecin »
-- Facultative : l'application crée aussi cette table automatiquement au premier partage.
-- À utiliser seulement si la base labconnect_resultats a été importée avant cette fonctionnalité.
SET NAMES utf8mb4;
USE labconnect_resultats;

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
