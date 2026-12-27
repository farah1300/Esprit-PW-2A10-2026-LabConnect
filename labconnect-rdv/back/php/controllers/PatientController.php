<?php
require_once __DIR__ . '/../models/Patient.php';
require_once __DIR__ . '/../models/RendezVous.php';

class PatientController {
    private Patient $patient;
    private RendezVous $rdv;

    public function __construct() {
        $this->patient = new Patient();
        $this->rdv = new RendezVous();
    }

    public function liste(string $q = ''): array {
        return $this->patient->getAllAvecStats(trim($q));
    }

    public function get(int $id): array|false {
        return $this->patient->getById($id);
    }

    public function historique(int $id): array {
        return $this->rdv->getByPatient($id);
    }
}
