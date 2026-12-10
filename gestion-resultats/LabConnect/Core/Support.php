<?php
declare(strict_types=1);

/**
 * Core – fonctions utilitaires communes (erreurs applicatives, SQL préparé, contrôle de saisie,
 * réponses JSON, échappement HTML, routes et rendu des vues).
 */

final class ApplicationError extends RuntimeException
{
    public function __construct(string $message, public readonly int $http = 400) {
        parent::__construct($message);
    }
}

function exiger(bool $condition, string $message, int $status = 400): void
{
    if (!$condition) {
        throw new ApplicationError($message, $status);
    }
}

function sql(PDO $db, string $sql, array $params = []): PDOStatement
{
    $statement = $db->prepare($sql);
    $statement->execute($params);
    return $statement;
}

function transaction(PDO $db, callable $operation): mixed
{
    $db->beginTransaction();
    try {
        $result = $operation();
        $db->commit();
        return $result;
    } catch (Throwable $failure) {
        if ($db->inTransaction()) $db->rollBack();
        throw $failure;
    }
}

function texte(mixed $value): string
{
    return is_string($value) ? trim($value) : '';
}

function idValide(mixed $value): int
{
    if (!is_int($value) && !is_string($value)) return 0;
    return filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) ?: 0;
}

function longueur(string $texte): int
{
    return preg_match_all('/./us', $texte) ?: 0;
}

function champ(mixed $valeur, int $min, int $max, string $nom): string
{
    $value = texte($valeur);
    $count = longueur($value);
    exiger($count >= $min && $count <= $max, "$nom doit contenir entre $min et $max caractères.");
    return $value;
}

function dateJour(mixed $value): string
{
    $date = texte($value);
    $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
    exiger($parsed !== false && $parsed->format('Y-m-d') === $date && (int) substr($date, 0, 4) >= 1000,
        'Indiquez une date valide.');
    return $date;
}

function dataJson(): array
{
    exiger(strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) === 'application/json',
        'Utilisez le format JSON.', 415);
    $body = file_get_contents('php://input', false, null, 0, 60001);
    exiger($body !== false && strlen($body) <= 60000, 'La requête est trop volumineuse.', 413);
    $data = json_decode($body, true);
    exiger(is_array($data), 'Corps JSON invalide.');
    return $data;
}

function json(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    exit;
}

/**
 * Lien vers un fichier CSS/JS avec sa date de modification (?v=…) :
 * le navigateur recharge automatiquement le fichier après une mise à jour (plus besoin de Ctrl + F5).
 */
function asset(string $chemin): string
{
    $fichier = dirname(__DIR__) . '/' . $chemin;
    return escape($chemin . (is_file($fichier) ? '?v=' . filemtime($fichier) : ''));
}

function escape(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function urlRoute(string $route): string
{
    return 'index.php?route=' . rawurlencode($route);
}

/** Lien vers une route avec paramètres : routeLien('/admin/resultats?statut=brouillon'). */
function routeLien(string $chemin): string
{
    [$route, $query] = array_pad(explode('?', $chemin, 2), 2, '');
    return urlRoute($route) . ($query !== '' ? '&' . $query : '');
}

function rediriger(string $route): never
{
    header('Location: ' . urlRoute($route), true, 302);
    exit;
}

/**
 * Affiche une vue du dossier View/ (ex. 'FrontOffice/accueil', 'BackOffice/resultats') et termine la requête.
 * Les données passées deviennent des variables de la vue.
 */
function page(string $vue, string $csrf, array $donnees = []): never
{
    exiger(preg_match('#^(FrontOffice|BackOffice)/[a-z-]+$|^erreur$#D', $vue) === 1, 'Vue inconnue.', 500);
    header('Content-Type: text/html; charset=UTF-8');
    extract($donnees, EXTR_SKIP);
    require dirname(__DIR__) . '/View/' . $vue . '.php';
    exit;
}
