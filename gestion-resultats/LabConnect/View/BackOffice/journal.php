<?php
$titrePage = 'Journal d’audit';
$sousTitre = 'Qui a fait quoi, quand : traçabilité complète en ajout seul';
$actif = 'journal';
$scripts = ['back/admin-journal.js'];
require __DIR__ . '/partials/entete.php';
?>
<form id="j-filters" class="bo-card bo-toolbar" novalidate aria-label="Filtres du journal">
  <div class="grow"><label for="j-q">Recherche</label><input id="j-q" placeholder="Acteur, patient ou titre…" autocomplete="off" aria-describedby="j-error"></div>
  <div><label for="j-action">Action</label><select id="j-action"><option value="">Toutes les actions</option></select></div>
  <div><label for="j-du">Du</label><input id="j-du" type="date" aria-describedby="j-error"></div>
  <div><label for="j-au">Au</label><input id="j-au" type="date" aria-describedby="j-error"></div>
  <div class="row-actions">
    <button class="btn" type="submit"><i class="fa fa-filter" aria-hidden="true"></i> Filtrer</button>
    <button class="btn secondary" type="button" id="j-reset">Réinitialiser</button>
    <button class="btn secondary" type="button" id="j-export"><i class="fa fa-download" aria-hidden="true"></i> CSV</button>
  </div>
  <span class="field-error" id="j-error"></span>
</form>

<section class="bo-card" aria-labelledby="j-title">
  <div class="card-head">
    <h2 id="j-title"><i class="fa fa-history" aria-hidden="true"></i> Événements <span class="muted" id="j-count"></span></h2>
    <div class="badges" id="j-chips"></div>
  </div>
  <div class="table-wrap">
    <table class="bo-table">
      <thead><tr><th scope="col">Date</th><th scope="col">Action</th><th scope="col">Résultat</th><th scope="col">Patient</th><th scope="col">Acteur</th><th scope="col">Détails</th></tr></thead>
      <tbody id="journal"></tbody>
    </table>
  </div>
  <p class="empty" id="j-empty" hidden>Aucun événement pour ces filtres.</p>
</section>
<?php require __DIR__ . '/partials/pied.php'; ?>
