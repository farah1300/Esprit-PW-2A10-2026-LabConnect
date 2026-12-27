<?php
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/Creneau.php';

class RendezVous {
    private PDO $db;

    public function __construct() {
        $this->db = Database::getConnection();
    }

    public function getAll(): array {
        $sql = "SELECT r.*, p.nom AS patient_nom, p.prenom AS patient_prenom, p.email AS patient_email, c.date_creneau, c.heure_debut, c.heure_fin
                FROM rendez_vous r
                INNER JOIN creneau c ON r.id_creneau = c.id_creneau
                LEFT JOIN " . TABLE_USERS . " p ON p.id = r.id_patient
                ORDER BY c.date_creneau, c.heure_debut";
        return $this->db->query($sql)->fetchAll();
    }

    public function getByPatient(int $idPatient): array {
        $sql = "SELECT r.*, p.nom AS patient_nom, p.prenom AS patient_prenom, p.email AS patient_email, c.date_creneau, c.heure_debut, c.heure_fin
                FROM rendez_vous r
                INNER JOIN creneau c ON r.id_creneau = c.id_creneau
                LEFT JOIN " . TABLE_USERS . " p ON p.id = r.id_patient
                WHERE r.id_patient = :p
                ORDER BY c.date_creneau";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([':p' => $idPatient]);
        return $stmt->fetchAll();
    }

    public function getById(int $id): array|false {
        $sql = "SELECT r.*, p.nom AS patient_nom, p.prenom AS patient_prenom, p.email AS patient_email, c.date_creneau, c.heure_debut, c.heure_fin
                FROM rendez_vous r
                INNER JOIN creneau c ON r.id_creneau = c.id_creneau
                LEFT JOIN " . TABLE_USERS . " p ON p.id = r.id_patient
                WHERE r.id_rdv = :id";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([':id' => $id]);
        return $stmt->fetch();
    }

    public function reserver(int $idCreneau, int $idPatient, string $type, ?string $remarque, ?string $ordonnance = null): bool {
        // Autorisation: le compte doit exister, être un Patient et être actif
        $stmt = $this->db->prepare(
            "SELECT COUNT(*)
             FROM " . TABLE_USERS . " u
             INNER JOIN " . TABLE_ROLES . " rl ON rl.id = u.id_role
             WHERE u.id = :p AND LOWER(rl.nom) = 'patient' AND u.statut = 1"
        );
        $stmt->execute([':p' => $idPatient]);
        if ($stmt->fetchColumn() == 0) {
            throw new Exception("Compte patient introuvable ou désactivé.");
        }

        $creneauModel = new Creneau();
        $creneau = $creneauModel->getById($idCreneau);

        if (!$creneau || $creneau['statut'] !== 'disponible') {
            throw new Exception("Créneau indisponible.");
        }
        if (strtotime($creneau['date_creneau'] . ' ' . $creneau['heure_debut']) < time()) {
            throw new Exception("Impossible de réserver dans le passé.");
        }
        // Règle avancée: réservation au moins DELAI_RESERVATION_H heures à l'avance
        if (strtotime($creneau['date_creneau'] . ' ' . $creneau['heure_debut']) < time() + DELAI_RESERVATION_H * 3600) {
            throw new Exception("Les réservations se font au moins " . DELAI_RESERVATION_H . " h à l'avance.");
        }
        $stmt = $this->db->prepare(
            "SELECT COUNT(*) FROM rendez_vous
             WHERE id_creneau = :c AND id_patient = :p AND statut IN ('en_attente','confirme')"
        );
        $stmt->execute([':c' => $idCreneau, ':p' => $idPatient]);
        if ($stmt->fetchColumn() > 0) {
            throw new Exception("Vous avez déjà réservé ce créneau.");
        }
        // Règle avancée: limite de rendez-vous actifs par patient et par jour
        $stmt = $this->db->prepare(
            "SELECT COUNT(*) FROM rendez_vous r
             INNER JOIN creneau c ON r.id_creneau = c.id_creneau
             WHERE r.id_patient = :p AND c.date_creneau = :d AND r.statut IN ('en_attente','confirme')"
        );
        $stmt->execute([':p' => $idPatient, ':d' => $creneau['date_creneau']]);
        if ($stmt->fetchColumn() >= MAX_RDV_PAR_JOUR) {
            throw new Exception("Maximum " . MAX_RDV_PAR_JOUR . " rendez-vous par jour.");
        }
        if ($creneauModel->countRdvActifs($idCreneau) >= $creneau['capacite']) {
            throw new Exception("Créneau complet.");
        }

        $stmt = $this->db->prepare(
            "INSERT INTO rendez_vous (id_creneau, id_patient, type_analyse, remarque, ordonnance)
             VALUES (:c, :p, :t, :r, :o)"
        );
        $ok = $stmt->execute([':c' => $idCreneau, ':p' => $idPatient, ':t' => $type, ':r' => $remarque, ':o' => $ordonnance]);

        if ($ok && $creneauModel->countRdvActifs($idCreneau) >= $creneau['capacite']) {
            $this->db->prepare("UPDATE creneau SET statut = 'complet' WHERE id_creneau = :id")
                     ->execute([':id' => $idCreneau]);
        }
        return $ok;
    }

    public function modifier(int $id, string $type, ?string $remarque): bool {
        $stmt = $this->db->prepare(
            "UPDATE rendez_vous SET type_analyse = :t, remarque = :r WHERE id_rdv = :id"
        );
        return $stmt->execute([':t' => $type, ':r' => $remarque, ':id' => $id]);
    }

