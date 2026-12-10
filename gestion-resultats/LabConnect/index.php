<?php
declare(strict_types=1);

/**
 * LabConnect – contrôleur frontal (point d'entrée unique, architecture MVC).
 *
 *   config/      configuration et connexion PDO
 *   Model/       modèles (accès aux données et règles métier)
 *   View/        vues FrontOffice/ et BackOffice/ (HTML)
 *   Controller/  contrôleurs (reçoivent la requête, appellent le modèle, renvoient une vue ou du JSON)
 *   Core/        outils techniques (fonctions utilitaires, PDF, QR code, paiement test)
 *   public/      ressources statiques (CSS, JS, images, polices)
 *
 * Toutes les URL passent par index.php?route=... (XAMPP, sans réécriture d'URL).
 */

require __DIR__ . '/config/config.php';
require __DIR__ . '/Core/Support.php';
require __DIR__ . '/Core/Pdf.php';

// Chargement automatique des classes : Model/, Controller/, Core/
spl_autoload_register(function (string $classe): void {
    foreach (['Model', 'Controller', 'Core'] as $dossier) {
        $fichier = __DIR__ . '/' . $dossier . '/' . $classe . '.php';
        if (preg_match('/^[A-Za-z]+$/D', $classe) === 1 && is_file($fichier)) {
            require $fichier;
            return;
        }
    }
});

if (!in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1', '::ffff:127.0.0.1'], true)) {
    http_response_code(403);
    exit('Cette démo est accessible depuis localhost.');
}

header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Content-Security-Policy: ' . APP_CSP);
date_default_timezone_set(APP_FUSEAU);

session_name(APP_SESSION);
session_start([
    'use_only_cookies' => true,
    'use_strict_mode' => true,
    'cookie_httponly' => true,
    'cookie_samesite' => 'Lax',
    'cookie_secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
]);
$_SESSION['csrf'] ??= bin2hex(random_bytes(24));
$csrf = $_SESSION['csrf'];
$route = texte($_GET['route'] ?? '/');
$methode = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$isApi = str_starts_with($route, '/api/');
$pages = new PageController($csrf);

