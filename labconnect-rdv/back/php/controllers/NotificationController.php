<?php
require_once __DIR__ . '/../models/Notification.php';

class NotificationController {
    private Notification $notif;

    public function __construct() {
        $this->notif = new Notification();
    }

    public function liste(int $idPatient): array {
        return $this->notif->getByPatient($idPatient);
    }

    public function compteur(int $idPatient): int {
        return $this->notif->compterNonLues($idPatient);
    }

    public function parRdv(int $idRdv): array {
        return $this->notif->getByRdv($idRdv);
    }

    public function marquerLue(int $idNotif, int $idPatient): void {
        $this->notif->marquerLue($idNotif, $idPatient);
    }

    public function marquerToutesLues(int $idPatient): void {
        $this->notif->marquerLues($idPatient);
    }
}
