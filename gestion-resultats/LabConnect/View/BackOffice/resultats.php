<?php
$titrePage = 'Résultats médicaux';
$sousTitre = 'Saisie, validation, publication et suivi des comptes rendus';
$actif = 'resultats';
$scripts = ['back/gestion.js'];
require __DIR__ . '/partials/entete.php';
?>
<section class="bo-kpis" aria-label="Synthèse des résultats">
  <article class="bo-kpi"><span class="ic"><i class="fa fa-flask" aria-hidden="true"></i></span><div><span>Total des résultats</span><strong id="stat-total">—</strong></div></article>
  <article class="bo-kpi"><span class="ic o"><i class="fa fa-hourglass-half" aria-hidden="true"></i></span><div><span>À traiter</span><strong id="stat-open">—</strong></div></article>
  <article class="bo-kpi"><span class="ic g"><i class="fa fa-check-circle" aria-hidden="true"></i></span><div><span>Publiés</span><strong id="stat-published">—</strong></div></article>
  <article class="bo-kpi"><span class="ic r"><i class="fa fa-credit-card" aria-hidden="true"></i></span><div><span>Publiés non réglés</span><strong id="stat-unpaid">—</strong></div></article>
</section>

<section class="bo-card" aria-labelledby="list-title">
  <div class="card-head">
    <h2 id="list-title"><i class="fa fa-folder-open-o" aria-hidden="true"></i> Dossiers</h2>
    <div class="row-actions">
      <button type="button" class="btn secondary" id="export-csv"><i class="fa fa-download" aria-hidden="true"></i> Exporter</button>
      <button type="button" class="btn" id="add-result"><i class="fa fa-plus" aria-hidden="true"></i> Ajouter un résultat <kbd>N</kbd></button>
    </div>
  </div>

  <div class="bo-tabs" role="tablist" aria-label="Filtrer par statut">
    <button type="button" role="tab" aria-selected="true" data-statut="tous">Tous <span class="count" id="n-tous">0</span></button>
    <button type="button" role="tab" aria-selected="false" data-statut="brouillon">Brouillons <span class="count" id="n-brouillon">0</span></button>
    <button type="button" role="tab" aria-selected="false" data-statut="valide">Validés <span class="count" id="n-valide">0</span></button>
    <button type="button" role="tab" aria-selected="false" data-statut="publie">Publiés <span class="count" id="n-publie">0</span></button>
    <button type="button" role="tab" aria-selected="false" data-statut="correction">Corrections <span class="count" id="n-correction">0</span></button>
  </div>

  <form id="search" class="bo-toolbar" novalidate role="search">
    <div class="grow">
      <i class="fa fa-search" aria-hidden="true"></i>
      <label class="sr-only" for="query">Rechercher un patient ou une analyse</label>
      <input id="query" placeholder="Nom, e-mail, titre ou analyse…" autocomplete="off" aria-describedby="query-error">
    </div>
    <label class="sr-only" for="f-paiement">Paiement</label>
    <select id="f-paiement">
      <option value="">Tous les paiements</option>
      <option value="payé">Payés</option>
      <option value="à payer">À payer (publiés)</option>
      <option value="facturer">À facturer (non publiés)</option>
    </select>
    <label class="sr-only" for="f-alerte">Valeurs</label>
    <select id="f-alerte">
      <option value="">Toutes les valeurs</option>
      <option value="critique">Valeur critique</option>
      <option value="hors">Hors norme</option>
      <option value="normal">Toutes normales</option>
    </select>
    <label class="sr-only" for="f-medecin">Médecin</label>
    <select id="f-medecin"><option value="">Tous les médecins</option></select>
    <button class="btn secondary" type="submit">Rechercher</button>
    <span class="field-error" id="query-error"></span>
  </form>

  <div class="bulk-bar" id="bulk" hidden>
    <strong id="bulk-label">0 sélectionné</strong>
    <button type="button" class="btn secondary sm" id="bulk-valider"><i class="fa fa-check" aria-hidden="true"></i> Valider</button>
    <button type="button" class="btn secondary sm" id="bulk-publier"><i class="fa fa-paper-plane" aria-hidden="true"></i> Publier</button>
    <button type="button" class="btn secondary sm" id="bulk-relancer"><i class="fa fa-bell" aria-hidden="true"></i> Relancer le paiement</button>
    <button type="button" class="btn secondary sm" id="bulk-export"><i class="fa fa-download" aria-hidden="true"></i> Exporter</button>
    <button type="button" class="btn secondary sm" id="bulk-clear">Annuler</button>
  </div>

  <div class="table-wrap">
    <table class="bo-table">
      <thead>
        <tr>
          <th scope="col"><input type="checkbox" id="check-all" aria-label="Tout sélectionner"></th>
          <th scope="col" class="sortable" data-sort="id">N°</th>
          <th scope="col" class="sortable" data-sort="patient">Patient / résultat</th>
          <th scope="col" class="sortable" data-sort="dateAnalyse">Analyse</th>
          <th scope="col" class="sortable" data-sort="medecin">Médecin</th>
          <th scope="col">Statut</th>
          <th scope="col" class="sortable" data-sort="montantCentimes">Paiement</th>
          <th scope="col"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody id="results"></tbody>
    </table>
  </div>
  <p id="empty" class="empty" hidden><i class="fa fa-folder-open-o" aria-hidden="true"></i> Aucun résultat trouvé.</p>
  <div class="bo-pager" id="pager">
    <span id="pager-info"></span>
    <div class="pages" id="pages"></div>
  </div>
