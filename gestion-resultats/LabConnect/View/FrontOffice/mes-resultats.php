<?php
$titrePage = 'Mes résultats';
$actif = 'resultats';
$espacePatient = true;
$scripts = ['front/patient.js'];
require __DIR__ . '/partials/entete.php';
?>
<main id="contenu">
  <!-- ========== BANDEAU ========== -->
  <section class="espace-hero">
    <div class="container">
      <div class="espace-hero-inner">
        <div>
          <p class="espace-kicker" id="hero-date">Espace patient</p>
          <h1 id="hero-title">Mes résultats</h1>
          <p class="espace-sub" id="subtitle">Vos comptes rendus, leur interprétation et leur évolution, au même endroit.</p>
        </div>
        <div class="espace-hero-actions" id="hero-actions" hidden>
          <a class="section-btn btn btn-default btn-blue" href="<?= escape(urlRoute('/resultats/evolution')) ?>"><i class="fa fa-line-chart" aria-hidden="true"></i> Mon évolution</a>
          <a class="section-btn btn btn-default btn-gray" href="index.php?route=%2Faccueil#appointment"><i class="fa fa-calendar-plus-o" aria-hidden="true"></i> Nouveau rendez-vous</a>
        </div>
      </div>
    </div>
  </section>

  <div class="container espace-body">
    <p id="notice" role="status" aria-live="polite" class="espace-notice" hidden></p>

    <!-- Non connecté -->
    <section class="espace-card espace-gate" id="auth" hidden aria-labelledby="gate-title">
      <span class="feature-icon"><i class="fa fa-lock" aria-hidden="true"></i></span>
      <h2 id="gate-title">Connectez-vous pour voir vos résultats</h2>
      <p>Vos comptes rendus sont protégés : seuls vous et le laboratoire y avez accès.</p>
      <a class="section-btn btn btn-default" href="index.php?route=%2Fconnexion&amp;redirect=resultats">Se connecter</a>
      <a class="link-btn" href="index.php?route=%2Fconnexion&amp;redirect=resultats#inscription">Créer un compte</a>
    </section>

    <!-- Administrateur -->
    <section class="espace-card espace-gate" id="admin-gate" hidden aria-labelledby="admin-title">
      <span class="feature-icon"><i class="fa fa-tachometer" aria-hidden="true"></i></span>
      <h2 id="admin-title">Compte professionnel</h2>
      <p>Les résultats se gèrent depuis le Back Office du laboratoire.</p>
      <a class="section-btn btn btn-default" href="<?= escape(urlRoute('/admin/')) ?>">Ouvrir la gestion des résultats</a>
    </section>

    <div id="dashboard" hidden>
      <!-- ========== INDICATEURS ========== -->
      <section aria-label="Indicateurs" class="kpi-grid">
        <article class="kpi">
          <span class="kpi-icon"><i class="fa fa-file-text-o" aria-hidden="true"></i></span>
          <div><strong id="kpi-total">0</strong><span>comptes rendus</span></div>
        </article>
        <article class="kpi">
          <span class="kpi-icon kpi-warn"><i class="fa fa-exclamation-triangle" aria-hidden="true"></i></span>
          <div><strong id="kpi-anormal">0</strong><span>valeurs hors norme</span></div>
        </article>
        <article class="kpi">
          <span class="kpi-icon kpi-blue"><i class="fa fa-heartbeat" aria-hidden="true"></i></span>
          <div><strong id="kpi-params">0</strong><span>paramètres suivis</span></div>
        </article>
        <article class="kpi">
          <span class="kpi-icon kpi-pay"><i class="fa fa-credit-card" aria-hidden="true"></i></span>
          <div><strong id="kpi-payer">0</strong><span>paiements en attente</span></div>
        </article>
      </section>

      <div class="row espace-row">
        <!-- Indice de suivi -->
        <div class="col-md-4 col-sm-5">
          <section class="espace-card score-card" aria-labelledby="score-title">
            <h2 id="score-title">Indice de suivi</h2>
            <div class="score-ring" id="score-ring" role="img" aria-label="Indice de suivi"></div>
            <p class="score-text" id="score-text">Calculé sur la dernière mesure de chaque paramètre.</p>
            <ul class="score-legend">
              <li><span class="dot dot-ok"></span> <b id="leg-normal">0</b> normaux</li>
              <li><span class="dot dot-warn"></span> <b id="leg-anormal">0</b> hors norme</li>
              <li><span class="dot dot-crit"></span> <b id="leg-critique">0</b> critiques</li>
            </ul>
          </section>
        </div>
        <!-- Alertes intelligentes -->
        <div class="col-md-8 col-sm-7">
          <section class="espace-card" aria-labelledby="alerts-title">
            <div class="card-title-row">
              <h2 id="alerts-title"><i class="fa fa-magic" aria-hidden="true"></i> Alertes intelligentes</h2>
              <a class="link-btn" href="<?= escape(urlRoute('/resultats/evolution')) ?>">Toutes les tendances <i class="fa fa-angle-right" aria-hidden="true"></i></a>
            </div>
            <ul class="alert-list" id="alert-list"></ul>
          </section>
        </div>
      </div>

      <!-- ========== CALENDRIER DE SUIVI ========== -->
      <section class="espace-card" aria-labelledby="plan-title">
        <div class="card-title-row">
          <div>
            <h2 id="plan-title"><i class="fa fa-calendar-check-o" aria-hidden="true"></i> Mon calendrier de suivi</h2>
            <p class="muted-line plan-sub">Prochain contrôle conseillé pour chaque paramètre, selon votre dernière valeur et sa tendance.</p>
          </div>
          <button type="button" class="btn auth-btn-sm auth-btn-outline" id="plan-ics" hidden><i class="fa fa-calendar-plus-o" aria-hidden="true"></i> Tout ajouter à mon agenda (.ics)</button>
        </div>
        <ol class="plan-timeline" id="plan-list"></ol>
        <p class="plan-note"><i class="fa fa-info-circle" aria-hidden="true"></i> Indication automatique (critique : 2 semaines, hors norme ou tendance en alerte : 3 mois, dans la norme : 12 mois). Votre médecin reste seul juge du rythme de vos analyses.</p>
      </section>

      <!-- ========== COMPTES RENDUS ========== -->
      <section class="espace-card" id="list" aria-labelledby="list-title">
        <div class="card-title-row">
          <h2 id="list-title">Mes comptes rendus</h2>
          <div class="view-switch" role="group" aria-label="Affichage">
            <button type="button" class="active" data-view="grille" aria-pressed="true"><i class="fa fa-th-large" aria-hidden="true"></i> Cartes</button>
            <button type="button" data-view="chrono" aria-pressed="false"><i class="fa fa-list-ul" aria-hidden="true"></i> Chronologie</button>
          </div>
        </div>

        <form id="search" class="toolbar" novalidate role="search">
          <div class="toolbar-search">
            <i class="fa fa-search" aria-hidden="true"></i>
            <label class="sr-only" for="query">Rechercher un compte rendu</label>
            <input id="query" class="form-control" placeholder="Rechercher un titre, une analyse, un médecin…" autocomplete="off" aria-describedby="query-error">
          </div>
          <div class="chips" role="group" aria-label="Filtrer">
            <button type="button" class="chip active" data-filter="tous" aria-pressed="true">Tous</button>
            <button type="button" class="chip" data-filter="anormaux" aria-pressed="false">Hors norme</button>
            <button type="button" class="chip" data-filter="disponibles" aria-pressed="false">PDF disponible</button>
            <button type="button" class="chip" data-filter="payer" aria-pressed="false">À payer</button>
          </div>
          <label class="sr-only" for="sort">Trier</label>
          <select id="sort" class="form-control toolbar-sort">
            <option value="recent">Plus récents</option>
            <option value="ancien">Plus anciens</option>
            <option value="titre">Titre (A → Z)</option>
          </select>
          <span class="field-error" id="query-error"></span>
        </form>

        <p class="result-count" id="result-count" aria-live="polite"></p>
        <div id="results" class="result-grid"></div>
        <p id="empty" class="espace-empty" hidden><i class="fa fa-folder-open-o" aria-hidden="true"></i> Aucun compte rendu ne correspond.</p>
      </section>
    </div>
  </div>

  <!-- Barre du comparateur -->
  <div class="compare-bar" id="compare-bar" hidden>
    <span id="compare-label">0 sélectionné</span>
    <button type="button" class="btn auth-btn-sm auth-btn-outline" id="compare-clear">Annuler</button>
    <button type="button" class="btn auth-btn-sm" id="compare-go" disabled><i class="fa fa-exchange" aria-hidden="true"></i> Comparer</button>
  </div>
