<?php
$base = '/rendez_vous';
$pageActive = $pageActive ?? '';
$titrePage = $titrePage ?? 'Espace laboratoire';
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
        <a class="brand" href="<?= $base ?>/views/back/dashboard.php">
            <img src="<?= $base ?>/assets/img/logo.png" alt="Logo LabConnect">
            <span>Lab<b>Connect</b></span>
            <em class="admin-tag">Espace laboratoire</em>
        </a>
        <nav class="nav" aria-label="Navigation du back office">
            <a href="<?= $base ?>/views/back/dashboard.php" class="<?= $pageActive === 'dashboard' ? 'active' : '' ?>">Tableau de bord</a>
            <a href="<?= $base ?>/views/back/gestion-rdv.php" class="<?= $pageActive === 'rdv' ? 'active' : '' ?>">Rendez-vous</a>
            <a href="<?= $base ?>/views/back/patients.php" class="<?= $pageActive === 'patients' ? 'active' : '' ?>">Patients</a>
            <a href="<?= $base ?>/views/back/creneaux.php" class="<?= $pageActive === 'creneaux' ? 'active' : '' ?>">Créneaux</a>
            <a href="<?= $base ?>/views/front/reserver-rdv.php">Voir le site</a>
            <a href="<?= $base ?>/views/back/logout.php">Déconnexion</a>
        </nav>
    </div>
</header>
