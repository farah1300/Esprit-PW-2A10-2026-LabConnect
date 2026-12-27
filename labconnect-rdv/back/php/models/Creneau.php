<?php
require_once __DIR__ . '/../config/database.php';

class Creneau {
    private PDO $db;

    public function __construct() {
        $this->db = Database::getConnection();
    }

    public function getAll(): array {
        return $this->db->query("SELECT * FROM creneau ORDER BY date_creneau, heure_debut")->fetchAll();
    }

    // Front office: créneaux libres, réservables au moins DELAI_RESERVATION_H heures à l'avance
    public function getDisponibles(): array {
        $h = (int) DELAI_RESERVATION_H;
        return $this->db->query(
            "SELECT * FROM creneau
             WHERE statut = 'disponible'
               AND TIMESTAMP(date_creneau, heure_debut) > DATE_ADD(NOW(), INTERVAL $h HOUR)
             ORDER BY date_creneau, heure_debut"
        )->fetchAll();
    }

    // Back office: tous les créneaux libres à venir (sans délai minimum)
    public function getDisponiblesAdmin(): array {
        return $this->db->query(
            "SELECT * FROM creneau
             WHERE statut = 'disponible' AND TIMESTAMP(date_creneau, heure_debut) > NOW()
             ORDER BY date_creneau, heure_debut"
        )->fetchAll();
    }

    public function getById(int $id): array|false {
        $stmt = $this->db->prepare("SELECT * FROM creneau WHERE id_creneau = :id");
        $stmt->execute([':id' => $id]);
        return $stmt->fetch();
    }

    public function create(string $date, string $debut, string $fin, int $capacite): bool {
        $stmt = $this->db->prepare(
            "INSERT INTO creneau (date_creneau, heure_debut, heure_fin, capacite)
             VALUES (:date, :debut, :fin, :cap)"
        );
        return $stmt->execute([':date' => $date, ':debut' => $debut, ':fin' => $fin, ':cap' => $capacite]);
    }

    public function update(int $id, string $date, string $debut, string $fin, int $capacite, string $statut): bool {
        $stmt = $this->db->prepare(
            "UPDATE creneau
             SET date_creneau = :date, heure_debut = :debut, heure_fin = :fin,
                 capacite = :cap, statut = :statut
             WHERE id_creneau = :id"
        );
        return $stmt->execute([
            ':date' => $date, ':debut' => $debut, ':fin' => $fin,
            ':cap' => $capacite, ':statut' => $statut, ':id' => $id
        ]);
    }

    public function delete(int $id): bool {
        $stmt = $this->db->prepare("DELETE FROM creneau WHERE id_creneau = :id");
        return $stmt->execute([':id' => $id]);
    }

    public function countRdvActifs(int $id): int {
        $stmt = $this->db->prepare(
            "SELECT COUNT(*) FROM rendez_vous
             WHERE id_creneau = :id AND statut IN ('en_attente','confirme')"
        );
        $stmt->execute([':id' => $id]);
        return (int) $stmt->fetchColumn();
    }

    // Tous les créneaux avec le nombre de rdv actifs (back office)
    public function getAllAvecCompte(): array {
        return $this->db->query(
            "SELECT c.*,
                    (SELECT COUNT(*) FROM rendez_vous r
                     WHERE r.id_creneau = c.id_creneau AND r.statut IN ('en_attente','confirme')) AS actifs,
                    (SELECT COUNT(*) FROM rendez_vous r WHERE r.id_creneau = c.id_creneau) AS total
             FROM creneau c
             ORDER BY c.date_creneau, c.heure_debut"
        )->fetchAll();
    }

    public function countRdvTotal(int $id): int {
        $stmt = $this->db->prepare("SELECT COUNT(*) FROM rendez_vous WHERE id_creneau = :id");
        $stmt->execute([':id' => $id]);
        return (int) $stmt->fetchColumn();
    }

    // Règle métier: deux créneaux ne peuvent pas se chevaucher le même jour
    public function chevauche(string $date, string $debut, string $fin, int $excludeId = 0): bool {
        $stmt = $this->db->prepare(
            "SELECT COUNT(*) FROM creneau
             WHERE date_creneau = :d AND heure_debut < :fin AND heure_fin > :debut AND id_creneau <> :id"
        );
        $stmt->execute([':d' => $date, ':fin' => $fin, ':debut' => $debut, ':id' => $excludeId]);
        return $stmt->fetchColumn() > 0;
    }
}