try {
    /* ================= API JSON ================= */
    if ($isApi) {
        $data = [];
        if ($methode !== 'GET') {
            exiger(hash_equals($csrf, $_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''), 'La session a changé. Rechargez la page.', 403);
            $data = dataJson();
        }
        $db = connexion();
        $auth = new AuthController($db);

        // Authentification (publique)
        if ($methode === 'POST' && $route === '/api/auth/login') $auth->connexion($data);
        if ($methode === 'POST' && $route === '/api/auth/register') $auth->inscription($data);
        if ($methode === 'POST' && in_array($route, ['/api/auth/logout', '/api/admin/logout'], true)) $auth->deconnexion();
        if ($methode === 'GET' && $route === '/api/auth/me') $auth->moi();

        // Tout le reste exige une session
        $user = $auth->utilisateur();
        exiger($user !== null, 'Veuillez vous connecter.', 401);

        // Mon compte (patient ou administrateur connecté)
        if ($route === '/api/compte' || $route === '/api/compte/mot-de-passe') {
            $compte = new UtilisateurController($db, $user['id']);
            if ($methode === 'GET' && $route === '/api/compte') $compte->monCompte();
            if ($methode === 'PUT' && $route === '/api/compte') $compte->modifierMonCompte($data);
            if ($methode === 'DELETE' && $route === '/api/compte') $compte->supprimerMonCompte($data);
            if ($methode === 'POST' && $route === '/api/compte/mot-de-passe') $compte->changerMotDePasse($data);
            throw new ApplicationError('Méthode non autorisée.', 405);
        }

        // Gestion des utilisateurs (CRUD) : administrateur uniquement
        if (str_starts_with($route, '/api/admin/utilisateurs')) {
            exiger($user['role'] === 'admin', 'Accès réservé aux administrateurs.', 403);
            $gestion = new UtilisateurController($db, $user['id']);
            if ($route === '/api/admin/utilisateurs' && $methode === 'GET') $gestion->liste();
            if ($route === '/api/admin/utilisateurs' && $methode === 'POST') $gestion->creer($data);
            if (preg_match('#^/api/admin/utilisateurs/([1-9]\d{0,9})$#D', $route, $m)) {
                if ($methode === 'GET') $gestion->detail((int) $m[1]);
                if ($methode === 'PUT') $gestion->modifier((int) $m[1], $data);
                if ($methode === 'DELETE') $gestion->supprimer((int) $m[1]);
            }
            throw new ApplicationError('Méthode non autorisée.', 405);
        }

        // Espace patient
        if ($route === '/api/appointments' || str_starts_with($route, '/api/resultats/patient')) {
            exiger($user['role'] === 'user', 'Cet espace est réservé aux patients.', 403);
            $patient = new PatientController($db, $user['id']);
            $p = '/api/resultats/patient';
            if ($methode === 'POST' && $route === '/api/appointments') $patient->rendezVous($data);
            if ($methode === 'GET' && $route === $p) $patient->liste();
            if ($methode === 'GET' && $route === $p . '/evolution') $patient->evolution();
            if ($methode === 'GET' && $route === $p . '/notifications') $patient->notifications();
            if ($methode === 'POST' && $route === $p . '/notifications/lire') $patient->lireNotifications($data);
            if ($methode === 'GET' && $route === $p . '/partages') $patient->partages();
            if ($methode === 'POST' && preg_match('#^/api/resultats/patient/partages/([1-9]\d{0,9})/revoquer$#D', $route, $m)) $patient->revoquerPartage((int) $m[1]);
            if (preg_match('#^/api/resultats/patient/([1-9]\d{0,9})(?:/(pdf|payer|paiement-demo|synchroniser|partager))?$#D', $route, $m)) {
                $id = (int) $m[1];
                $action = $m[2] ?? '';
                if ($methode === 'GET' && $action === '') $patient->detail($id);
                if ($methode === 'GET' && $action === 'pdf') $patient->pdf($id);
                if ($methode === 'POST' && in_array($action, ['payer', 'paiement-demo', 'synchroniser'], true)) $patient->paiement($id, $action, $data);
                if ($methode === 'POST' && $action === 'partager') $patient->partager($id, $data);
            }
        }

        // Back Office
        if (str_starts_with($route, '/api/resultats/admin')) {
            exiger($user['role'] === 'admin', 'Accès réservé aux administrateurs.', 403);
            $admin = new AdminController($db, $user['id']);
            $a = '/api/resultats/admin';
            if ($route === $a && $methode === 'GET') $admin->liste();
            if ($route === $a && $methode === 'POST') $admin->creer($data);
            if ($route === $a . '/references' && $methode === 'GET') $admin->references();
            if ($route === $a . '/statistiques' && $methode === 'GET') $admin->statistiques();
            if ($route === $a . '/journal' && $methode === 'GET') $admin->journal();
            if ($route === $a . '/qualite' && $methode === 'GET') $admin->qualite();
            if ($route === $a . '/analyses' && $methode === 'POST') $admin->ajouterAnalyse($data);
            if ($route === $a . '/medecins' && $methode === 'POST') $admin->ajouterMedecin($data);
            if (preg_match('#^/api/resultats/admin/([1-9]\d{0,9})(?:/(valider|publier|confirmer-critique|historique|statistiques|relancer))?$#D', $route, $m)) {
                $id = (int) $m[1];
                $action = $m[2] ?? '';
                if ($action === '' && $methode === 'GET') $admin->detail($id);
                if ($action === '' && $methode === 'PUT') $admin->modifier($id, $data);
                if ($action === '' && $methode === 'DELETE') $admin->supprimer($id);
                if ($action === 'historique' && $methode === 'GET') $admin->historique($id);
                if ($action === 'statistiques' && $methode === 'GET') $admin->statistiquesResultat($id);
                if ($action === 'relancer' && $methode === 'POST') $admin->relancer($id);
                if ($action === 'confirmer-critique' && $methode === 'POST') $admin->confirmerCritique($id);
                if (in_array($action, ['valider', 'publier'], true) && $methode === 'POST') $admin->transition($id, $action === 'valider');
                exiger($action === '', 'Méthode non autorisée.', 405);
            }
        }
        throw new ApplicationError('Page introuvable.', 404);
    }

    /* ================= Pages HTML ================= */
    exiger($methode === 'GET', 'Méthode non autorisée.', 405);
    $session = fn (): ?array => empty($_SESSION['utilisateur']) ? null : (new AuthController(connexion()))->utilisateur();
    if ($route === '/') $pages->entree($session());
    if (isset(PageController::FRONT[$route])) $pages->front($route, isset(PageController::ESPACE_PATIENT[$route]) ? $session() : null);
    if ($route === '/verifier') $pages->verifier(connexion());
    if ($route === '/partage') $pages->partage(connexion());
    // Ancienne page de connexion admin supprimée : une seule page de connexion pour tous les comptes.
    if (in_array($route, ['/admin/login.html', '/admin/connexion'], true)) rediriger('/connexion');
    if (isset(PageController::BACK[$route])) {
        $pages->back($route, $session());
    }
    throw new ApplicationError('Page introuvable.', 404);
} catch (ApplicationError $error) {
    $status = $error->http;
    $message = $error->getMessage();
} catch (PDOException $error) {
    $status = 503;
    $code = (int) ($error->errorInfo[1] ?? 0);
    $message = match ($code) {
        1049, 1146 => 'Importez le fichier LabConnect.sql dans phpMyAdmin, puis rechargez la page.',
        1044, 1045 => 'MySQL refuse la connexion. Vérifiez le compte MySQL de XAMPP.',
        2002, 2003 => 'Démarrez MySQL dans XAMPP puis rechargez la page.',
        default => extension_loaded('pdo_mysql') ? 'La base MySQL est indisponible. Vérifiez XAMPP et l’import de LabConnect.sql.'
            : 'Activez l’extension pdo_mysql de PHP dans XAMPP.',
    };
    error_log('LabConnect: PDO ' . $error->getCode() . '/' . $code);
} catch (Throwable $error) {
    $status = 500;
    $message = 'Une erreur est survenue. Rechargez la page.';
    error_log('LabConnect: ' . $error::class . ' ' . $error->getMessage());
}

if ($isApi) json(['error' => $message], $status);
http_response_code($status);
$pages->erreur($message);
