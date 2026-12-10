<?php
declare(strict_types=1);

/**
 * Contrôleur des pages HTML : choisit la vue (View/FrontOffice ou View/BackOffice)
 * et contrôle l'accès aux pages du Back Office (administrateur connecté).
 */
final class PageController
{
    /** Routes du Front Office => vue */
    public const FRONT = [
        '/accueil' => 'accueil', '/connexion' => 'connexion', '/conseil' => 'conseil',
        '/resultats/' => 'mes-resultats', '/resultats/evolution' => 'evolution', '/resultats/paiement' => 'paiement', '/resultats/carte' => 'carte', '/profil' => 'profil',
    ];

    /** Routes du Back Office => vue (accès administrateur) */
    public const BACK = [
        '/admin/' => 'tableau-de-bord', '/admin/resultats' => 'resultats', '/gestion-resultats' => 'resultats',
        '/admin/statistiques' => 'statistiques', '/admin/patients' => 'patients',
        '/admin/paiements' => 'paiements', '/admin/journal' => 'journal', '/admin/circuit' => 'circuit', '/admin/utilisateurs' => 'utilisateurs',
    ];

    public function __construct(private string $csrf) {}

    /** Pages de l'espace patient : connexion obligatoire (sinon redirection vers /connexion). */
    public const ESPACE_PATIENT = ['/resultats/' => 'resultats', '/resultats/evolution' => 'evolution', '/resultats/paiement' => 'resultats', '/resultats/carte' => 'carte', '/profil' => 'profil'];

    /**
     * Entrée du site (http://localhost/LabConnect/) : chacun arrive directement dans SON espace.
     * Visiteur → page de connexion ; patient → Mes résultats ; administrateur → Back Office.
     */
    public function entree(?array $utilisateur): never
    {
        rediriger(match ($utilisateur['role'] ?? null) {
            'admin' => '/admin/',
            'user' => '/resultats/',
            default => '/connexion',
        });
    }

    public function front(string $route, ?array $utilisateur = null): never
    {
        if (isset(self::ESPACE_PATIENT[$route])) {
            if ($utilisateur === null) {
                header('Location: ' . urlRoute('/connexion') . '&redirect=' . self::ESPACE_PATIENT[$route], true, 302);
                exit;
            }
            if ($utilisateur['role'] === 'admin') rediriger('/admin/');
        }
        page('FrontOffice/' . self::FRONT[$route], $this->csrf);
    }

    /** Vérification publique d'un PDF (QR code) : aucune donnée de santé n'est affichée. */
    public function verifier(PDO $db): never
    {
        $now = time();
        $essais = array_values(array_filter($_SESSION['verifications'] ?? [], fn ($time) => $time > $now - 600));
        exiger(count($essais) < 30, 'Trop de vérifications. Réessayez dans 10 minutes.', 429);
        $_SESSION['verifications'] = [...$essais, $now];
        $verification = Verification::verifier($db, idValide($_GET['id'] ?? null), texte($_GET['code'] ?? null));
        page('FrontOffice/verifier', $this->csrf, ['verification' => $verification]);
    }

    /** Lien de partage envoyé à un médecin (public, lecture seule, limité dans le temps). */
    public function partage(PDO $db): never
    {
        $now = time();
        $essais = array_values(array_filter($_SESSION['partages'] ?? [], fn ($time) => $time > $now - 600));
        exiger(count($essais) < 60, 'Trop de consultations. Réessayez dans 10 minutes.', 429);
        $_SESSION['partages'] = [...$essais, $now];
        header('Referrer-Policy: no-referrer');
        header('X-Robots-Tag: noindex, nofollow');
        page('FrontOffice/partage', $this->csrf, ['partage' => (new Partages($db))->consulter(texte($_GET['t'] ?? null))]);
    }

    /** Page du Back Office : redirige vers la page de connexion si l'utilisateur n'est pas administrateur. */
    public function back(string $route, ?array $utilisateur): never
    {
        if (($utilisateur['role'] ?? '') !== 'admin') rediriger('/connexion');
        page('BackOffice/' . self::BACK[$route], $this->csrf);
    }

    public function erreur(string $message): never
    {
        page('erreur', $this->csrf, ['message' => $message]);
    }
}
