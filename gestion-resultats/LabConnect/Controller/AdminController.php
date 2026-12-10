<?php
declare(strict_types=1);

/**
 * Contrôleur du Back Office (API JSON, administrateur uniquement — vérifié par le routeur) :
 * CRUD des résultats, analyses, médecins, transitions (valider / publier), valeur critique,
 * historique, statistiques globales et par résultat, relance de paiement, journal d'audit.
 */
final class AdminController
{
    private Resultats $resultats;

    public function __construct(private PDO $db, private int $admin)
    {
        $this->resultats = new Resultats($db);
    }

    /** GET /api/resultats/admin?q= */
    public function liste(): never
    {
        json($this->resultats->liste(texte($_GET['q'] ?? null), null));
    }

    /** POST /api/resultats/admin (Create) */
    public function creer(array $data): never
    {
        json(['id' => $this->resultats->sauver($data, null, $this->admin)], 201);
    }

    /** GET /api/resultats/admin/qualite : delta check, plausibilité, cohérence et score de priorité */
    public function qualite(): never
    {
        json(['resultats' => (new Qualite($this->db))->controler()]);
    }

    /** GET /api/resultats/admin/{id} (Read) */
    public function detail(int $id): never
    {
        json($this->resultats->detail($id, null));
    }

    /** PUT /api/resultats/admin/{id} (Update) */
    public function modifier(int $id, array $data): never
    {
        json(['id' => $this->resultats->sauver($data, $id, $this->admin)]);
    }

    /** DELETE /api/resultats/admin/{id} (Delete) */
    public function supprimer(int $id): never
    {
        $this->resultats->supprimer($id, $this->admin);
        json(['ok' => true]);
    }

    /** POST /api/resultats/admin/{id}/valider et /publier */
    public function transition(int $id, bool $valider): never
    {
        $this->resultats->transition($id, $valider, $this->admin);
        json(['ok' => true]);
    }

    /** POST /api/resultats/admin/{id}/confirmer-critique */
    public function confirmerCritique(int $id): never
    {
        $this->resultats->confirmerCritique($id, $this->admin);
        json(['ok' => true]);
    }

    /** GET /api/resultats/admin/{id}/historique */
    public function historique(int $id): never
    {
        json(['historique' => $this->resultats->historique($id)]);
    }

    /** GET /api/resultats/admin/{id}/statistiques : statistiques du résultat */
    public function statistiquesResultat(int $id): never
    {
        json(['statistiques' => $this->resultats->statistiquesResultat($id)]);
    }

    /** POST /api/resultats/admin/{id}/relancer : relance de paiement */
    public function relancer(int $id): never
    {
        $this->resultats->relancerPaiement($id, $this->admin);
        json(['ok' => true]);
    }

    /** GET /api/resultats/admin/references : patients, analyses, médecins */
    public function references(): never
    {
        json($this->resultats->references());
    }

    /** POST /api/resultats/admin/analyses */
    public function ajouterAnalyse(array $data): never
    {
        $this->resultats->analyse($data);
        json(['ok' => true], 201);
    }

    /** POST /api/resultats/admin/medecins */
    public function ajouterMedecin(array $data): never
    {
        $this->resultats->medecin($data);
        json(['ok' => true], 201);
    }

    /** GET /api/resultats/admin/statistiques : tableau de bord (filtres validés, requêtes préparées) */
    public function statistiques(): never
    {
        json($this->resultats->tableauDeBord($this->resultats->filtresStatistiques($_GET)));
    }

    /** GET /api/resultats/admin/journal : journal d'audit global filtré */
    public function journal(): never
    {
        json(['actions' => Journal::actions(), 'journal' => Journal::recent($this->db, texte($_GET['action'] ?? null),
            texte($_GET['q'] ?? null), texte($_GET['du'] ?? null), texte($_GET['au'] ?? null), (int) ($_GET['limite'] ?? 100))]);
    }
}
