<?php
/**
 * Circuit de validation (Kanban) + contrôle qualité automatique.
 * Glisser-déposer : Brouillon → Validé → Publié (mêmes règles serveur que la page Résultats :
 * une valeur critique non confirmée bloque la publication).
 * Logique : public/js/back/circuit.js ; contrôle qualité : Model/Qualite.php.
 */
$titrePage = 'Circuit de validation';
$sousTitre = 'Glisser-déposer, contrôle qualité automatique et priorisation intelligente';
$actif = 'circuit';
$scripts = ['back/circuit.js'];
require __DIR__ . '/partials/entete.php';
?>
<section class="bo-kpis" aria-label="Synthèse du contrôle qualité">
  <article class="bo-kpi"><span class="ic r"><i class="fa fa-shield" aria-hidden="true"></i></span><div><span>Alertes qualité</span><strong id="q-alertes">—</strong><small id="q-alertes-note"></small></div></article>
  <article class="bo-kpi"><span class="ic o"><i class="fa fa-exchange" aria-hidden="true"></i></span><div><span>Delta checks</span><strong id="q-delta">—</strong><small>variation anormale vs analyse précédente</small></div></article>
  <article class="bo-kpi"><span class="ic"><i class="fa fa-bolt" aria-hidden="true"></i></span><div><span>Critiques à confirmer</span><strong id="q-critiques">—</strong><small>bloquent la publication</small></div></article>
  <article class="bo-kpi"><span class="ic g"><i class="fa fa-check-square-o" aria-hidden="true"></i></span><div><span>Prêts sans alerte</span><strong id="q-prets">—</strong><small>validables en un clic</small></div></article>
</section>

<section class="bo-card" aria-labelledby="qc-titre">
  <div class="card-head">
    <h2 id="qc-titre"><i class="fa fa-shield" aria-hidden="true"></i> Contrôle qualité automatique</h2>
    <div class="row-actions">
      <button type="button" class="btn secondary sm" id="qc-aide" aria-expanded="false" aria-controls="qc-explication"><i class="fa fa-question-circle" aria-hidden="true"></i> Comment ça marche ?</button>
      <button type="button" class="btn sm" id="lot-valider"><i class="fa fa-magic" aria-hidden="true"></i> Valider les brouillons sans alerte</button>
    </div>
  </div>
  <div class="qc-explication" id="qc-explication" hidden>
    <p><strong>Delta check</strong> : chaque valeur est comparée à la mesure précédente du même patient. Une variation trop forte pour le paramètre (ex. hémoglobine &gt; 20 %, glycémie &gt; 40 %) peut révéler une erreur d’échantillon ou de patient.</p>
    <p><strong>Plausibilité</strong> : une valeur impossible (ex. glycémie 25 g/L) signale une faute de frappe ou d’unité.</p>
    <p><strong>Cohérence</strong> : unité ou intervalle de référence différents de l’analyse précédente.</p>
    <p><strong>Priorité</strong> : critique non confirmée +100, alerte haute +50, alerte moyenne +20, valeur hors norme +10, +3 par jour d’attente. Les cartes sont triées par priorité.</p>
  </div>
  <ul class="qc-liste" id="qc-liste"></ul>
</section>

<section class="kanban" aria-label="Circuit de validation">
  <div class="kanban-col" data-colonne="brouillon">
    <div class="kanban-tete"><span class="pt attente"></span><h2>À valider</h2><span class="count" id="k-brouillon">0</span></div>
    <ul class="kanban-zone" data-cible="brouillon" aria-label="Brouillons à valider"></ul>
  </div>
  <div class="kanban-col" data-colonne="valide">
    <div class="kanban-tete"><span class="pt info"></span><h2>À publier</h2><span class="count" id="k-valide">0</span></div>
    <ul class="kanban-zone" data-cible="valide" aria-label="Résultats validés à publier"></ul>
  </div>
  <div class="kanban-col" data-colonne="publie">
    <div class="kanban-tete"><span class="pt confirme"></span><h2>Publiés <small>(30 derniers jours)</small></h2><span class="count" id="k-publie">0</span></div>
    <ul class="kanban-zone" data-cible="publie" aria-label="Résultats publiés"></ul>
  </div>
</section>
<p class="kanban-aide"><i class="fa fa-hand-pointer-o" aria-hidden="true"></i> Glissez une carte vers la colonne suivante pour la valider ou la publier, ou utilisez les boutons de la carte (accessibles au clavier).</p>
<?php require __DIR__ . '/partials/pied.php'; ?>
