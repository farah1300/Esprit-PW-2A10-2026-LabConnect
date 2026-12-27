CREATE DATABASE IF NOT EXISTS rendez_vous CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE rendez_vous;

CREATE TABLE IF NOT EXISTS creneau (
    id_creneau INT AUTO_INCREMENT PRIMARY KEY,
    date_creneau DATE NOT NULL,
    heure_debut TIME NOT NULL,
    heure_fin TIME NOT NULL,
    capacite INT NOT NULL DEFAULT 1,
    statut ENUM('disponible','complet','ferme') NOT NULL DEFAULT 'disponible'
);

CREATE TABLE IF NOT EXISTS rendez_vous (
    id_rdv INT AUTO_INCREMENT PRIMARY KEY,
    id_creneau INT NOT NULL,
    id_patient INT NOT NULL,
    type_analyse VARCHAR(100) NOT NULL,
    remarque TEXT NULL,
    ordonnance VARCHAR(255) NULL,
    statut ENUM('en_attente','confirme','refuse','annule') NOT NULL DEFAULT 'en_attente',
    date_creation DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_rdv_creneau FOREIGN KEY (id_creneau)
        REFERENCES creneau(id_creneau)
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS notification (
    id_notification INT AUTO_INCREMENT PRIMARY KEY,
    id_rdv INT NOT NULL,
    message VARCHAR(255) NOT NULL,
    lu BOOLEAN NOT NULL DEFAULT FALSE,
    date_envoi DATETIME DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_rdv FOREIGN KEY (id_rdv)
        REFERENCES rendez_vous(id_rdv)
        ON DELETE CASCADE
);
