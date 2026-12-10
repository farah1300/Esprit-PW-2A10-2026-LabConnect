<?php
declare(strict_types=1);

/**
 * Contrôleur d'authentification (API JSON) : connexion, inscription, déconnexion, session courante.
 * Les règles (mot de passe haché, contrôle de saisie) sont dans le modèle Comptes.
 */
final class AuthController
{
    private Comptes $comptes;

    public function __construct(PDO $db)
    {
        $this->comptes = new Comptes($db);
    }

    /** Utilisateur connecté (ou null) : utilisé par les autres contrôleurs pour le contrôle d'accès. */
    public function utilisateur(): ?array
    {
        return $this->comptes->session();
    }

    /** POST /api/auth/login : connexion unique (patient ou administrateur, selon le rôle du compte) */
    public function connexion(array $data): never
    {
        json(['user' => $this->comptes->connexion($data)]);
    }

    /** POST /api/auth/register */
    public function inscription(array $data): never
    {
        $this->comptes->inscription($data);
        json(['ok' => true], 201);
    }

    /** POST /api/auth/logout et /api/admin/logout */
    public function deconnexion(): never
    {
        $_SESSION = [];
        session_regenerate_id(true);
        json(['ok' => true]);
    }

    /** GET /api/auth/me : session + jeton CSRF */
    public function moi(): never
    {
        $user = $this->utilisateur();
        json(['authenticated' => $user !== null, 'user' => $user, 'csrf' => $_SESSION['csrf'] ?? '']);
    }
}
