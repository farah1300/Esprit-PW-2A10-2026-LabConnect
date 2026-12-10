<?php
$titrePage = 'Évolution de mes valeurs';
$actif = 'evolution';
$espacePatient = true;
$scripts = ['commun/charts.js', 'front/evolution.js'];
require __DIR__ . '/partials/entete.php';
?>
<main id="contenu">
  <section class="espace-hero">
    <div class="container">
      <div class="espace-hero-inner">
        <div>
          <p class="espace-kicker">Comparaison historique · Analyse prédictive</p>
          <h1>Évolution de mes valeurs</h1>
          <p class="espace-sub">Chaque paramètre dans le temps, sa zone de référence et sa tendance estimée à 90 jours.</p>
        </div>
        <div class="espace-hero-actions">
          <a class="section-btn btn btn-default btn-gray" href="<?= escape(urlRoute('/resultats/')) ?>"><i class="fa fa-file-text-o" aria-hidden="true"></i> Mes résultats</a>
        </div>
      </div>
    </div>
  </section>

  <div class="container espace-body">
    <p id="notice" role="status" aria-live="polite" class="espace-notice" hidden></p>

    <section class="evo-summary" aria-label="Synthèse" id="evo-summary" hidden>
      <article class="kpi"><span class="kpi-icon kpi-pay"><i class="fa fa-check" aria-hidden="true"></i></span><div><strong id="sum-ok">0</strong><span>paramètres dans la norme</span></div></article>
      <article class="kpi"><span class="kpi-icon kpi-warn"><i class="fa fa-exclamation-triangle" aria-hidden="true"></i></span><div><strong id="sum-hors">0</strong><span>hors norme à la dernière mesure</span></div></article>
      <article class="kpi"><span class="kpi-icon"><i class="fa fa-magic" aria-hidden="true"></i></span><div><strong id="sum-alerte">0</strong><span>tendances à surveiller</span></div></article>
    </section>

    <div class="espace-card evo-toolbar" id="evo-toolbar" hidden>
      <div class="chips" role="group" aria-label="Filtrer les paramètres">
        <button type="button" class="chip active" data-evo="tous" aria-pressed="true">Tous</button>
        <button type="button" class="chip" data-evo="hors" aria-pressed="false">Hors norme</button>
        <button type="button" class="chip" data-evo="tendance" aria-pressed="false">Tendance à surveiller</button>
      </div>
      <p class="muted-line">Point coloré : vert normal, orange hors norme, rouge critique. Pointillés : projection à 90 jours.</p>
    </div>

    <section class="espace-card espace-gate" id="empty" hidden>
      <span class="feature-icon"><i class="fa fa-line-chart" aria-hidden="true"></i></span>
      <h2>Aucune valeur disponible</h2>
      <p>Les valeurs apparaissent une fois le résultat publié et ses frais éventuels réglés.</p>
      <a class="section-btn btn btn-default" href="<?= escape(urlRoute('/resultats/')) ?>">Voir mes résultats</a>
    </section>
    <div id="series" class="series"></div>
  </div>
</main>
<?php require __DIR__ . '/partials/pied.php'; ?>
