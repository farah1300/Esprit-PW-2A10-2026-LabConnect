<?php
require_once __DIR__ . '/../models/Notification.php';
require_once __DIR__ . '/Mailer.php';

class Notificateur {
    // Notification sur le site + email au patient (si l'email est activé)
    public static function envoyer(array $rdv, string $message): void {
        (new Notification())->create((int) $rdv['id_rdv'], $message);
        Mailer::envoyer($rdv['patient_email'] ?? null, 'LabConnect : votre rendez-vous', $message);
    }
}
