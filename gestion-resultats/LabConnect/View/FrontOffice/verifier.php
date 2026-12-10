<?php
$titrePage = 'Vérification d’un document';
$actif = 'verifier';
$espacePatient = false;
$scripts = ['front/verifier.js'];
require __DIR__ . '/partials/entete.php';
?>
<main id="contenu">
  <section class="espace-hero">
    <div class="container">
      <div class="espace-hero-inner">
        <div>
          <p class="espace-kicker">PDF sécurisé · QR code</p>
          <h1>Vérification d’un document</h1>
          <p class="espace-sub">Contrôlez l’authenticité d’un compte rendu LabConnect grâce à son numéro et à son code.</p>
        </div>
      </div>
    </div>
  </section>

  <div class="container espace-body">
    <div class="row espace-row">
      <div class="col-md-7 col-sm-12">
<?php if (!empty($verification['valide'])): ?>
        <section class="espace-card verif-result verif-ok" role="status">
          <span class="feature-icon"><i class="fa fa-check" aria-hidden="true"></i></span>
          <div>
            <h2>Document authentique</h2>
            <p>Ce document correspond à la version actuellement publiée dans LabConnect.</p>
            <dl class="verif-meta">
              <dt>Résultat n°</dt><dd><?= escape((string) $verification['id']) ?></dd>
              <dt>Patient</dt><dd><?= escape($verification['patient']) ?></dd>
              <dt>Analyse</dt><dd><?= escape($verification['analyse']) ?></dd>
              <dt>Médecin signataire</dt><dd><?= escape($verification['medecin']) ?></dd>
              <dt>Publié le</dt><dd><?= escape(substr((string) $verification['publieLe'], 0, 10)) ?></dd>
              <dt>Code</dt><dd><?= escape($verification['code']) ?></dd>
            </dl>
          </div>
        </section>
<?php elseif (($_GET['code'] ?? '') !== ''): ?>
        <section class="espace-card verif-result verif-ko" role="alert">
          <span class="feature-icon"><i class="fa fa-times" aria-hidden="true"></i></span>
          <div>
            <h2>Document non reconnu</h2>
            <p>Le code ne correspond pas à la version publiée : le document a été modifié, remplacé par une version corrigée, ou le code est erroné. Ne vous fiez pas à ce PDF et contactez le laboratoire.</p>
          </div>
        </section>
<?php else: ?>
        <section class="espace-card verif-result">
          <span class="feature-icon"><i class="fa fa-qrcode" aria-hidden="true"></i></span>
          <div>
            <h2>Comment ça marche ?</h2>
            <p>Chaque PDF LabConnect porte un QR code et un code d’authenticité calculé à partir de son contenu. Si une seule valeur est modifiée, le code ne correspond plus.</p>
          </div>
        </section>
<?php endif; ?>
      </div>
      <div class="col-md-5 col-sm-12">
        <section class="espace-card">
          <h2><i class="fa fa-search" aria-hidden="true"></i> Saisir un code</h2>
          <form method="get" action="index.php?route=%2Faccueil" class="verif-form" id="verif-form" novalidate>
            <input type="hidden" name="route" value="/verifier">
            <div class="form-group">
              <label for="v-id">Numéro du résultat</label>
              <input id="v-id" name="id" class="form-control" inputmode="numeric" autocomplete="off" placeholder="ex : 12" aria-describedby="v-id-error" value="<?= escape((string) ($_GET['id'] ?? '')) ?>">
              <span class="field-error" id="v-id-error"></span>
            </div>
            <div class="form-group">
              <label for="v-code">Code d’authenticité</label>
              <input id="v-code" name="code" class="form-control" autocomplete="off" aria-describedby="v-code-error" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" value="<?= escape((string) ($_GET['code'] ?? '')) ?>">
              <span class="field-error" id="v-code-error"></span>
            </div>
            <button class="btn auth-btn" type="submit">Vérifier</button>
          </form>
          <p class="muted-line">Aucune donnée de santé n’est affichée : seuls le résultat, les initiales du patient, l’analyse et le médecin signataire sont confirmés.</p>
        </section>
      </div>
    </div>
  </div>
</main>
<?php require __DIR__ . '/partials/pied.php'; ?>
