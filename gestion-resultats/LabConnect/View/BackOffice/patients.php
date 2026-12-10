<?php
$titrePage = 'Patients';
$sousTitre = 'Dossiers, résultats, impayés et patients à surveiller';
$actif = 'patients';
$scripts = ['back/admin-patients.js'];
require __DIR__ . '/partials/entete.php';
?>
<section class="bo-kpis" aria-label="Synthèse patients">
  <article class="bo-kpi"><span class="ic"><i class="fa fa-users" aria-hidden="true"></i></span><div><span>Patients inscrits</span><strong id="p-total">—</strong></div></article>
  <article class="bo-kpi"><span class="ic b"><i class="fa fa-file-text-o" aria-hidden="true"></i></span><div><span>Résultats par patient</span><strong id="p-moyenne">—</strong><small>en moyenne</small></div></article>
  <article class="bo-kpi"><span class="ic r"><i class="fa fa-credit-card" aria-hidden="true"></i></span><div><span>Patients avec impayés</span><strong id="p-impayes">—</strong><small id="p-impayes-note"></small></div></article>
  <article class="bo-kpi"><span class="ic o"><i class="fa fa-magic" aria-hidden="true"></i></span><div><span>Patients à surveiller</span><strong id="p-risque">—</strong><small>tendance prédictive</small></div></article>
</section>

<section class="bo-card" aria-labelledby="pl-title">
  <div class="card-head">
    <h2 id="pl-title"><i class="fa fa-address-book-o" aria-hidden="true"></i> Dossiers patients</h2>
    <button type="button" class="btn secondary" id="export-patients"><i class="fa fa-download" aria-hidden="true"></i> Exporter</button>
  </div>
  <div class="bo-tabs" role="tablist" aria-label="Filtrer les patients">
    <button type="button" role="tab" aria-selected="true" data-pf="tous">Tous</button>
    <button type="button" role="tab" aria-selected="false" data-pf="impayes">Avec impayés</button>
    <button type="button" role="tab" aria-selected="false" data-pf="risque">À surveiller</button>
    <button type="button" role="tab" aria-selected="false" data-pf="anormaux">Valeurs hors norme</button>
    <button type="button" role="tab" aria-selected="false" data-pf="sans">Sans résultat</button>
  </div>
  <form class="bo-toolbar" id="p-search" novalidate role="search">
    <div class="grow"><i class="fa fa-search" aria-hidden="true"></i><label class="sr-only" for="p-q">Rechercher un patient</label>
      <input id="p-q" placeholder="Nom ou e-mail…" autocomplete="off" aria-describedby="p-q-error"></div>
    <span class="field-error" id="p-q-error"></span>
  </form>
  <div class="table-wrap">
    <table class="bo-table">
      <thead><tr>
        <th scope="col" class="sortable" data-psort="name">Patient</th>
        <th scope="col" class="sortable" data-psort="nb">Résultats</th>
        <th scope="col" class="sortable" data-psort="horsNorme">Hors norme</th>
        <th scope="col" class="sortable" data-psort="du">Reste dû</th>
        <th scope="col" class="sortable" data-psort="encaisse">Encaissé</th>
        <th scope="col" class="sortable" data-psort="dernier">Dernière analyse</th>
        <th scope="col"><span class="sr-only">Actions</span></th>
      </tr></thead>
      <tbody id="patients"></tbody>
    </table>
  </div>
  <p class="empty" id="p-empty" hidden>Aucun patient ne correspond.</p>
</section>

<dialog id="patient-drawer" class="bo-drawer" aria-labelledby="pd-title">
  <div class="dialog-head">
    <div class="person"><span class="av" id="pd-av"></span><div class="cell-main"><h2 id="pd-title"></h2><small id="pd-email"></small></div></div>
    <button class="icon-button" type="button" data-close="patient-drawer" aria-label="Fermer">×</button>
  </div>
  <div class="dialog-body" id="pd-body"></div>
</dialog>
<?php require __DIR__ . '/partials/pied.php'; ?>
