<?php
/**
 * En-tête commun des pages PHP du Front Office (même thème que index.html).
 * Variables attendues : $csrf, $titrePage, $actif ('resultats' | 'evolution' | 'verifier'),
 * $espacePatient (bool : affiche cloche, utilisateur et déconnexion), $scripts (liste de fichiers JS).
 */
$espacePatient ??= false;
$scripts ??= [];
$lien = fn (string $cle): string => $actif === $cle ? ' class="active"' : '';
?>
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="csrf-token" content="<?= escape($csrf) ?>">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <meta name="robots" content="noindex">
  <title><?= escape($titrePage) ?> – LabConnect</title>
  <link rel="icon" type="image/png" href="public/images/favicon.png">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&amp;family=Poppins:wght@400;500;600;700&amp;display=swap">
  <link rel="stylesheet" href="<?= asset('public/css/bootstrap.min.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/font-awesome.min.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/tooplate-style.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/labconnect.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/espace.css') ?>">
<?php if ($espacePatient): ?>
  <link rel="stylesheet" href="<?= asset('public/css/espace-patient.css') ?>">
<?php endif; ?>
  <script defer src="<?= asset('public/js/commun/common.js') ?>"></script>
  <script defer src="<?= asset('public/js/front/site.js') ?>"></script>
<?php foreach ($scripts as $script): ?>
  <script defer src="<?= asset('public/js/' . $script) ?>"></script>
<?php endforeach; ?>
<?php if ($espacePatient): ?>
  <script defer src="<?= asset('public/js/front/assistant.js') ?>"></script>
<?php endif; ?>
</head>
<?php if ($espacePatient):
    // Espace patient : même cadre que le Back Office (barre latérale violette + barre supérieure).
    // « Mes résultats » : Mon évolution, Ma carte santé et Vérifier un PDF s'affichent au survol de la souris.
    $sousMenuResultats = [
        ['evolution', urlRoute('/resultats/evolution'), 'fa-line-chart', 'Mon évolution'],
        ['carte', urlRoute('/resultats/carte'), 'fa-street-view', 'Ma carte santé'],
        ['verifier', urlRoute('/verifier'), 'fa-qrcode', 'Vérifier un PDF'],
    ];
    $menuPatient = [
        ['rdv', 'index.php?route=%2Faccueil#appointment', 'fa-calendar-plus-o', 'Prendre rendez-vous'],
        ['conseil', urlRoute('/conseil'), 'fa-lightbulb-o', 'Conseils santé'],
        ['profil', urlRoute('/profil'), 'fa-user-circle-o', 'Mon profil'],
    ];
    $groupeActif = in_array($actif, ['resultats', 'evolution', 'carte', 'verifier'], true);
    $sousTitres = ['resultats' => 'Vos comptes rendus, leur interprétation et leur évolution', 'evolution' => 'Vos valeurs dans le temps et leur tendance à 90 jours'];
?>
<body class="espace ps">
<a class="sr-only" href="#contenu">Aller au contenu</a>
<div class="ps-shell">
  <aside class="ps-side" id="navbar-collapse" aria-label="Menu de l’espace patient">
    <a class="ps-brand" href="<?= escape(urlRoute('/resultats/')) ?>">
      <img src="public/images/logo.png" alt="" aria-hidden="true">
      <span>Lab<b>Connect</b><small>Espace patient</small></span>
    </a>
    <nav class="ps-nav">
      <p class="ps-nav-title">Mon suivi</p>
      <ul>
        <li class="ps-groupe<?= $groupeActif ? ' ouvert-actif' : '' ?>">
          <a href="<?= escape(urlRoute('/resultats/')) ?>"<?= $actif === 'resultats' ? ' class="active" aria-current="page"' : '' ?> aria-haspopup="true"><i class="fa fa-file-text-o" aria-hidden="true"></i><span>Mes résultats</span><i class="fa fa-chevron-down ps-chevron" aria-hidden="true"></i></a>
          <ul class="ps-sous-menu" aria-label="Autour de mes résultats">
<?php foreach ($sousMenuResultats as [$cle, $href, $icone, $texte]): ?>
            <li><a href="<?= escape($href) ?>"<?= $actif === $cle ? ' class="active" aria-current="page"' : '' ?>><i class="fa <?= $icone ?>" aria-hidden="true"></i><span><?= escape($texte) ?></span></a></li>
<?php endforeach; ?>
          </ul>
        </li>
<?php foreach ($menuPatient as [$cle, $href, $icone, $texte]): ?>
        <li><a href="<?= escape($href) ?>"<?= $actif === $cle ? ' class="active" aria-current="page"' : '' ?>><i class="fa <?= $icone ?>" aria-hidden="true"></i><span><?= escape($texte) ?></span></a></li>
