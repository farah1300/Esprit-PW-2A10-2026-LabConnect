<?php
require_once __DIR__ . '/../config/admin.php';
require_once __DIR__ . '/../config/regles.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

// Les clés de session de ce module sont préfixées (lab_rdv_) pour ne pas
// écraser celles du module utilisateurs, qui partage la même session PHP.
function adminConnecte(): bool {
    return !empty($_SESSION['lab_rdv_admin']);
}

// À appeler en haut de chaque page du Back Office
function exigerAdmin(): void {
    if (!adminConnecte()) {
        header('Location: /rendez_vous/views/back/login.php');
        exit;
    }
}

function csrfToken(): string {
    if (empty($_SESSION['lab_rdv_csrf'])) {
        $_SESSION['lab_rdv_csrf'] = bin2hex(random_bytes(16));
    }
    return $_SESSION['lab_rdv_csrf'];
}

function csrfChamp(): string {
    return '<input type="hidden" name="csrf" value="' . csrfToken() . '">';
}

function csrfVerifier(): void {
    if (!hash_equals($_SESSION['lab_rdv_csrf'] ?? '', $_POST['csrf'] ?? '')) {
        http_response_code(403);
        exit('Requête invalide. Rechargez la page.');
    }
}
