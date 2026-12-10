<?php
/**
 * Gestion des utilisateurs (CRUD complet) — administrateur uniquement.
 * Create : « Nouvel utilisateur » ; Read : liste + fiche ; Update : « Modifier » ; Delete : « Supprimer ».
 * Contrôle de saisie : public/js/back/utilisateurs.js (JS) puis Model/Utilisateurs.php (PHP).
 */
$titrePage = 'Utilisateurs';
$sousTitre = 'Créer, consulter, modifier et supprimer les comptes (patients et administrateurs)';
$actif = 'utilisateurs';
$scripts = ['back/utilisateurs.js'];
require __DIR__ . '/partials/entete.php';
?>
<section class="bo-kpis" aria-label="Synthèse des comptes">
  <article class="bo-kpi"><span class="ic"><i class="fa fa-users" aria-hidden="true"></i></span><div><span>Comptes</span><strong id="u-total">—</strong></div></article>
  <article class="bo-kpi"><span class="ic b"><i class="fa fa-user" aria-hidden="true"></i></span><div><span>Patients</span><strong id="u-patients">—</strong></div></article>
  <article class="bo-kpi"><span class="ic g"><i class="fa fa-user-secret" aria-hidden="true"></i></span><div><span>Administrateurs</span><strong id="u-admins">—</strong></div></article>
  <article class="bo-kpi"><span class="ic r"><i class="fa fa-ban" aria-hidden="true"></i></span><div><span>Comptes désactivés</span><strong id="u-inactifs">—</strong></div></article>
</section>

<section class="bo-card" aria-labelledby="u-titre">
  <div class="card-head">
    <h2 id="u-titre"><i class="fa fa-address-card-o" aria-hidden="true"></i> Comptes utilisateurs</h2>
    <div class="row-actions">
      <button type="button" class="btn secondary" id="u-export"><i class="fa fa-download" aria-hidden="true"></i> Exporter</button>
      <button type="button" class="btn" id="u-ajouter"><i class="fa fa-user-plus" aria-hidden="true"></i> Nouvel utilisateur</button>
    </div>
  </div>

  <form class="bo-toolbar" id="u-filtres" novalidate role="search">
    <div class="grow"><i class="fa fa-search" aria-hidden="true"></i><label class="sr-only" for="u-q">Rechercher</label>
      <input id="u-q" placeholder="Nom, e-mail, identifiant ou téléphone…" autocomplete="off" aria-describedby="u-q-error"></div>
    <label class="sr-only" for="u-role">Rôle</label>
    <select id="u-role"><option value="">Tous les rôles</option><option value="user">Patients</option><option value="admin">Administrateurs</option></select>
    <label class="sr-only" for="u-etat">État</label>
    <select id="u-etat"><option value="">Tous les états</option><option value="actif">Actifs</option><option value="inactif">Désactivés</option></select>
    <button class="btn secondary" type="submit">Filtrer</button>
    <span class="field-error" id="u-q-error"></span>
  </form>

  <div class="table-wrap">
    <table class="bo-table">
      <thead><tr>
        <th scope="col">Utilisateur</th><th scope="col">Contact</th><th scope="col">Rôle</th>
        <th scope="col">Résultats</th><th scope="col">État</th><th scope="col"><span class="sr-only">Actions</span></th>
      </tr></thead>
      <tbody id="u-liste"></tbody>
    </table>
  </div>
  <p class="muted" id="u-vide" hidden>Aucun compte ne correspond à ces filtres.</p>
</section>

