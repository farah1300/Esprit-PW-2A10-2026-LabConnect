<?php
$titrePage = 'Paiements';
$sousTitre = 'Le PDF n’est accessible au patient qu’après règlement des frais';
$actif = 'paiements';
$scripts = ['commun/charts.js', 'back/admin-paiements.js'];
require __DIR__ . '/partials/entete.php';
?>
<section class="bo-kpis" aria-label="Synthèse des paiements">
  <article class="bo-kpi"><span class="ic g"><i class="fa fa-money" aria-hidden="true"></i></span><div><span>Encaissé</span><strong id="pay-encaisse">—</strong><small id="pay-encaisse-note"></small></div></article>
  <article class="bo-kpi"><span class="ic r"><i class="fa fa-exclamation-circle" aria-hidden="true"></i></span><div><span>À encaisser (publiés)</span><strong id="pay-impaye">—</strong><small id="pay-impaye-note"></small></div></article>
  <article class="bo-kpi"><span class="ic o"><i class="fa fa-file-o" aria-hidden="true"></i></span><div><span>À facturer (non publiés)</span><strong id="pay-facturer">—</strong><small id="pay-facturer-note"></small></div></article>
  <article class="bo-kpi"><span class="ic b"><i class="fa fa-pie-chart" aria-hidden="true"></i></span><div><span>Taux de recouvrement</span><strong id="pay-taux">—</strong><small id="pay-panier"></small></div></article>
</section>

<div class="bo-grid g-2-1">
  <section class="bo-card" aria-labelledby="pay-chart-title"><div class="card-head"><h2 id="pay-chart-title">Encaissements par mois</h2></div><div class="chart-box"><canvas id="c-encaissements" role="img" aria-label="Encaissements par mois"></canvas></div></section>
  <section class="bo-card" aria-labelledby="pay-rule-title">
    <div class="card-head"><h2 id="pay-rule-title"><i class="fa fa-lock" aria-hidden="true"></i> Règle de paiement</h2></div>
    <ul class="queue">
      <li><span class="av"><i class="fa fa-euro" aria-hidden="true"></i></span><div class="q-main"><strong>Frais obligatoires</strong><small>Chaque résultat porte des frais de 0,50 € à 1 000 €.</small></div></li>
      <li><span class="av"><i class="fa fa-eye-slash" aria-hidden="true"></i></span><div class="q-main"><strong>Valeurs masquées</strong><small>Le patient voit ses valeurs et son compte rendu après paiement.</small></div></li>
      <li><span class="av"><i class="fa fa-file-pdf-o" aria-hidden="true"></i></span><div class="q-main"><strong>PDF après paiement</strong><small>Le serveur refuse le PDF (402) tant que le paiement n’est pas confirmé.</small></div></li>
      <li><span class="av"><i class="fa fa-bell" aria-hidden="true"></i></span><div class="q-main"><strong>Relance</strong><small>Une notification par résultat et par 24 h au maximum.</small></div></li>
    </ul>
  </section>
</div>

<section class="bo-card" aria-labelledby="pay-list-title">
  <div class="card-head">
    <h2 id="pay-list-title"><i class="fa fa-list-alt" aria-hidden="true"></i> Suivi des règlements</h2>
    <div class="row-actions">
      <button type="button" class="btn secondary" id="relancer-tous"><i class="fa fa-bell" aria-hidden="true"></i> Relancer tous les impayés</button>
      <button type="button" class="btn secondary" id="export-paiements"><i class="fa fa-download" aria-hidden="true"></i> Exporter</button>
    </div>
  </div>
  <div class="bo-tabs" role="tablist" aria-label="Filtrer les paiements">
    <button type="button" role="tab" aria-selected="true" data-payf="tous">Tous <span class="count" id="pc-tous">0</span></button>
    <button type="button" role="tab" aria-selected="false" data-payf="paye">Payés <span class="count" id="pc-paye">0</span></button>
    <button type="button" role="tab" aria-selected="false" data-payf="impaye">À encaisser <span class="count" id="pc-impaye">0</span></button>
    <button type="button" role="tab" aria-selected="false" data-payf="facturer">À facturer <span class="count" id="pc-facturer">0</span></button>
  </div>
  <form class="bo-toolbar" id="pay-search" novalidate role="search">
    <div class="grow"><i class="fa fa-search" aria-hidden="true"></i><label class="sr-only" for="pay-q">Rechercher</label>
      <input id="pay-q" placeholder="Patient, titre…" autocomplete="off" aria-describedby="pay-q-error"></div>
    <span class="field-error" id="pay-q-error"></span>
  </form>
  <div class="table-wrap">
    <table class="bo-table">
      <thead><tr><th scope="col">Résultat</th><th scope="col">Patient</th><th scope="col">Montant</th><th scope="col">État</th><th scope="col">Payé le</th><th scope="col">Mode</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody id="paiements"></tbody>
    </table>
  </div>
  <p class="empty" id="pay-empty" hidden>Aucun règlement ne correspond.</p>
</section>
<?php require __DIR__ . '/partials/pied.php'; ?>