</main>

<!-- ========== DÉTAIL D'UN RÉSULTAT ========== -->
<dialog id="detail" class="espace-dialog" aria-labelledby="detail-title">
  <div class="dialog-top">
    <div>
      <p class="espace-kicker" id="detail-kicker"></p>
      <h2 id="detail-title"></h2>
      <div class="detail-chips" id="detail-chips"></div>
    </div>
    <button class="icon-close" type="button" data-close="detail" aria-label="Fermer"><i class="fa fa-times" aria-hidden="true"></i></button>
  </div>
  <div class="tabs" role="tablist" aria-label="Sections du résultat">
    <button type="button" role="tab" id="tab-valeurs" aria-controls="panel-valeurs" aria-selected="true">Valeurs</button>
    <button type="button" role="tab" id="tab-rapport" aria-controls="panel-rapport" aria-selected="false" tabindex="-1">Compte rendu</button>
    <button type="button" role="tab" id="tab-questions" aria-controls="panel-questions" aria-selected="false" tabindex="-1">Questions au médecin</button>
    <button type="button" role="tab" id="tab-partage" aria-controls="panel-partage" aria-selected="false" tabindex="-1"><i class="fa fa-share-alt" aria-hidden="true"></i> Partager</button>
  </div>
  <div class="dialog-body">
    <section role="tabpanel" id="panel-valeurs" aria-labelledby="tab-valeurs"></section>
    <section role="tabpanel" id="panel-rapport" aria-labelledby="tab-rapport" hidden></section>
    <section role="tabpanel" id="panel-questions" aria-labelledby="tab-questions" hidden></section>
    <section role="tabpanel" id="panel-partage" aria-labelledby="tab-partage" hidden></section>
  </div>
  <p id="detail-error" role="alert" class="form-error-line"></p>
  <div class="dialog-actions" id="detail-actions"></div>
</dialog>

<!-- ========== COMPARATEUR ========== -->
<dialog id="compare" class="espace-dialog" aria-labelledby="compare-title">
  <div class="dialog-top">
    <div>
      <p class="espace-kicker">Comparateur</p>
      <h2 id="compare-title">Comparer deux comptes rendus</h2>
    </div>
    <button class="icon-close" type="button" data-close="compare" aria-label="Fermer"><i class="fa fa-times" aria-hidden="true"></i></button>
  </div>
  <div class="dialog-body" id="compare-body"></div>
</dialog>

<?php require __DIR__ . '/partials/pied.php'; ?>
