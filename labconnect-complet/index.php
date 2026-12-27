<?php
/**
 * Lien XAMPP vers l'application Node.js de ce dossier.
 * Apache ne peut pas exécuter Node.js : cette page redirige vers le serveur lancé par « node server.js » (port PORT de .env, sinon 3000).
 */
declare(strict_types=1);

$env = (string) @file_get_contents(__DIR__ . '/.env');
$port = preg_match('/^PORT=(\d+)/m', $env, $m) ? (int) $m[1] : 3000;

$serveur = @fsockopen('localhost', $port, $code, $erreur, 1.0);
if ($serveur !== false) {
    fclose($serveur);
    header('Cache-Control: no-store');
    $page = ($_GET['page'] ?? '') === 'admin' ? 'admin/' : '';   /* index.php?page=admin ouvre l'administration */
    header('Location: http://localhost:' . $port . '/' . $page, true, 302);
    exit;
}
http_response_code(503);
header('Refresh: 3');
?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>LabConnect – serveur arrêté</title>
</head>
<body style="font-family: sans-serif; max-width: 560px; margin: 60px auto; padding: 0 16px; line-height: 1.6">
  <h1>Le serveur n’est pas démarré</h1>
  <ol>
    <li>Démarrez MySQL dans XAMPP.</li>
    <li>Dans un terminal ouvert sur ce dossier, lancez <strong>node server.js</strong> (ou double-cliquez sur <strong>start.bat</strong>) et gardez la fenêtre ouverte.</li>
  </ol>
  <p>Cette page s’ouvrira toute seule dès que le serveur sera prêt.</p>
</body>
</html>
