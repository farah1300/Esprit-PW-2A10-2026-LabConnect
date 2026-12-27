<?php
// Chemin de base du projet dans htdocs
$base = '/rendez_vous';
$pageActive = $pageActive ?? '';
$titrePage = $titrePage ?? 'LabConnect';

// Compteur de notifications non lues du patient connecté
$nbNotifs = 0;
try {
    require_once __DIR__ . '/../models/Notification.php';
    $nbNotifs = (new Notification())->compterNonLues($idPatient ?? 0);
} catch (Throwable $e) {
    $nbNotifs = 0;
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= htmlspecialchars($titrePage) ?> | LabConnect</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Nunito:wght@600;700;800;900&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="<?= $base ?>/assets/css/style.css">
    <link rel="icon" href="<?= $base ?>/assets/img/logo.png">
</head>
<body>
<header class="site-header">
    <div class="inner">
        <a class="brand" href="<?= $base ?>/views/front/reserver-rdv.php">
            <img src="<?= $base ?>/assets/img/logo.png" alt="Logo LabConnect">
            <span>Lab<b>Connect</b></span>
        </a>
        <nav class="nav" aria-label="Navigation principale">
            <a href="<?= $base ?>/views/front/reserver-rdv.php" class="<?= $pageActive === 'reserver' ? 'active' : '' ?>">Réserver</a>
            <a href="<?= $base ?>/views/front/rendez-vous.php" class="<?= $pageActive === 'mes-rdv' ? 'active' : '' ?>">Mes rendez-vous</a>
            <a href="<?= $base ?>/views/front/notifications.php" class="<?= $pageActive === 'notifications' ? 'active' : '' ?>">Notifications<?php if ($nbNotifs > 0): ?> <span class="count"><?= (int) $nbNotifs ?></span><?php endif; ?></a>
        </nav>
    </div>
</header>
