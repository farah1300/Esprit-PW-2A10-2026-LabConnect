<?php
/**
 * Mon profil (espace patient) : consulter et modifier ses informations, changer son mot de passe,
 * supprimer son compte. Contrôle de saisie : public/js/front/profil.js puis Model/Utilisateurs.php.
 */
$titrePage = 'Mon profil';
$sousTitrePage = 'Vos informations, votre mot de passe et la gestion de votre compte';
$actif = 'profil';
$espacePatient = true;
$scripts = ['front/profil.js'];
require __DIR__ . '/partials/entete.php';
?>
<main id="contenu">
  <p id="notice" role="status" aria-live="polite" class="espace-notice" hidden></p>
  <div class="profil-page">
    <!-- Carte d'identité -->
    <section class="espace-card profil-identite" aria-labelledby="pr-nom">
      <span class="profil-avatar" id="pr-initiales" aria-hidden="true">—</span>
      <h2 id="pr-nom">—</h2>
      <p class="muted-line" id="pr-email">—</p>
      <ul class="profil-stats">
        <li><strong id="pr-resultats">—</strong><span>résultats</span></li>
        <li><strong id="pr-role">—</strong><span>rôle</span></li>
      </ul>
      <p class="profil-securite"><i class="fa fa-shield" aria-hidden="true"></i> Mot de passe haché (bcrypt) · session protégée (CSRF, cookie HttpOnly) · déconnexion automatique après 30 minutes d’inactivité.</p>
    </section>

    <!-- Informations (Read / Update) -->
    <section class="espace-card" aria-labelledby="pr-infos-titre">
      <h2 id="pr-infos-titre"><i class="fa fa-id-card-o" aria-hidden="true"></i> Mes informations</h2>
      <form id="form-infos" novalidate>
        <div class="profil-grille">
          <div class="form-group"><label for="p-nom">Nom complet</label><input class="form-control" id="p-nom" autocomplete="name" aria-describedby="p-nom-error"><p class="field-error" id="p-nom-error"></p></div>
          <div class="form-group"><label for="p-email">E-mail</label><input class="form-control" id="p-email" inputmode="email" autocomplete="email" aria-describedby="p-email-error"><p class="field-error" id="p-email-error"></p></div>
          <div class="form-group"><label for="p-telephone">Téléphone <small>(facultatif)</small></label><input class="form-control" id="p-telephone" inputmode="tel" autocomplete="tel" aria-describedby="p-telephone-error"><p class="field-error" id="p-telephone-error"></p></div>
        </div>
        <p class="form-error-line" id="infos-error" role="alert"></p>
        <button type="submit" class="btn auth-btn-sm" id="infos-ok"><i class="fa fa-check" aria-hidden="true"></i> Enregistrer</button>
      </form>
    </section>

    <!-- Mot de passe -->
    <section class="espace-card" aria-labelledby="pr-mdp-titre">
      <h2 id="pr-mdp-titre"><i class="fa fa-key" aria-hidden="true"></i> Changer mon mot de passe</h2>
      <form id="form-mdp" novalidate>
        <div class="profil-grille">
          <div class="form-group"><label for="m-actuel">Mot de passe actuel</label><input class="form-control" type="password" data-mot-de-passe="1" id="m-actuel" autocomplete="current-password" aria-describedby="m-actuel-error"><p class="field-error" id="m-actuel-error"></p></div>
          <div class="form-group"><label for="m-nouveau">Nouveau mot de passe</label><input class="form-control" type="password" data-mot-de-passe="1" id="m-nouveau" autocomplete="new-password" aria-describedby="m-nouveau-error m-force"><p class="field-error" id="m-nouveau-error"></p><p class="profil-force" id="m-force"></p></div>
          <div class="form-group"><label for="m-confirmation">Confirmation</label><input class="form-control" type="password" data-mot-de-passe="1" id="m-confirmation" autocomplete="new-password" aria-describedby="m-confirmation-error"><p class="field-error" id="m-confirmation-error"></p></div>
        </div>
        <p class="form-error-line" id="mdp-error" role="alert"></p>
        <button type="submit" class="btn auth-btn-sm" id="mdp-ok"><i class="fa fa-lock" aria-hidden="true"></i> Changer le mot de passe</button>
        <p class="muted-line profil-note">Après le changement, vos autres sessions ouvertes (autre navigateur, téléphone) sont automatiquement déconnectées.</p>
      </form>
    </section>

    <!-- Suppression (Delete) -->
    <section class="espace-card profil-danger" aria-labelledby="pr-suppr-titre">
      <h2 id="pr-suppr-titre"><i class="fa fa-trash-o" aria-hidden="true"></i> Supprimer mon compte</h2>
      <p id="suppr-regle" class="muted-line"></p>
      <form id="form-suppr" novalidate>
        <div class="form-group"><label for="s-mdp">Confirmez avec votre mot de passe</label><input class="form-control" type="password" data-mot-de-passe="1" id="s-mdp" autocomplete="current-password" aria-describedby="s-mdp-error"><p class="field-error" id="s-mdp-error"></p></div>
        <label class="profil-check"><input type="checkbox" id="s-ok"> Je comprends que cette action est définitive.</label>
        <p class="field-error" id="s-ok-error"></p>
        <p class="form-error-line" id="suppr-error" role="alert"></p>
        <button type="submit" class="btn profil-btn-danger" id="suppr-ok"><i class="fa fa-trash" aria-hidden="true"></i> Supprimer définitivement</button>
      </form>
    </section>
  </div>
</main>
<?php require __DIR__ . '/partials/pied.php'; ?>