<?php endforeach; ?>
      </ul>
      <div class="ps-aide">
        <i class="fa fa-phone" aria-hidden="true"></i>
        <div><strong>Une question ?</strong><a href="tel:+21671000000">+216 71 000 000</a><small>Lun – Sam : 7h00 – 18h00</small></div>
      </div>
    </nav>
    <div class="ps-side-foot">
      <a href="index.php?route=%2Faccueil" class="ps-side-link"><i class="fa fa-globe" aria-hidden="true"></i> Voir le site</a>
      <div class="ps-user" id="nav-user" hidden>
        <span class="ps-avatar" id="nav-user-initiales" aria-hidden="true">P</span>
        <div><a class="ps-user-lien" href="<?= escape(urlRoute('/profil')) ?>"><strong id="nav-user-name">Patient</strong><small>Mon profil</small></a></div>
        <span id="nav-logout" hidden><button type="button" class="ps-icon-btn" id="logout" title="Déconnexion" aria-label="Déconnexion"><i class="fa fa-sign-out" aria-hidden="true"></i></button></span>
      </div>
    </div>
  </aside>
  <div class="ps-overlay" id="ps-overlay"></div>

  <div class="ps-main">
    <div class="ps-top" role="banner">
      <button type="button" class="ps-burger" id="nav-toggle" aria-controls="navbar-collapse" aria-expanded="false" aria-label="Ouvrir le menu"><i class="fa fa-bars" aria-hidden="true"></i></button>
      <div class="ps-heading">
        <strong><?= escape($titrePage) ?></strong>
        <span><?= escape($sousTitrePage ?? $sousTitres[$actif] ?? '') ?></span>
      </div>
      <button type="button" class="ps-search" id="ps-search-open" aria-haspopup="dialog"><i class="fa fa-search" aria-hidden="true"></i><span>Rechercher…</span><kbd>Ctrl K</kbd></button>
      <button type="button" class="ps-tool" id="ps-texte" title="Agrandir le texte" aria-pressed="false" aria-label="Agrandir le texte"><span aria-hidden="true">A<sup>+</sup></span></button>
      <button type="button" class="ps-tool" id="ps-theme" title="Mode sombre" aria-pressed="false" aria-label="Activer le mode sombre"><i class="fa fa-moon-o" aria-hidden="true"></i></button>
      <a class="ps-top-btn" href="index.php?route=%2Faccueil#appointment"><i class="fa fa-calendar-plus-o" aria-hidden="true"></i><span> Rendez-vous</span></a>
      <button type="button" class="bell-btn" data-bell aria-label="Notifications" aria-expanded="false" aria-controls="bell-panel"><i class="fa fa-bell-o" aria-hidden="true"></i><span class="bell-count" data-bell-count hidden></span></button>
      <div class="bell-panel" id="bell-panel" role="region" aria-label="Notifications" hidden>
        <div class="bell-head">
          <strong>Notifications</strong>
          <button type="button" class="link-btn" id="notifs-read" hidden>Tout marquer comme lu</button>
        </div>
        <ul id="notifs-list" class="bell-list"></ul>
        <p id="notifs-empty" class="bell-empty" hidden>Aucune notification pour le moment.</p>
      </div>
    </div>
    <!-- Assistant résultats : questions en langage naturel (écrit ou voix) -->
    <div class="lca" id="lc-assistant">
      <section class="lca-panneau" id="lca-panneau" role="dialog" aria-labelledby="lca-titre" hidden>
        <div class="lca-tete">
          <span class="lca-avatar" aria-hidden="true"><i class="fa fa-comments"></i></span>
          <div><strong id="lca-titre">Assistant résultats</strong><small>Répond à partir de vos analyses</small></div>
          <button type="button" class="lca-fermer" id="lca-fermer" aria-label="Fermer l’assistant"><i class="fa fa-times" aria-hidden="true"></i></button>
        </div>
        <ul class="lca-fil" id="lca-fil" aria-live="polite"></ul>
        <div class="lca-suggestions" id="lca-suggestions"></div>
        <form class="lca-form" id="lca-form" novalidate>
          <label class="sr-only" for="lca-q">Votre question</label>
          <input type="text" id="lca-q" placeholder="Posez votre question…" autocomplete="off">
          <button type="button" class="lca-btn" id="lca-micro" aria-label="Dicter la question" title="Dicter la question" hidden><i class="fa fa-microphone" aria-hidden="true"></i></button>
          <button type="submit" class="lca-btn envoyer" aria-label="Envoyer"><i class="fa fa-paper-plane" aria-hidden="true"></i></button>
        </form>
        <p class="lca-erreur" id="lca-erreur" role="alert"></p>
      </section>
      <button type="button" class="lca-ouvrir" id="lca-ouvrir" aria-controls="lca-panneau" aria-expanded="false"><i class="fa fa-comments" aria-hidden="true"></i><span>Assistant</span></button>
    </div>
    <!-- Recherche rapide (Ctrl + K) : pages, résultats, paramètres -->
    <dialog class="ps-palette" id="ps-palette" aria-label="Recherche rapide">
      <div class="ps-palette-input"><i class="fa fa-search" aria-hidden="true"></i><input type="text" id="ps-palette-q" placeholder="Un résultat, un paramètre (glycémie…), une page…" autocomplete="off" aria-controls="ps-palette-list"><kbd>Échap</kbd></div>
      <ul class="ps-palette-list" id="ps-palette-list" role="listbox" aria-label="Suggestions"></ul>
      <p class="ps-palette-aide"><kbd>↑</kbd> <kbd>↓</kbd> pour choisir · <kbd>Entrée</kbd> pour ouvrir</p>
    </dialog>
