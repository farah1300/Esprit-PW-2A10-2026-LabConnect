<?php
$titrePage = 'Statistiques';
$sousTitre = 'Délais, anomalies, activité des médecins et chiffre d’affaires';
$actif = 'statistiques';
$scripts = ['commun/charts.js', 'back/statistiques.js'];
require __DIR__ . '/partials/entete.php';
?>
<form id="filters" class="bo-card bo-toolbar" novalidate aria-label="Filtres">
  <div><label for="f-du">Du</label><input id="f-du" type="date" aria-describedby="f-error"></div>
  <div><label for="f-au">Au</label><input id="f-au" type="date" aria-describedby="f-error"></div>
  <div><label for="f-analyse">Type d’analyse</label><select id="f-analyse"></select></div>
  <div><label for="f-medecin">Médecin</label><select id="f-medecin"></select></div>
  <div class="row-actions filter-actions">
    <button class="btn" type="submit"><i class="fa fa-filter" aria-hidden="true"></i> Appliquer</button>
    <button class="btn secondary" type="button" id="reset">Réinitialiser</button>
    <button class="btn secondary" type="button" id="export-stats"><i class="fa fa-download" aria-hidden="true"></i> CSV</button>
  </div>
  <span class="field-error" id="f-error"></span>
</form>


<section class="bo-kpis" aria-label="Indicateurs clés">
  <article class="bo-kpi"><span class="ic"><i class="fa fa-flask" aria-hidden="true"></i></span><div><span>Résultats au total</span><strong id="k-total">—</strong></div></article>
  <article class="bo-kpi"><span class="ic o"><i class="fa fa-pencil" aria-hidden="true"></i></span><div><span>Brouillons</span><strong id="k-brouillon">—</strong></div></article>
  <article class="bo-kpi"><span class="ic b"><i class="fa fa-check" aria-hidden="true"></i></span><div><span>Validés</span><strong id="k-valide">—</strong></div></article>
  <article class="bo-kpi"><span class="ic g"><i class="fa fa-paper-plane" aria-hidden="true"></i></span><div><span>Publiés</span><strong id="k-publie">—</strong></div></article>
  <article class="bo-kpi"><span class="ic b"><i class="fa fa-clock-o" aria-hidden="true"></i></span><div><span>Délai moyen de validation</span><strong id="k-delai">—</strong><small id="k-delai-note"></small></div></article>
  <article class="bo-kpi"><span class="ic r"><i class="fa fa-heartbeat" aria-hidden="true"></i></span><div><span>Taux de résultats anormaux</span><strong id="k-anormal">—</strong><small id="k-anormal-note"></small></div></article>
  <article class="bo-kpi"><span class="ic g"><i class="fa fa-money" aria-hidden="true"></i></span><div><span>Chiffre d’affaires encaissé</span><strong id="k-encaisse">—</strong><small id="k-recouvrement"></small></div></article>
  <article class="bo-kpi"><span class="ic r"><i class="fa fa-credit-card" aria-hidden="true"></i></span><div><span>Impayé</span><strong id="k-impaye">—</strong></div></article>
</section>

<div class="bo-grid g-2">
  <section class="bo-card" id="critiques-card" aria-labelledby="critiques-title" hidden>
    <div class="card-head"><h2 id="critiques-title"><i class="fa fa-bolt" aria-hidden="true"></i> Valeurs critiques à confirmer</h2>
      <a class="btn secondary sm" href="<?= escape(urlRoute('/admin/resultats')) ?>">Gérer</a></div>
    <p class="muted panel-copy">Ces résultats ne peuvent pas être publiés tant que le médecin n’a pas confirmé explicitement la valeur critique.</p>
    <ul id="critiques" class="queue"></ul>
  </section>
  <section class="bo-card" id="risque-card" aria-labelledby="risque-title" hidden>
    <div class="card-head"><h2 id="risque-title"><i class="fa fa-magic" aria-hidden="true"></i> Analyse prédictive : patients à surveiller</h2></div>
    <p class="muted panel-copy">Tendance linéaire de chaque paramètre publié (3 mesures minimum), projetée à 90 jours. Estimation indicative.</p>
    <ul id="risque-liste" class="queue"></ul>
  </section>
</div>

<div class="charts">
  <section class="bo-card" aria-labelledby="t-mois"><div class="card-head"><h2 id="t-mois">Résultats par mois</h2></div><div class="chart-box"><canvas id="c-mois" role="img" aria-label="Courbe des résultats par mois"></canvas></div></section>
  <section class="bo-card" aria-labelledby="t-top"><div class="card-head"><h2 id="t-top">Top 5 des analyses les plus demandées</h2></div><div class="chart-box"><canvas id="c-top" role="img" aria-label="Top 5 des analyses"></canvas></div></section>
  <section class="bo-card" aria-labelledby="t-ca"><div class="card-head"><h2 id="t-ca">Chiffre d’affaires : encaissé et impayé</h2></div><div class="chart-box"><canvas id="c-ca" role="img" aria-label="Répartition du chiffre d’affaires"></canvas></div></section>
  <section class="bo-card" aria-labelledby="t-med"><div class="card-head"><h2 id="t-med">Charge par médecin (résultats validés)</h2></div><div class="chart-box"><canvas id="c-med" role="img" aria-label="Résultats validés par médecin"></canvas></div></section>
</div>
<?php require __DIR__ . '/partials/pied.php'; ?>
