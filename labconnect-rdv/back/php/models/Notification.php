<?php
require_once __DIR__ . '/../config/database.php';

class Notification {
    private PDO $db;

    public function __construct() {
        $this->db = Database::getConnection();
    }

    public function create(int $idRdv, string $message): bool {
        $stmt = $this->db->prepare("INSERT INTO notification (id_rdv, message) VALUES (:r, :m)");
        return $stmt->execute([':r' => $idRdv, ':m' => mb_substr($message, 0, 255)]);
    }

    // Notifications non lues d'un patient
    public function nonLues(int $idPatient): array {
        $stmt = $this->db->prepare(
            "SELECT n.* FROM notification n
             INNER JOIN rendez_vous r ON n.id_rdv = r.id_rdv
             WHERE r.id_patient = :p AND n.lu = 0
             ORDER BY n.date_envoi DESC"
        );
        $stmt->execute([':p' => $idPatient]);
        return $stmt->fetchAll();
    }

    public function marquerLues(int $idPatient): void {
        $this->db->prepare(
            "UPDATE notification n INNER JOIN rendez_vous r ON n.id_rdv = r.id_rdv
             SET n.lu = 1 WHERE r.id_patient = :p"
        )->execute([':p' => $idPatient]);
    }

    // Historique complet d'un patient (avec les infos du rendez-vous concerné)
    public function getByPatient(int $idPatient): array {
        $stmt = $this->db->prepare(
            "SELECT n.*, c.date_creneau, c.heure_debut
             FROM notification n
             INNER JOIN rendez_vous r ON n.id_rdv = r.id_rdv
             INNER JOIN creneau c ON r.id_creneau = c.id_creneau
             WHERE r.id_patient = :p
             ORDER BY n.date_envoi DESC, n.id_notification DESC"
        );
        $stmt->execute([':p' => $idPatient]);
        return $stmt->fetchAll();
    }

    public function compterNonLues(int $idPatient): int {
        $stmt = $this->db->prepare(
            "SELECT COUNT(*) FROM notification n
             INNER JOIN rendez_vous r ON n.id_rdv = r.id_rdv
             WHERE r.id_patient = :p AND n.lu = 0"
        );
        $stmt->execute([':p' => $idPatient]);
        return (int) $stmt->fetchColumn();
    }

    // Notifications d'un seul rendez-vous
    public function getByRdv(int $idRdv): array {
        $stmt = $this->db->prepare(
            "SELECT * FROM notification WHERE id_rdv = :r ORDER BY date_envoi DESC, id_notification DESC"
        );
        $stmt->execute([':r' => $idRdv]);
        return $stmt->fetchAll();
    }

    // Règle d'autorisation: un patient ne peut marquer que SES notifications
    public function marquerLue(int $idNotif, int $idPatient): void {
        $this->db->prepare(
            "UPDATE notification n INNER JOIN rendez_vous r ON n.id_rdv = r.id_rdv
             SET n.lu = 1 WHERE n.id_notification = :n AND r.id_patient = :p"
        )->execute([':n' => $idNotif, ':p' => $idPatient]);
    }
}