<!-- Create / Update -->
<dialog id="u-dialog" class="result-dialog u-dialog" aria-labelledby="u-form-titre">
  <div class="dialog-head">
    <h2 id="u-form-titre">Nouvel utilisateur</h2>
    <button class="icon-button" type="button" data-fermer aria-label="Fermer">×</button>
  </div>
  <form id="u-form" novalidate>
    <div class="field-grid">
      <div><label for="f-nom">Nom complet</label><input id="f-nom" autocomplete="off" aria-describedby="f-nom-error"><span class="field-error" id="f-nom-error"></span></div>
      <div><label for="f-email">E-mail</label><input id="f-email" inputmode="email" autocomplete="off" aria-describedby="f-email-error"><span class="field-error" id="f-email-error"></span></div>
      <div><label for="f-identifiant">Identifiant <small class="muted">(facultatif)</small></label><input id="f-identifiant" autocomplete="off" aria-describedby="f-identifiant-error"><span class="field-error" id="f-identifiant-error"></span></div>
      <div><label for="f-telephone">Téléphone <small class="muted">(facultatif)</small></label><input id="f-telephone" inputmode="tel" autocomplete="off" aria-describedby="f-telephone-error"><span class="field-error" id="f-telephone-error"></span></div>
      <div><label for="f-role">Rôle</label><select id="f-role" aria-describedby="f-role-error"><option value="">Choisir…</option><option value="user">Patient</option><option value="admin">Administrateur</option></select><span class="field-error" id="f-role-error"></span></div>
      <div class="u-actif-zone" id="u-actif-zone" hidden><span class="u-label">État du compte</span><label class="u-switch"><input type="checkbox" id="f-actif"> <span>Compte actif (peut se connecter)</span></label></div>
    </div>
    <fieldset class="u-mdp">
      <legend id="u-mdp-legende">Mot de passe</legend>
      <div class="field-grid">
        <div><label for="f-mdp">Mot de passe</label><input id="f-mdp" type="password" data-mot-de-passe="1" autocomplete="new-password" aria-describedby="f-mdp-error"><span class="field-error" id="f-mdp-error"></span></div>
        <div><label for="f-confirmation">Confirmation</label><input id="f-confirmation" type="password" data-mot-de-passe="1" autocomplete="new-password" aria-describedby="f-confirmation-error"><span class="field-error" id="f-confirmation-error"></span></div>
      </div>
      <p class="muted u-aide">8 à 72 caractères, lettres et chiffres, sans espace au début ni à la fin. Il est haché (bcrypt) : personne ne peut le relire.</p>
    </fieldset>
    <p class="form-error" id="u-form-error" role="alert"></p>
  </form>
  <div class="actions">
    <button type="button" class="btn secondary" data-fermer>Annuler</button>
    <button type="submit" form="u-form" class="btn" id="u-enregistrer"><i class="fa fa-check" aria-hidden="true"></i> Enregistrer</button>
  </div>
</dialog>

<!-- Read (fiche) -->
<dialog id="u-fiche" class="bo-drawer" aria-labelledby="u-fiche-titre">
  <div class="dialog-head">
    <h2 id="u-fiche-titre">Fiche utilisateur</h2>
    <button class="icon-button" type="button" data-fermer aria-label="Fermer">×</button>
  </div>
  <div class="dialog-body" id="u-fiche-corps"></div>
</dialog>

<!-- Delete -->
<dialog id="u-suppr" class="result-dialog u-dialog" aria-labelledby="u-suppr-titre">
  <div class="dialog-head">
    <h2 id="u-suppr-titre">Supprimer le compte</h2>
    <button class="icon-button" type="button" data-fermer aria-label="Fermer">×</button>
  </div>
  <div class="dialog-body">
    <p id="u-suppr-texte"></p>
    <p class="muted">Règles : un compte qui possède des résultats médicaux est conservé (désactivez-le) ; vous ne pouvez pas supprimer votre propre compte ; il reste toujours au moins un administrateur actif.</p>
    <p class="form-error" id="u-suppr-error" role="alert"></p>
  </div>
  <div class="actions">
    <button type="button" class="btn secondary" data-fermer>Annuler</button>
    <button type="button" class="btn danger" id="u-suppr-ok"><i class="fa fa-trash" aria-hidden="true"></i> Supprimer définitivement</button>
  </div>
</dialog>
<?php require __DIR__ . '/partials/pied.php'; ?>
