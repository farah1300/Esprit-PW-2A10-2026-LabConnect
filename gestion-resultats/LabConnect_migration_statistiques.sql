-- LabConnect : migration « Tableau de bord statistique + évolution des valeurs ».
-- À utiliser UNIQUEMENT si la base labconnect_resultats existe déjà (ancienne version importée).
-- Pour une nouvelle installation, importez seulement LabConnect.sql.
-- Compatible MariaDB (XAMPP). Peut être réexécuté sans erreur.
SET NAMES utf8mb4;
USE labconnect_resultats;

ALTER TABLE resultats ADD COLUMN IF NOT EXISTS critique_confirme_le DATETIME NULL;
ALTER TABLE resultats ADD COLUMN IF NOT EXISTS critique_confirme_par INT UNSIGNED NULL;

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

-- Les résultats existants n'ont pas de valeurs mesurées : ajoutez-en depuis
-- le Back Office (Modifier un brouillon > Valeurs mesurées).