</section>

<div class="bo-grid g-2 management-tools">
  <section class="bo-card" aria-labelledby="analyses-title">
    <div class="card-head"><h2 id="analyses-title"><i class="fa fa-calendar-plus-o" aria-hidden="true"></i> Analyses</h2></div>
    <p class="muted panel-copy">Associez une analyse au dossier d’un patient avant de saisir son résultat.</p>
    <details class="tool-form">
      <summary>Ajouter une analyse</summary>
      <form id="analysis-form" novalidate>
        <label for="analysis-patient">Patient</label>
        <select id="analysis-patient"></select>
        <label for="analysis-label">Nom de l’analyse</label>
        <input id="analysis-label" placeholder="Ex. Bilan sanguin">
        <label for="analysis-date">Date de l’analyse</label>
        <input id="analysis-date" type="date">
        <p id="analysis-error" role="alert" class="form-error"></p>
        <button class="btn secondary">Enregistrer l’analyse</button>
      </form>
    </details>
  </section>
  <section class="bo-card" aria-labelledby="doctors-title">
    <div class="card-head"><h2 id="doctors-title"><i class="fa fa-user-md" aria-hidden="true"></i> Médecins</h2></div>
    <ul id="doctors"></ul>
    <details class="tool-form">
      <summary>Ajouter un médecin</summary>
      <form id="doctor-form" novalidate>
        <label for="nom">Nom complet</label>
        <input id="nom" name="nom">
        <label for="specialite">Spécialité</label>
        <input id="specialite" name="specialite">
        <p id="doctor-error" role="alert" class="form-error"></p>
        <button class="btn secondary">Enregistrer un médecin</button>
      </form>
    </details>
  </section>
</div>

