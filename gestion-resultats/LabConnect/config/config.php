<?php
declare(strict_types=1);

/**
 * Configuration de l'application LabConnect (XAMPP).
 * Les valeurs par défaut correspondent à MySQL local de XAMPP (root sans mot de passe).
 * Elles peuvent être remplacées par des variables d'environnement d'Apache.
 */
const APP_NOM = 'LabConnect';
const APP_FUSEAU = 'Africa/Tunis';
const APP_SESSION = 'LABCONNECT_XAMPP';

const DB_NOM = 'labconnect_resultats';
define('DB_HOTE', getenv('LC_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('LC_DB_PORT') ?: '3306');
define('DB_UTILISATEUR', getenv('LC_DB_USER') ?: 'root');
define('DB_MOT_DE_PASSE', getenv('LC_DB_PASSWORD') === false ? '' : (string) getenv('LC_DB_PASSWORD'));

/** Politique de sécurité du navigateur : scripts du site uniquement, Google Fonts et carte Google Maps autorisées. */
const APP_CSP = "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; "
    . "font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-src https://www.google.com; "
    . "frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

/** Connexion PDO unique (requêtes préparées natives, erreurs en exceptions). */
function connexion(): PDO
{
    static $pdo = null;
    return $pdo ??= new PDO('mysql:host=' . DB_HOTE . ';port=' . DB_PORT . ';dbname=' . DB_NOM . ';charset=utf8mb4',
        DB_UTILISATEUR, DB_MOT_DE_PASSE, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
}
