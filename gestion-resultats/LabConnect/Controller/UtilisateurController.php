<?php
declare(strict_types=1);

/**
 * Contrôleur des comptes utilisateurs (API JSON).
 *  - Back Office (administrateur uniquement, vérifié par le routeur) : CRUD complet des utilisateurs.
 *  - Espace connecté : chacun gère SON compte (profil, mot de passe, suppression).
 * Les règles métier et les contrôles de saisie sont dans le modèle Utilisateurs.
 */
final class UtilisateurController
{
    private Utilisateurs $utilisateurs;

    public function __construct(PDO $db, private int $moi)
    {
        $this->utilisateurs = new Utilisateurs($db);
    }

    /* ---------- Back Office ---------- */

    /** GET /api/admin/utilisateurs?q=&role=&etat= (Read : liste) */
    public function liste(): never
    {
        json(['utilisateurs' => $this->utilisateurs->liste(texte($_GET['q'] ?? null), texte($_GET['role'] ?? null), texte($_GET['etat'] ?? null)),
            'moi' => $this->moi]);
    }

    /** GET /api/admin/utilisateurs/{id} (Read : détail) */
    public function detail(int $id): never
    {
        json($this->utilisateurs->detail($id));
    }

    /** POST /api/admin/utilisateurs (Create) */
    public function creer(array $data): never
    {
        json(['id' => $this->utilisateurs->creer($data)], 201);
    }

    /** PUT /api/admin/utilisateurs/{id} (Update) */
    public function modifier(int $id, array $data): never
    {
        $hash = $this->utilisateurs->modifier($id, $data, $this->moi);
        if ($id === $this->moi) $_SESSION['version'] = hash('sha256', $hash); // l'admin garde sa session s'il change son mot de passe
        json(['ok' => true]);
    }

    /** DELETE /api/admin/utilisateurs/{id} (Delete) */
    public function supprimer(int $id): never
    {
        $this->utilisateurs->supprimer($id, $this->moi);
        json(['ok' => true]);
    }

    /* ---------- Mon compte ---------- */

    /** GET /api/compte */
    public function monCompte(): never
    {
        json($this->utilisateurs->detail($this->moi));
    }

    /** PUT /api/compte */
    public function modifierMonCompte(array $data): never
    {
        json($this->utilisateurs->modifierProfil($this->moi, $data));
    }

    /** POST /api/compte/mot-de-passe */
    public function changerMotDePasse(array $data): never
    {
        $hash = $this->utilisateurs->changerMotDePasse($this->moi, $data);
        session_regenerate_id(true);
        $_SESSION['version'] = hash('sha256', $hash); // les AUTRES sessions de ce compte sont coupées
        json(['ok' => true]);
    }

    /** DELETE /api/compte */
    public function supprimerMonCompte(array $data): never
    {
        $this->utilisateurs->supprimerSonCompte($this->moi, $data);
        $_SESSION = [];
        session_regenerate_id(true);
        json(['ok' => true]);
    }
}
