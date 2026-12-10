<?php
declare(strict_types=1);

/**
 * Contrôleur de l'espace patient (API JSON) : rendez-vous, résultats publiés, évolution,
 * notifications, paiement test et PDF sécurisé (paiement obligatoire).
 * Chaque méthode ne travaille que sur les données du patient connecté ($patient).
 */
final class PatientController
{
    private Resultats $resultats;
    private Paiements $paiements;

    public function __construct(private PDO $db, private int $patient)
    {
        $this->resultats = new Resultats($db);
        $this->paiements = new Paiements($db, new StripeTest());
    }

    /** POST /api/appointments */
    public function rendezVous(array $data): never
    {
        $this->resultats->rendezVous($this->patient, $data);
        json(['ok' => true], 201);
    }

    /** GET /api/resultats/patient?q= */
    public function liste(): never
    {
        json($this->resultats->liste(texte($_GET['q'] ?? null), $this->patient));
    }

    /** GET /api/resultats/patient/{id} */
    public function detail(int $id): never
    {
        $this->proprietaire($id, 'consultation');
        json($this->resultats->detail($id, $this->patient));
    }

    /** GET /api/resultats/patient/evolution : uniquement ses valeurs publiées et réglées */
    public function evolution(): never
    {
        json(['series' => $this->resultats->getEvolutionPatient($this->patient)]);
    }

    /** GET /api/resultats/patient/notifications */
    public function notifications(): never
    {
        json(Notifications::liste($this->db, $this->patient));
    }

    /** POST /api/resultats/patient/notifications/lire */
    public function lireNotifications(array $data): never
    {
        $id = $data['id'] ?? null;
        exiger($id === null || idValide($id) > 0, 'Notification invalide.');
        Notifications::marquerLues($this->db, $this->patient, $id === null ? null : idValide($id));
        json(['ok' => true]);
    }

    /** GET /api/resultats/patient/{id}/pdf : paiement obligatoire (402 sinon) */
    public function pdf(int $id): never
    {
        $this->proprietaire($id, 'téléchargement du PDF');
        $row = $this->resultats->detail($id, $this->patient);
        exiger($row['paiement'] === 'payé', 'Le paiement est obligatoire pour ouvrir le PDF.', 402);
        $code = Verification::code($this->db, $id);
        exiger($code !== null, 'Résultat introuvable.', 404);
        Journal::noter($this->db, $id, $this->patient, 'pdf');
        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="LabConnect-resultat-' . $id . '.pdf"');
        echo resultatPdf($row, ['code' => Verification::formater($code), 'url' => Verification::url($id, $code)]);
        exit;
    }

    /** POST /api/resultats/patient/{id}/(payer|paiement-demo|synchroniser) : paiement-demo reçoit la carte de test saisie sur la page de paiement */
    public function paiement(int $id, string $action, array $data = []): never
    {
        $this->proprietaire($id, 'paiement');
        json($this->paiements->traiter($id, $this->patient, $action, $data));
    }

    /** POST /api/resultats/patient/{id}/partager : lien temporaire + QR code pour un médecin */
    public function partager(int $id, array $data): never
    {
        $this->proprietaire($id, 'partage');
        json((new Partages($this->db))->creer($this->patient, $id, $data), 201);
    }

    /** GET /api/resultats/patient/partages */
    public function partages(): never
    {
        json(['partages' => (new Partages($this->db))->liste($this->patient)]);
    }

    /** POST /api/resultats/patient/partages/{id}/revoquer */
    public function revoquerPartage(int $id): never
    {
        (new Partages($this->db))->revoquer($this->patient, $id);
        json(['ok' => true]);
    }

    /**
     * Cloisonnement des dossiers : un patient n'accède qu'à SES résultats.
     * Si l'identifiant demandé appartient à un autre patient (ex. URL modifiée à la main),
     * l'accès est refusé (HTTP 403) et la tentative est inscrite dans le journal d'audit.
     */
    private function proprietaire(int $id, string $quoi): void
    {
        $row = sql($this->db, 'SELECT patient_id FROM resultats WHERE id=?', [$id])->fetch();
        exiger((bool) $row, 'Résultat introuvable.', 404);
        if ((int) $row['patient_id'] !== $this->patient) {
            Journal::noter($this->db, $id, $this->patient, 'acces_refuse',
                ['note' => 'Tentative de ' . $quoi . ' : ce résultat appartient à un autre patient']);
            throw new ApplicationError('Accès refusé : ce résultat appartient à un autre patient.', 403);
        }
    }
}