<?php return; endif; ?>
<body class="espace">

  <header>
    <div class="container">
      <div class="row">
        <div class="col-md-4 col-sm-5">
          <p>Vos analyses médicales, simplement connectées</p>
        </div>
        <div class="col-md-8 col-sm-7 text-align-right">
          <span class="phone-icon"><i class="fa fa-phone" aria-hidden="true"></i> <a href="tel:+21671000000">+216 71 000 000</a></span>
          <span class="date-icon"><i class="fa fa-calendar-plus-o" aria-hidden="true"></i> Lun – Sam : 7h00 – 18h00</span>
          <span class="email-icon"><i class="fa fa-envelope-o" aria-hidden="true"></i> <a href="mailto:contact@labconnect.tn">contact@labconnect.tn</a></span>
        </div>
      </div>
    </div>
  </header>

  <nav class="navbar navbar-default navbar-static-top" aria-label="Navigation principale">
    <div class="container">
      <div class="navbar-header">
        <button type="button" class="navbar-toggle" id="nav-toggle" aria-controls="navbar-collapse" aria-expanded="false" aria-label="Ouvrir le menu">
          <span class="icon icon-bar"></span>
          <span class="icon icon-bar"></span>
          <span class="icon icon-bar"></span>
        </button>
<?php if ($espacePatient): ?>
        <button type="button" class="bell-btn bell-mobile" data-bell aria-label="Notifications" aria-expanded="false" aria-controls="bell-panel">
          <i class="fa fa-bell-o" aria-hidden="true"></i><span class="bell-count" data-bell-count hidden></span>
        </button>
<?php endif; ?>
        <a href="index.php?route=%2Faccueil" class="navbar-brand">
          <img src="public/images/logo.png" alt="" aria-hidden="true">
          Lab<span>Connect</span>
        </a>
      </div>
      <div class="collapse navbar-collapse" id="navbar-collapse">
        <ul class="nav navbar-nav navbar-right">
          <li><a href="index.php?route=%2Faccueil">Accueil</a></li>
          <li<?= $lien('resultats') ?>><a href="<?= escape(urlRoute('/resultats/')) ?>"<?= $actif === 'resultats' ? ' aria-current="page"' : '' ?>><i class="fa fa-file-text-o" aria-hidden="true"></i> Mes résultats</a></li>
          <li<?= $lien('evolution') ?>><a href="<?= escape(urlRoute('/resultats/evolution')) ?>"<?= $actif === 'evolution' ? ' aria-current="page"' : '' ?>><i class="fa fa-line-chart" aria-hidden="true"></i> Évolution</a></li>
          <li<?= $lien('verifier') ?>><a href="<?= escape(urlRoute('/verifier')) ?>"<?= $actif === 'verifier' ? ' aria-current="page"' : '' ?>><i class="fa fa-qrcode" aria-hidden="true"></i> Vérifier</a></li>
          <li><a href="index.php?route=%2Fconseil">Conseils</a></li>
<?php if ($espacePatient): ?>
          <li class="bell-item"><button type="button" class="bell-btn" data-bell aria-label="Notifications" aria-expanded="false" aria-controls="bell-panel"><i class="fa fa-bell-o" aria-hidden="true"></i><span class="bell-count" data-bell-count hidden></span></button></li>
          <li class="nav-user-item" id="nav-user" hidden><a href="<?= escape(urlRoute('/resultats/')) ?>" class="nav-user-label"><i class="fa fa-user-circle-o" aria-hidden="true"></i> <span id="nav-user-name"></span></a></li>
          <li id="nav-logout" hidden><a href="#" id="logout"><i class="fa fa-sign-out" aria-hidden="true"></i> Déconnexion</a></li>
<?php endif; ?>
          <li class="appointment-btn"><a href="index.php?route=%2Faccueil#appointment">Prendre rendez-vous</a></li>
        </ul>
      </div>
    </div>
<?php if ($espacePatient): ?>
    <div class="bell-panel" id="bell-panel" role="region" aria-label="Notifications" hidden>
      <div class="bell-head">
        <strong>Notifications</strong>
        <button type="button" class="link-btn" id="notifs-read" hidden>Tout marquer comme lu</button>
      </div>
      <ul id="notifs-list" class="bell-list"></ul>
      <p id="notifs-empty" class="bell-empty" hidden>Aucune notification pour le moment.</p>
    </div>
<?php endif; ?>
  </nav>
