<?php
/**
 * Cadre commun du Back Office (vue partielle, MVC) : barre latérale, barre supérieure,
 * palette de recherche (Ctrl + K) et zone de notifications.
 * Variables : $csrf, $titrePage, $sousTitre, $actif, $scripts (fichiers JS de la page).
 */
$scripts ??= [];
$sousTitre ??= '';
// Module Résultats : toutes les pages regroupées dans un seul menu qui s'ouvre au survol de la souris.
$menu = [
    ['tableau', '/admin/', 'fa-tachometer', 'Tableau de bord', null],
    ['statistiques', '/admin/statistiques', 'fa-bar-chart', 'Statistiques', null],
    ['resultats', '/admin/resultats', 'fa-flask', 'Résultats', 'badge-traiter'],
    ['circuit', '/admin/circuit', 'fa-columns', 'Circuit de validation', null],
    ['patients', '/admin/patients', 'fa-users', 'Patients', null],
    ['utilisateurs', '/admin/utilisateurs', 'fa-address-card-o', 'Utilisateurs', null],
    ['paiements', '/admin/paiements', 'fa-credit-card', 'Paiements', 'badge-impayes'],
    ['journal', '/admin/journal', 'fa-history', 'Journal d’audit', null],
];
$moduleActif = in_array($actif, array_column($menu, 0), true);
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="csrf-token" content="<?= escape($csrf) ?>">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <meta name="robots" content="noindex">
  <title><?= escape($titrePage) ?> · Back Office LabConnect</title>
  <link rel="icon" type="image/png" href="public/images/favicon.png">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&amp;family=Poppins:wght@400;500;600;700&amp;display=swap">
  <link rel="stylesheet" href="<?= asset('public/css/font-awesome.min.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/backoffice.css') ?>">
  <script defer src="<?= asset('public/js/commun/common.js') ?>"></script>
  <script defer src="<?= asset('public/js/back/admin.js') ?>"></script>
<?php foreach ($scripts as $script): ?>
  <script defer src="<?= asset('public/js/' . $script) ?>"></script>
<?php endforeach; ?>
</head>
<body class="bo">
<a class="skip-link" href="#bo-content">Aller au contenu</a>
<div class="bo-shell">
  <aside class="bo-side" id="bo-side" aria-label="Menu du Back Office">
    <a class="bo-brand" href="<?= escape(urlRoute('/admin/')) ?>">
      <img src="public/images/logo.png" alt="" aria-hidden="true">
      <span>Lab<b>Connect</b><small>Back Office</small></span>
    </a>
    <nav class="bo-nav">
      <div class="bo-groupe<?= $moduleActif ? ' bo-groupe-actif' : '' ?>">
        <button type="button" class="bo-groupe-titre" aria-haspopup="true">
          <i class="fa fa-flask" aria-hidden="true"></i><span>Module Résultats</span>
          <i class="fa fa-chevron-down bo-chevron" aria-hidden="true"></i>
        </button>
        <ul class="bo-sous-menu">
<?php foreach ($menu as [$cle, $route, $icone, $texte, $badge]): ?>
          <li><a href="<?= escape(urlRoute($route)) ?>"<?= $actif === $cle ? ' class="active" aria-current="page"' : '' ?>>
            <i class="fa <?= $icone ?>" aria-hidden="true"></i><span><?= escape($texte) ?></span>
<?php if ($badge): ?>
            <em class="bo-badge" id="<?= $badge ?>" hidden></em>
<?php endif; ?>
          </a></li>
<?php endforeach; ?>
        </ul>
      </div>
    </nav>
    <div class="bo-side-foot">
      <a href="index.php?route=%2Faccueil" class="bo-side-link"><i class="fa fa-globe" aria-hidden="true"></i> Voir le site</a>
      <div class="bo-user">
        <span class="bo-avatar" id="bo-avatar" aria-hidden="true">A</span>
        <div><strong id="bo-user-name">Administrateur</strong><small>Administrateur</small></div>
        <button type="button" class="bo-icon-btn" id="logout" title="Déconnexion" aria-label="Déconnexion"><i class="fa fa-sign-out" aria-hidden="true"></i></button>
      </div>
    </div>
  </aside>
  <div class="bo-overlay" id="bo-overlay" hidden></div>

  <div class="bo-main">
    <header class="bo-top">
      <button type="button" class="bo-icon-btn bo-burger" id="bo-burger" aria-controls="bo-side" aria-expanded="false" aria-label="Ouvrir le menu"><i class="fa fa-bars" aria-hidden="true"></i></button>
      <div class="bo-heading">
        <h1><?= escape($titrePage) ?></h1>
<?php if ($sousTitre): ?>
        <p><?= escape($sousTitre) ?></p>
<?php endif; ?>
      </div>
      <button type="button" class="bo-search-btn" id="palette-open" aria-haspopup="dialog">
        <i class="fa fa-search" aria-hidden="true"></i><span>Rechercher un patient, un résultat…</span><kbd>Ctrl K</kbd>
      </button>
      <span class="bo-clock" id="bo-clock" aria-hidden="true"></span>
    </header>
    <main class="bo-content" id="bo-content">
      <p id="notice" role="status" aria-live="polite" class="bo-notice"></p>
