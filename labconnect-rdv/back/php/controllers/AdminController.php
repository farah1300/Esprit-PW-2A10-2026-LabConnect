<?php
require_once __DIR__ . '/../models/Creneau.php';
require_once __DIR__ . '/../models/RendezVous.php';
require_once __DIR__ . '/../services/Notificateur.php';

class AdminController {
    private RendezVous $rdv;
    private Creneau $creneau;

    public function __construct() {
        $this->rdv = new RendezVous();
        $this->creneau = new Creneau();
    }

    // 1) compte de secours de config/admin.php  2) compte Admin de la table utilisateurs (email + mot de passe)
    public function connexion(string $user, string $pass): bool {
        if (hash_equals(ADMIN_USER, $user) && password_verify($pass, ADMIN_HASH)) {
            return true;
        }
        $stmt = Database::getConnection()->prepare(
            "SELECT u.mot_de_passe
             FROM " . TABLE_USERS . " u
             INNER JOIN " . TABLE_ROLES . " r ON r.id = u.id_role
             WHERE u.email = :e AND LOWER(r.nom) = 'admin' AND u.statut = 1"
        );
        $stmt->execute([':e' => $user]);
        $hash = $stmt->fetchColumn();
        return $hash !== false && password_verify($pass, $hash);
    }

    public function tous(?string $statut = null): array {
        $liste = $this->rdv->getAll();
        if ($statut && in_array($statut, ['en_attente', 'confirme', 'refuse', 'annule'], true)) {
            $liste = array_values(array_filter($liste, fn($r) => $r['statut'] === $statut));
        }
        return $liste;
    }

    public function compteurs(): array {
        $c = ['en_attente' => 0, 'confirme' => 0, 'refuse' => 0, 'annule' => 0];
        foreach ($this->rdv->getAll() as $r) {
            $c[$r['statut']]++;
        }
        return $c;
    }

    public function stats(): array {
        return $this->rdv->stats();
    }

    public function get(int $id): array|false {
        return $this->rdv->getById($id);
    }

    public function creneauxLibres(): array {
        return $this->creneau->getDisponiblesAdmin();
    }

    private function libelleRdv(array $r): string {
        return date('d/m/Y', strtotime($r['date_creneau'])) . ' à ' . substr($r['heure_debut'], 0, 5);
    }

    private function charger(int $id): array {
        $r = $this->rdv->getById($id);
        if (!$r) throw new Exception("Rendez-vous introuvable.");
        return $r;
    }

    // Règle: seul un rdv "en attente" peut être confirmé
    public function confirmer(int $id): void {
        $r = $this->charger($id);
        if ($r['statut'] !== 'en_attente') throw new Exception("Seul un rendez-vous en attente peut être confirmé.");
        $this->rdv->changerStatut($id, 'confirme');
        Notificateur::envoyer($r, "Votre rendez-vous du " . $this->libelleRdv($r) . " est confirmé.");
    }

    // Règle: seul un rdv "en attente" peut être refusé, avec un motif obligatoire
    public function refuser(int $id, string $motif): void {
        $motif = trim($motif);
        if (strlen($motif) < 3) throw new Exception("Le motif du refus est obligatoire (min 3 caractères).");
        if (strlen($motif) > 255) throw new Exception("Le motif est trop long (max 255).");
        $r = $this->charger($id);
        if ($r['statut'] !== 'en_attente') throw new Exception("Seul un rendez-vous en attente peut être refusé.");
        $this->rdv->refuserAvecMotif($id, $motif);
        Notificateur::envoyer($r, "Votre rendez-vous du " . $this->libelleRdv($r) . " a été refusé. Motif : " . $motif . ". Vous pouvez choisir un autre créneau.");
    }

    public function annuler(int $id): void {
        $r = $this->charger($id);
        if (!in_array($r['statut'], ['en_attente', 'confirme'], true)) throw new Exception("Ce rendez-vous est déjà clôturé.");
        $this->rdv->changerStatut($id, 'annule');
        Notificateur::envoyer($r, "Votre rendez-vous du " . $this->libelleRdv($r) . " a été annulé par le laboratoire.");
    }

    // Règle avancée: déplacer un rendez-vous vers un autre créneau libre
    public function deplacer(int $id, int $idCreneau): void {
        $avant = $this->charger($id);
        $this->rdv->deplacer($id, $idCreneau);
        $apres = $this->charger($id);
        Notificateur::envoyer($avant, "Le laboratoire a déplacé votre rendez-vous du " . $this->libelleRdv($avant)
            . " au " . $this->libelleRdv($apres) . ".");
    }

    public function supprimer(int $id): void {
        $r = $this->charger($id);
        // Si le rdv était actif, on libère d'abord le créneau
        if (in_array($r['statut'], ['en_attente', 'confirme'], true)) {
            $this->rdv->changerStatut($id, 'annule');
        }
        if (!empty($r['ordonnance'])) {
            @unlink(__DIR__ . '/../uploads/ordonnances/' . basename($r['ordonnance']));
        }
        $this->rdv->delete($id);
    }

    public function modifier(int $id, array $post): array {
        $type = trim($post['type_analyse'] ?? '');
        $remarque = trim($post['remarque'] ?? '');
        $erreurs = [];
        if ($type === '' || strlen($type) < 3) $erreurs[] = "Le type d'analyse est obligatoire.";
        if (strlen($remarque) > 500) $erreurs[] = "La remarque est trop longue (max 500).";
        if (empty($erreurs)) {
            $this->rdv->modifier($id, $type, $remarque ?: null);
        }
        return $erreurs;
    }
}