    public function changerStatut(int $id, string $statut): bool {
        $permis = ['en_attente', 'confirme', 'refuse', 'annule'];
        if (!in_array($statut, $permis, true)) {
            throw new Exception("Statut invalide.");
        }
        $stmt = $this->db->prepare("UPDATE rendez_vous SET statut = :s WHERE id_rdv = :id");
        $ok = $stmt->execute([':s' => $statut, ':id' => $id]);

        if ($ok && in_array($statut, ['refuse', 'annule'], true)) {
            $rdv = $this->getById($id);
            $this->db->prepare(
                "UPDATE creneau SET statut = 'disponible'
                 WHERE id_creneau = :c AND statut = 'complet'"
            )->execute([':c' => $rdv['id_creneau']]);
        }
        return $ok;
    }

    public function delete(int $id): bool {
        $stmt = $this->db->prepare("DELETE FROM rendez_vous WHERE id_rdv = :id");
        return $stmt->execute([':id' => $id]);
    }

    // Refus avec motif obligatoire
    public function refuserAvecMotif(int $id, string $motif): bool {
        $ok = $this->changerStatut($id, 'refuse');
        $this->db->prepare("UPDATE rendez_vous SET motif_refus = :m WHERE id_rdv = :id")
                 ->execute([':m' => $motif, ':id' => $id]);
        return $ok;
    }

    // Recalcule disponible / complet d'un créneau selon ses rendez-vous actifs
    private function synchroniserCreneau(int $idCreneau): void {
        $creneauModel = new Creneau();
        $c = $creneauModel->getById($idCreneau);
        if (!$c || $c['statut'] === 'ferme') return;
        $nouveau = $creneauModel->countRdvActifs($idCreneau) >= $c['capacite'] ? 'complet' : 'disponible';
        if ($nouveau !== $c['statut']) {
            $this->db->prepare("UPDATE creneau SET statut = :s WHERE id_creneau = :id")
                     ->execute([':s' => $nouveau, ':id' => $idCreneau]);
        }
    }

    // L'admin déplace un rendez-vous vers un autre créneau
    public function deplacer(int $id, int $idNouveauCreneau): void {
        $rdv = $this->getById($id);
        if (!$rdv) throw new Exception("Rendez-vous introuvable.");
        if (!in_array($rdv['statut'], ['en_attente', 'confirme'], true)) {
            throw new Exception("Seul un rendez-vous actif peut être déplacé.");
        }
        if ($idNouveauCreneau === (int) $rdv['id_creneau']) {
            throw new Exception("Choisissez un autre créneau.");
        }
        $creneauModel = new Creneau();
        $n = $creneauModel->getById($idNouveauCreneau);
        if (!$n || $n['statut'] !== 'disponible') throw new Exception("Ce créneau n'est pas disponible.");
        if (strtotime($n['date_creneau'] . ' ' . $n['heure_debut']) < time()) {
            throw new Exception("Impossible de choisir un créneau dans le passé.");
        }
        if ($creneauModel->countRdvActifs($idNouveauCreneau) >= $n['capacite']) {
            throw new Exception("Ce créneau est complet.");
        }

        $this->db->beginTransaction();
        try {
            $this->db->prepare("UPDATE rendez_vous SET id_creneau = :c WHERE id_rdv = :id")
                     ->execute([':c' => $idNouveauCreneau, ':id' => $id]);
            $this->synchroniserCreneau((int) $rdv['id_creneau']);
            $this->synchroniserCreneau($idNouveauCreneau);
            $this->db->commit();
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    // Rendez-vous "en attente" dont le créneau commence dans moins de $heures h
    public function expirants(int $heures): array {
        $h = (int) $heures;
        return $this->db->query(
            "SELECT r.*, p.nom AS patient_nom, p.prenom AS patient_prenom, p.email AS patient_email,
                    c.date_creneau, c.heure_debut, c.heure_fin
             FROM rendez_vous r
             INNER JOIN creneau c ON r.id_creneau = c.id_creneau
             LEFT JOIN " . TABLE_USERS . " p ON p.id = r.id_patient
             WHERE r.statut = 'en_attente'
               AND TIMESTAMP(c.date_creneau, c.heure_debut) <= DATE_ADD(NOW(), INTERVAL $h HOUR)"
        )->fetchAll();
    }

    // Statistiques du tableau de bord
    public function stats(): array {
        $n = fn(string $sql) => (int) $this->db->query($sql)->fetchColumn();
        $total = $n("SELECT COUNT(*) FROM rendez_vous");
        $annules = $n("SELECT COUNT(*) FROM rendez_vous WHERE statut = 'annule'");
        return [
            'aujourdhui' => $n("SELECT COUNT(*) FROM rendez_vous r INNER JOIN creneau c ON r.id_creneau = c.id_creneau
                                WHERE c.date_creneau = CURDATE() AND r.statut IN ('en_attente','confirme')"),
            'en_attente' => $n("SELECT COUNT(*) FROM rendez_vous WHERE statut = 'en_attente'"),
            'confirmes'  => $n("SELECT COUNT(*) FROM rendez_vous WHERE statut = 'confirme'"),
            'libres'     => $n("SELECT COUNT(*) FROM creneau WHERE statut = 'disponible' AND TIMESTAMP(date_creneau, heure_debut) > NOW()"),
            'total'      => $total,
            'taux_annulation' => $total > 0 ? (int) round($annules * 100 / $total) : 0,
            'top' => $this->db->query(
                "SELECT type_analyse, COUNT(*) AS n FROM rendez_vous
                 GROUP BY type_analyse ORDER BY n DESC, type_analyse LIMIT 5"
            )->fetchAll(),
        ];
    }
}