<!-- ========== Éditeur (3 étapes) ========== -->
<dialog id="editor" class="result-dialog editor-dialog" aria-labelledby="editor-title">
  <div class="dialog-head">
    <div><h2 id="editor-title"></h2><small class="muted">Ctrl + S pour enregistrer · Échap pour fermer</small></div>
    <button class="icon-button" type="button" id="editor-close" aria-label="Fermer">×</button>
  </div>
  <p id="revision-note" hidden>Le patient conserve la version publiée pendant la correction. Validez et republiez pour la remplacer.</p>
  <form id="result-form" novalidate>
    <!-- Étape 1 -->
    <section class="ed-step">
      <h3><span>1</span> Patient et analyse</h3>
      <div class="field-grid">
        <div><label for="patientId">Patient</label><select id="patientId" name="patientId"></select></div>
        <div>
          <label for="analyseId">Analyse <button type="button" class="link-inline" id="qa-toggle"><i class="fa fa-plus" aria-hidden="true"></i> Nouvelle analyse</button></label>
          <select id="analyseId" name="analyseId"></select>
        </div>
      </div>
      <div class="quick-analysis" id="quick-analysis" hidden>
        <div><label for="qa-exam">Examen</label>
          <select id="qa-exam">
            <option value="">Choisir…</option>
            <option>Bilan sanguin (NFS)</option><option>Glycémie à jeun</option><option>Bilan lipidique</option>
            <option>Bilan thyroïdien (TSH)</option><option>Bilan hépatique</option><option value="autre">Autre…</option>
          </select></div>
        <div id="qa-other-wrap" hidden><label for="qa-other">Nom de l’analyse</label><input id="qa-other" placeholder="Ex. Ferritine"></div>
        <div><label for="qa-date">Date</label><input id="qa-date" type="date"></div>
        <button type="button" class="btn sm" id="qa-create">Créer et sélectionner</button>
        <p class="form-error" id="qa-error"></p>
      </div>
      <div class="field-grid">
        <div><label for="medecinId">Médecin</label><select id="medecinId" name="medecinId"></select></div>
        <div><label for="montant">Frais obligatoires (€)</label><input id="montant" name="montant" inputmode="decimal" value="10,00"></div>
      </div>
    </section>

    <!-- Étape 2 -->
    <section class="ed-step">
      <h3><span>2</span> Valeurs mesurées</h3>
      <fieldset class="values-editor" id="values-editor">
        <legend class="sr-only">Valeurs mesurées</legend>
        <div class="templates" id="templates">
          <span class="muted">Remplir avec un modèle :</span>
        </div>
        <div class="value-head" aria-hidden="true">
          <span>Paramètre</span><span>Valeur</span><span>Unité</span><span>Réf. min</span><span>Réf. max</span><span>Critique &lt;</span><span>Critique &gt;</span><span>État</span><span></span>
        </div>
        <div id="values-rows"></div>
        <div class="values-foot">
          <button type="button" class="btn secondary sm" id="add-value"><i class="fa fa-plus" aria-hidden="true"></i> Ajouter une valeur</button>
          <span class="muted panel-copy">L’état se calcule pendant la saisie. Sans seuil critique, une valeur très éloignée de la référence est signalée critique.</span>
        </div>
      </fieldset>
    </section>

    <!-- Étape 3 -->
    <section class="ed-step">
      <h3><span>3</span> Compte rendu</h3>
      <label for="titre">Titre</label><input id="titre" name="titre">
      <label for="compteRendu">Compte rendu <small class="muted" id="cr-count">0 / 5000</small>
        <button type="button" class="link-inline" id="cr-generate"><i class="fa fa-magic" aria-hidden="true"></i> Générer à partir des valeurs</button></label>
      <textarea id="compteRendu" name="compteRendu" rows="6"></textarea>
    </section>

    <p id="editor-error" role="alert" class="form-error"></p>
    <div class="actions">
      <button type="button" class="btn secondary" id="editor-cancel">Annuler</button>
      <button class="btn secondary" id="save-only">Enregistrer</button>
      <button class="btn" id="save-validate"><i class="fa fa-check" aria-hidden="true"></i> Enregistrer et valider</button>
    </div>
  </form>
</dialog>

<!-- ========== Détail ========== -->
<dialog id="detail" class="result-dialog" aria-labelledby="detail-title">
  <div class="dialog-head"><h2 id="detail-title"></h2><button class="icon-button" type="button" data-close="detail" aria-label="Fermer">×</button></div>
  <div id="detail-body"></div>
  <p id="detail-error" role="alert" class="form-error"></p>
  <div class="actions" id="detail-actions"></div>
</dialog>
<?php require __DIR__ . '/partials/pied.php'; ?>
