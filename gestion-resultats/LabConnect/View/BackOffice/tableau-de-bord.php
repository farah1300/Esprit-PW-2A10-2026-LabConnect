<?php
$titrePage = 'Tableau de bord';
$sousTitre = 'Vue d’ensemble de l’activité du laboratoire';
$actif = 'tableau';
$scripts = ['commun/charts.js', 'back/admin-tableau.js'];
require __DIR__ . '/partials/entete.php';
?>
<section class="bo-hero">
  <div>
    <h2 id="hello">Bonjour</h2>
    <p id="hello-sub">Voici l’état de vos résultats aujourd’hui.</p>
  </div>
  <div class="actions">
    <a class="btn blue" href="<?= escape(urlRoute('/admin/resultats')) ?>&amp;nouveau=1"><i class="fa fa-plus" aria-hidden="true"></i> Nouveau résultat</a>
    <a class="btn secondary" href="<?= escape(urlRoute('/admin/statistiques')) ?>"><i class="fa fa-bar-chart" aria-hidden="true"></i> Statistiques</a>
    <button type="button" class="btn secondary" id="export-rapport"><i class="fa fa-download" aria-hidden="true"></i> Rapport CSV</button>
  </div>
</section>

<section class="bo-kpis" aria-label="Indicateurs clés">
  <a class="bo-kpi bo-kpi-link" href="<?= escape(routeLien('/admin/resultats')) ?>"><span class="ic"><i class="fa fa-flask" aria-hidden="true"></i></span><div><span>Résultats ce mois</span><strong id="k-mois">—</strong><small id="k-mois-note"></small></div></a>
  <a class="bo-kpi bo-kpi-link" href="<?= escape(routeLien('/admin/resultats?statut=brouillon')) ?>"><span class="ic o"><i class="fa fa-hourglass-half" aria-hidden="true"></i></span><div><span>À traiter</span><strong id="k-traiter">—</strong><small id="k-traiter-note"></small></div></a>
  <a class="bo-kpi bo-kpi-link" href="<?= escape(routeLien('/admin/paiements')) ?>"><span class="ic g"><i class="fa fa-money" aria-hidden="true"></i></span><div><span>Encaissé</span><strong id="k-encaisse">—</strong><small id="k-taux"></small></div></a>
  <a class="bo-kpi bo-kpi-link" href="<?= escape(routeLien('/admin/paiements')) ?>"><span class="ic r"><i class="fa fa-exclamation-triangle" aria-hidden="true"></i></span><div><span>Impayés</span><strong id="k-impaye">—</strong><small id="k-impaye-note"></small></div></a>
  <article class="bo-kpi"><span class="ic b"><i class="fa fa-clock-o" aria-hidden="true"></i></span><div><span>Délai moyen de validation</span><strong id="k-delai">—</strong><small id="k-delai-note"></small></div></article>
  <article class="bo-kpi"><span class="ic"><i class="fa fa-heartbeat" aria-hidden="true"></i></span><div><span>Taux de résultats anormaux</span><strong id="k-anormal">—</strong><small id="k-anormal-note"></small></div></article>
  <a class="bo-kpi bo-kpi-link" href="<?= escape(routeLien('/admin/patients')) ?>"><span class="ic b"><i class="fa fa-users" aria-hidden="true"></i></span><div><span>Patients suivis</span><strong id="k-patients">—</strong><small id="k-patients-note"></small></div></a>
  <a class="bo-kpi bo-kpi-link" href="<?= escape(routeLien('/admin/resultats?alerte=critique')) ?>"><span class="ic r"><i class="fa fa-bolt" aria-hidden="true"></i></span><div><span>Critiques à confirmer</span><strong id="k-critiques">—</strong><small>bloquent la publication</small></div></a>
</section>

<div class="bo-grid g-2-1">
  <section class="bo-card" aria-labelledby="queue-title">
    <div class="card-head">
      <h2 id="queue-title"><i class="fa fa-tasks" aria-hidden="true"></i> File de travail</h2>
      <a class="btn secondary sm" href="<?= escape(urlRoute('/admin/resultats')) ?>">Tous les résultats</a>
    </div>
    <div class="bo-tabs" role="tablist" aria-label="File de travail">
      <button type="button" role="tab" aria-selected="true" data-queue="valider">À valider <span class="count" id="c-valider">0</span></button>
      <button type="button" role="tab" aria-selected="false" data-queue="publier">À publier <span class="count" id="c-publier">0</span></button>
      <button type="button" role="tab" aria-selected="false" data-queue="critiques">Critiques <span class="count" id="c-critiques">0</span></button>
      <button type="button" role="tab" aria-selected="false" data-queue="relancer">Paiements à relancer <span class="count" id="c-relancer">0</span></button>
    </div>
    <ul class="queue" id="queue" role="tabpanel"></ul>
  </section>
  <section class="bo-card" aria-labelledby="activity-title">
    <div class="card-head">
      <h2 id="activity-title"><i class="fa fa-history" aria-hidden="true"></i> Activité récente</h2>
      <a class="btn secondary sm" href="<?= escape(urlRoute('/admin/journal')) ?>">Journal</a>
    </div>
    <ul class="activity" id="activity"></ul>
  </section>
</div>

<div class="bo-grid g-3">
  <section class="bo-card" aria-labelledby="t-mois"><div class="card-head"><h2 id="t-mois">Résultats par mois</h2></div><div class="chart-box"><canvas id="c-mois" role="img" aria-label="Résultats par mois"></canvas></div></section>
  <section class="bo-card" aria-labelledby="t-statuts"><div class="card-head"><h2 id="t-statuts">Répartition des statuts</h2></div><div class="chart-box"><canvas id="c-statuts" role="img" aria-label="Répartition des statuts"></canvas></div></section>
  <section class="bo-card" aria-labelledby="t-ca"><div class="card-head"><h2 id="t-ca">Encaissé / impayé</h2></div><div class="chart-box"><canvas id="c-ca" role="img" aria-label="Chiffre d’affaires"></canvas></div></section>
</div>

<section class="bo-card" aria-labelledby="risk-title" id="risk-card" hidden>
  <div class="card-head"><h2 id="risk-title"><i class="fa fa-magic" aria-hidden="true"></i> Analyse prédictive : patients à surveiller</h2></div>
  <ul class="queue" id="risk"></ul>
</section>
<?php require __DIR__ . '/partials/pied.php'; ?>
