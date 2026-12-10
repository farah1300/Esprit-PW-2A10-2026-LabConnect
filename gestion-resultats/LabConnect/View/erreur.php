<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#4A1E56">
  <title>Erreur · LabConnect</title>
  <link rel="icon" type="image/png" href="public/images/favicon.png">
  <link rel="stylesheet" href="<?= asset('public/css/font-awesome.min.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/backoffice.css') ?>">
</head>
<body class="bo">
  <main class="bo-login">
    <section class="bo-login-aside" aria-label="LabConnect">
      <a class="bo-brand" href="index.php?route=%2Faccueil"><img src="public/images/logo.png" alt="" aria-hidden="true"><span>Lab<b>Connect</b><small>Laboratoire</small></span></a>
      <h1>Oups…</h1>
      <p>La page demandée n’a pas pu être affichée.</p>
    </section>
    <section class="bo-login-form">
      <div>
        <h2><i class="fa fa-exclamation-triangle" aria-hidden="true"></i> Une erreur est survenue</h2>
        <p role="alert"><?= escape($message ?? 'Erreur inconnue.') ?></p>
        <a class="btn" href="index.php?route=%2Faccueil"><i class="fa fa-home" aria-hidden="true"></i> Revenir à l’accueil</a>
      </div>
    </section>
  </main>
</body>
</html>
