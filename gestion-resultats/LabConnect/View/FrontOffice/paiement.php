<?php
/**
 * Page de paiement d'un résultat (espace patient).
 * Ouverte par le bouton « Payer » de Mes résultats : index.php?route=/resultats/paiement&id=12
 * Mode test : aucune vraie carte, aucun débit. Le contrôle de saisie est fait en JS puis en PHP (Model/Paiements.php).
 */
$titrePage = 'Paiement';
$sousTitrePage = 'Réglez les frais de votre analyse pour débloquer le résultat et le PDF';
$actif = 'resultats';
$espacePatient = true;
$scripts = ['front/paiement.js'];
require __DIR__ . '/partials/entete.php';
?>
<main id="contenu">
  <a class="pay-retour" href="<?= escape(urlRoute('/resultats/')) ?>"><i class="fa fa-arrow-left" aria-hidden="true"></i> Retour à mes résultats</a>
  <p id="notice" role="alert" class="espace-notice" hidden></p>

  <div class="pay-page" id="pay-page" hidden>
    <!-- Récapitulatif -->
    <aside class="pay-recap" aria-labelledby="recap-title">
      <p class="espace-kicker">Récapitulatif</p>
      <h1 id="recap-title">Frais d’analyse</h1>
      <div class="pay-total"><span>Montant à régler</span><strong id="pay-montant">—</strong></div>
      <dl class="pay-lignes">
        <dt>Résultat</dt><dd id="pay-titre">—</dd>
        <dt>Analyse</dt><dd id="pay-analyse">—</dd>
        <dt>Médecin</dt><dd id="pay-medecin">—</dd>
        <dt>Publié le</dt><dd id="pay-date">—</dd>
      </dl>
      <ul class="pay-inclus">
        <li><i class="fa fa-check" aria-hidden="true"></i> Accès aux valeurs et à leur interprétation</li>
        <li><i class="fa fa-check" aria-hidden="true"></i> Compte rendu du médecin</li>
        <li><i class="fa fa-check" aria-hidden="true"></i> PDF signé et vérifiable par QR code</li>
      </ul>
      <p class="pay-secure"><i class="fa fa-lock" aria-hidden="true"></i> Paiement sécurisé · mode test, aucun débit réel</p>
    </aside>

    <!-- Formulaire de carte -->
    <section class="pay-form-card" id="pay-form-zone" aria-labelledby="pay-title">
      <h2 id="pay-title">Paiement par carte</h2>

      <div class="pay-visuel" aria-hidden="true">
        <div class="pay-visuel-top"><span>LabConnect</span><i class="fa fa-cc-visa"></i></div>
        <div class="pay-visuel-num" id="v-numero">•••• •••• •••• ••••</div>
        <div class="pay-visuel-bas">
          <div><small>Titulaire</small><span id="v-nom">NOM PRÉNOM</span></div>
          <div><small>Expire</small><span id="v-exp">MM/AA</span></div>
        </div>
      </div>

      <form id="pay-form" novalidate>
        <div class="form-group">
          <label for="carte-nom">Nom du titulaire</label>
          <input type="text" class="form-control" id="carte-nom" autocomplete="cc-name" placeholder="Ex : Patient Démo" aria-describedby="carte-nom-error">
          <p class="field-error" id="carte-nom-error" role="alert"></p>
        </div>
        <div class="form-group">
          <label for="carte-numero">Numéro de carte</label>
          <div class="input-icon">
            <i class="fa fa-credit-card" aria-hidden="true"></i>
            <input type="text" inputmode="numeric" class="form-control" id="carte-numero" autocomplete="cc-number" placeholder="4242 4242 4242 4242" aria-describedby="carte-numero-error">
          </div>
          <p class="field-error" id="carte-numero-error" role="alert"></p>
        </div>
        <div class="pay-ligne-2">
          <div class="form-group">
            <label for="carte-exp">Expiration</label>
            <input type="text" inputmode="numeric" class="form-control" id="carte-exp" autocomplete="cc-exp" placeholder="MM/AA" aria-describedby="carte-exp-error">
            <p class="field-error" id="carte-exp-error" role="alert"></p>
          </div>
          <div class="form-group">
            <label for="carte-cvc">CVC</label>
            <input type="text" inputmode="numeric" class="form-control" id="carte-cvc" autocomplete="cc-csc" placeholder="123" aria-describedby="carte-cvc-error">
            <p class="field-error" id="carte-cvc-error" role="alert"></p>
          </div>
        </div>

        <div class="pay-test">
          <i class="fa fa-info-circle" aria-hidden="true"></i>
          <div>
            <strong>Mode test : n’utilisez pas une vraie carte.</strong>
            Carte acceptée : <button type="button" class="link-btn" id="remplir-ok">4242 4242 4242 4242</button> ·
            carte refusée : <button type="button" class="link-btn" id="remplir-ko">4000 0000 0000 0002</button>
            (date future, CVC 3 chiffres).
          </div>
        </div>

        <p id="pay-error" role="alert" class="form-error-line"></p>
        <button type="submit" class="btn pay-btn" id="pay-submit"><i class="fa fa-lock" aria-hidden="true"></i> Payer <span id="pay-montant-btn"></span></button>
      </form>
    </section>

    <!-- Confirmation -->
    <section class="pay-form-card pay-succes" id="pay-succes" hidden aria-labelledby="succes-title">
      <span class="pay-succes-icone"><i class="fa fa-check" aria-hidden="true"></i></span>
      <h2 id="succes-title">Paiement confirmé</h2>
      <p>Merci ! Vos valeurs, le compte rendu et le PDF sécurisé sont maintenant disponibles.</p>
      <p class="pay-recu" id="pay-recu"></p>
      <div class="pay-succes-actions">
        <a class="btn pay-btn" id="voir-resultat" href="#"><i class="fa fa-file-text-o" aria-hidden="true"></i> Voir mon résultat</a>
        <a class="btn pay-btn-outline" id="telecharger-pdf" href="#"><i class="fa fa-download" aria-hidden="true"></i> Télécharger le PDF</a>
      </div>
    </section>
  </div>
</main>
<?php require __DIR__ . '/partials/pied.php'; ?>
