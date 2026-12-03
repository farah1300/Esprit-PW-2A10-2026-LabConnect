<?php
require_once __DIR__ . '/../config/regles.php';
require_once __DIR__ . '/../models/Patient.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

// Cherche l'id de l'utilisateur connecté dans la session du module utilisateurs.
// >>> Si ton équipe utilise une autre clé, ajoute-la ici <<<
function idUtilisateurSession(): ?int {
    foreach (['user_id', 'id_user', 'userId', 'id'] as $k) {
        if (isset($_SESSION[$k]) && is_numeric($_SESSION[$k])) return (int) $_SESSION[$k];
    }
    foreach (['user', 'utilisateur', 'users'] as $k) {
        if (isset($_SESSION[$k]) && is_array($_SESSION[$k]) && isset($_SESSION[$k]['id'])) {
            return (int) $_SESSION[$k]['id'];
        }
    }
    return null;
}

// Retourne l'id du patient connecté (contrôle des autorisations)
function exigerPatient(): int {
    $patients = new Patient();
    $id = idUtilisateurSession();

    if ($id !== null) {
        if ($patients->estPatientActif($id)) return $id;
        // Connecté mais pas patient (ex: ADMIN) ou compte désactivé
        http_response_code(403);
        exit("Accès réservé aux patients.");
    }

    // Personne n'est connecté
    if (MODE_TEST_SANS_LOGIN) {
        $id = $patients->premierPatientId();
        if ($id > 0) return $id;
        exit("Aucun patient (rôle Patient) dans la table utilisateurs. Créez un compte patient d'abord.");
    }
    header('Location: ' . URL_LOGIN);
    exit;
}
