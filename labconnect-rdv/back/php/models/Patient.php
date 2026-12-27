<?php
require_once __DIR__ . '/../config/database.php';

// Les patients sont les comptes de la table utilisateurs (module utilisateurs) avec le rôle Patient.
// Ce modèle ne fait que LIRE cette table: les comptes sont gérés par le module utilisateurs.
class Patient {
    private PDO $db;

    public function __construct() {
        $this->db = Database::getConnection();
    }

    // Liste avec statistiques (nombre de rdv et d'annulations)
    public function getAllAvecStats(string $q = ''): array {
        $stmt = $this->db->prepare(
            "SELECT u.id AS id_patient, u.nom, u.prenom, u.email, u.telephone, u.statut AS actif,
                    COUNT(r.id_rdv) AS total, COALESCE(SUM(r.statut = 'annule'), 0) AS annules
             FROM " . TABLE_USERS . " u
             INNER JOIN " . TABLE_ROLES . " rl ON rl.id = u.id_role
             LEFT JOIN rendez_vous r ON r.id_patient = u.id
             WHERE LOWER(rl.nom) = 'patient'
               AND (CONCAT(u.nom, ' ', u.prenom) LIKE :q1 OR CONCAT(u.prenom, ' ', u.nom) LIKE :q2)
             GROUP BY u.id, u.nom, u.prenom, u.email, u.telephone, u.statut
             ORDER BY u.nom, u.prenom"
        );
        $stmt->execute([':q1' => '%' . $q . '%', ':q2' => '%' . $q . '%']);
        return $stmt->fetchAll();
    }

    public function getById(int $id): array|false {
        $stmt = $this->db->prepare(
            "SELECT u.id AS id_patient, u.nom, u.prenom, u.email, u.telephone,
                    NULL AS date_naissance, NULL AS sexe, NULL AS adresse, u.statut AS actif
             FROM " . TABLE_USERS . " u
             INNER JOIN " . TABLE_ROLES . " rl ON rl.id = u.id_role
             WHERE u.id = :id AND LOWER(rl.nom) = 'patient'"
        );
        $stmt->execute([':id' => $id]);
        return $stmt->fetch();
    }

    public function estPatientActif(int $id): bool {
        $stmt = $this->db->prepare(
            "SELECT COUNT(*)
             FROM " . TABLE_USERS . " u
             INNER JOIN " . TABLE_ROLES . " rl ON rl.id = u.id_role
             WHERE u.id = :id AND LOWER(rl.nom) = 'patient' AND u.statut = 1"
        );
        $stmt->execute([':id' => $id]);
        return $stmt->fetchColumn() > 0;
    }

    // Pour le mode test (sans login): premier patient actif
    public function premierPatientId(): int {
        return (int) $this->db->query(
            "SELECT u.id
             FROM " . TABLE_USERS . " u
             INNER JOIN " . TABLE_ROLES . " rl ON rl.id = u.id_role
             WHERE LOWER(rl.nom) = 'patient' AND u.statut = 1
             ORDER BY u.id LIMIT 1"
        )->fetchColumn();
    }
}
