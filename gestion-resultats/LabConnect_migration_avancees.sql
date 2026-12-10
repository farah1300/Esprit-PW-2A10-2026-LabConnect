-- LabConnect : migration « Fonctions avancées »
-- (niveaux Normal/Élevé/Faible, PDF sécurisé signé, notifications, traçabilité, analyse prédictive).
-- À utiliser UNIQUEMENT si la base labconnect_resultats existe déjà (ancienne version importée).
-- Pour une nouvelle installation, importez seulement LabConnect.sql.
-- Prérequis : la migration « statistiques » (valeurs_resultat) doit déjà être appliquée.
-- Compatible MariaDB (XAMPP). Peut être réexécuté sans erreur.
SET NAMES utf8mb4;
USE labconnect_resultats;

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


-- Historique de départ pour les résultats déjà présents (optionnel, une seule fois).
INSERT INTO journal_audit (resultat_id,acteur_id,acteur_nom,action,details,cree_le)
SELECT r.id, NULL, 'Historique antérieur à l''activation du journal', 'creation', NULL, r.cree_le
FROM resultats r
WHERE NOT EXISTS (SELECT 1 FROM journal_audit j WHERE j.resultat_id = r.id);
