<?php require_once __DIR__ . "/icones.php"; ?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= htmlspecialchars($titrePage ?? 'BackOffice') ?> - LabConnect BackOffice</title>
    <link rel="stylesheet" href="public/css/equipements.css">
</head>
<body class="back">
<header class="entete">
    <div class="entete-int">
        <a class="logo" href="index.php?action=back_accueil">Lab<span>Connect</span> BackOffice</a>
        <nav class="menu">
            <a class="<?= ($menuActif ?? '') === 'accueil' ? 'actif' : '' ?>" href="index.php?action=back_accueil">Tableau de bord</a>
            <a class="<?= ($menuActif ?? '') === 'equipements' ? 'actif' : '' ?>" href="index.php?action=back_equipement_liste">Équipements</a>
            <a class="<?= ($menuActif ?? '') === 'interventions' ? 'actif' : '' ?>" href="index.php?action=back_intervention_liste">Interventions</a>
        </nav>
            <div class="espaces">
                <a class="espace" href="index.php?action=equipement_liste"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg><span>Utilisateur</span></a>
                <a class="espace actif" href="index.php?action=back_accueil"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg><span>Admin</span></a>
            </div>
    </div>
</header>
<main class="conteneur">
