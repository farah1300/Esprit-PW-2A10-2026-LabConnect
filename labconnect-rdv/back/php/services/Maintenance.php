<?php
require_once __DIR__ . '/../models/RendezVous.php';
require_once __DIR__ . '/Notificateur.php';

class Maintenance {
    // Règle avancée: un rendez-vous "en attente" non confirmé à temps est annulé automatiquement
    // (le créneau redevient libre et le patient est prévenu).
    public static function lancer(): void {
        static $fait = false;
        if ($fait) return;
        $fait = true;
        try {
            $model = new RendezVous();
            foreach ($model->expirants(DELAI_RESERVATION_H) as $r) {
                $model->changerStatut((int) $r['id_rdv'], 'annule');
                Notificateur::envoyer($r,
                    "Votre rendez-vous du " . date('d/m/Y', strtotime($r['date_creneau'])) . " à " . substr($r['heure_debut'], 0, 5)
                    . " a été annulé automatiquement : le laboratoire ne l'a pas confirmé à temps. Vous pouvez réserver un autre créneau.");
            }
        } catch (Throwable $e) {
            error_log('LabConnect maintenance: ' . $e->getMessage());
        }
    }
}
