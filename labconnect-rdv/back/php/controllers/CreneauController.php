<?php
require_once __DIR__ . '/../models/Creneau.php';

class CreneauController {
    private Creneau $m;

    public function __construct() {
        $this->m = new Creneau();
    }

    public function liste(): array {
        return $this->m->getAllAvecCompte();
    }

    public function get(int $id): array|false {
        return $this->m->getById($id);
    }

    private function valider(array $p, ?int $id): array {
        $erreurs = [];
        $date  = trim($p['date_creneau'] ?? '');
        $debut = trim($p['heure_debut'] ?? '');
        $fin   = trim($p['heure_fin'] ?? '');
        $cap   = (int) ($p['capacite'] ?? 0);
        $statut = $p['statut'] ?? 'disponible';

        $d = DateTime::createFromFormat('Y-m-d', $date);
        if (!$d || $d->format('Y-m-d') !== $date) {
            $erreurs[] = "La date est invalide.";
        } elseif ($id === null && $date < date('Y-m-d')) {
            $erreurs[] = "Impossible de créer un créneau dans le passé.";
        }
        if (!preg_match('/^\d{2}:\d{2}$/', $debut) || !preg_match('/^\d{2}:\d{2}$/', $fin)) {
            $erreurs[] = "Les heures sont invalides.";
        } elseif ($fin <= $debut) {
            $erreurs[] = "L'heure de fin doit être après l'heure de début.";
        }
        if ($cap < 1 || $cap > 20) $erreurs[] = "La capacité doit être entre 1 et 20.";
        if (!in_array($statut, ['disponible', 'complet', 'ferme'], true)) $erreurs[] = "Statut invalide.";

        if (empty($erreurs)) {
            if ($this->m->chevauche($date, $debut, $fin, $id ?? 0)) {
                $erreurs[] = "Ce créneau chevauche un créneau existant le même jour.";
            }
            if ($id !== null) {
                $actifs = $this->m->countRdvActifs($id);
                if ($cap < $actifs) {
                    $erreurs[] = "La capacité ne peut pas être inférieure aux $actifs rendez-vous déjà réservés.";
                } elseif ($statut === 'disponible' && $actifs >= $cap) {
                    $erreurs[] = "Ce créneau est plein : il ne peut pas être disponible.";
                }
            }
        }
        return $erreurs;
    }

    public function ajouter(array $p): array {
        $erreurs = $this->valider($p, null);
        if (empty($erreurs)) {
            $this->m->create(trim($p['date_creneau']), trim($p['heure_debut']), trim($p['heure_fin']), (int) $p['capacite']);
        }
        return $erreurs;
    }

    public function modifier(int $id, array $p): array {
        $erreurs = $this->valider($p, $id);
        if (empty($erreurs)) {
            $this->m->update($id, trim($p['date_creneau']), trim($p['heure_debut']), trim($p['heure_fin']), (int) $p['capacite'], $p['statut']);
        }
        return $erreurs;
    }

    // Règle: un créneau qui a (ou a eu) des rendez-vous ne se supprime pas, on le ferme
    public function supprimer(int $id): ?string {
        if ($this->m->countRdvTotal($id) > 0) {
            return "Ce créneau a des rendez-vous. Passez-le en « fermé » au lieu de le supprimer.";
        }
        $this->m->delete($id);
        return null;
    }
}
