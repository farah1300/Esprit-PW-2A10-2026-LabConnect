<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Connexion et création de compte patient LabConnect : rendez-vous et résultats d’analyses en ligne.">
  <meta name="author" content="LabConnect">
  <meta name="theme-color" content="#4A1E56">
  <title>Connexion &amp; Inscription – LabConnect</title>

  <link rel="icon" type="image/png" href="public/images/favicon.png">

  <!-- Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&amp;family=Poppins:wght@400;500;600;700&amp;display=swap" rel="stylesheet">

  <!-- Vendor styles -->
  <link rel="stylesheet" href="<?= asset('public/css/bootstrap.min.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/font-awesome.min.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/animate.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/owl.carousel.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/owl.theme.default.min.css') ?>">

  <!-- Template + theme -->
  <link rel="stylesheet" href="<?= asset('public/css/tooplate-style.css') ?>">
  <link rel="stylesheet" href="<?= asset('public/css/labconnect.css') ?>">

  <noscript><style>.preloader { display: none; }</style></noscript>
</head>
<body id="top" class="auth-entree">

  <!-- ========== PRELOADER ========== -->
  <section class="preloader" aria-hidden="true">
    <div class="spinner"></div>
  </section>

  <!-- ========== TOP BAR ========== -->
  <header>
    <div class="container">
      <div class="row">
        <div class="col-md-4 col-sm-5">
          <p>Vos analyses médicales, simplement connectées</p>
        </div>
        <div class="col-md-8 col-sm-7 text-align-right">
          <span class="phone-icon"><i class="fa fa-phone" aria-hidden="true"></i> <a href="tel:+21671000000">+216 71 000 000</a></span>
          <span class="date-icon"><i class="fa fa-calendar-plus-o" aria-hidden="true"></i> Lun – Sam : 7h00 – 18h00</span>
          <span class="email-icon"><i class="fa fa-envelope-o" aria-hidden="true"></i> <a href="mailto:contact@labconnect.tn">contact@labconnect.tn</a></span>
        </div>
      </div>
    </div>
  </header>

  <!-- ========== NAVIGATION ========== -->
  <nav class="navbar navbar-default navbar-static-top" aria-label="Navigation principale">
    <div class="container">
      <div class="navbar-header">
        <button type="button" class="navbar-toggle" data-toggle="collapse" data-target="#navbar-collapse" aria-controls="navbar-collapse" aria-expanded="false" aria-label="Ouvrir le menu">
          <span class="icon icon-bar"></span>
          <span class="icon icon-bar"></span>
          <span class="icon icon-bar"></span>
        </button>
        <a href="index.php?route=%2Faccueil" class="navbar-brand">
          <img src="public/images/logo.png" alt="" aria-hidden="true">
          Lab<span>Connect</span>
        </a>
      </div>
      <div class="collapse navbar-collapse" id="navbar-collapse">
        <ul class="nav navbar-nav navbar-right">
          <li><a href="index.php?route=%2Faccueil#top">Accueil</a></li>
          <li><a href="index.php?route=%2Faccueil#about">À propos</a></li>
          <li><a href="index.php?route=%2Faccueil#service">Services</a></li>
          <li><a href="index.php?route=%2Faccueil#avance">Innovations</a></li>
          <li><a href="index.php?route=%2Faccueil#team">Laboratoires</a></li>
          <li><a href="index.php?route=%2Faccueil#google-map">Contact</a></li>
          <li id="nav-auth-guest" class="active"><a href="index.php?route=%2Fconnexion"><i class="fa fa-sign-in" aria-hidden="true"></i> Connexion</a></li>
          <li id="nav-auth-user" class="js-hidden nav-user-item"><a href="index.php?route=%2Faccueil#appointment" class="nav-user-label"><i class="fa fa-user-circle-o" aria-hidden="true"></i> <span id="nav-user-name"></span></a></li>
          <li id="nav-auth-results" class="js-hidden"><a href="index.php?route=%2Fresultats%2F"><i class="fa fa-file-text-o" aria-hidden="true"></i> Mes résultats</a></li>
          <li id="nav-auth-admin" class="js-hidden"><a href="index.php?route=%2Fadmin%2F"><i class="fa fa-tachometer" aria-hidden="true"></i> Backoffice</a></li>
          <li id="nav-auth-logout" class="js-hidden"><a href="#" id="front-logout-btn"><i class="fa fa-sign-out" aria-hidden="true"></i> Déconnexion</a></li>
          <li class="appointment-btn"><a href="index.php?route=%2Faccueil#appointment">Prendre rendez-vous</a></li>
        </ul>
      </div>
    </div>
  </nav>

  <!-- ========== CONNEXION & INSCRIPTION ========== -->
  <main>
  <!-- ========== CONNEXION & INSCRIPTION ========== -->
  <section id="auth-section" class="auth-modern">
    <div class="container">

      <!-- Session active -->
      <div class="js-hidden auth-session-banner" id="already-logged-box">
        <div>
          <strong id="session-user-label">Vous êtes connecté.</strong>
          <span id="session-user-email"></span>
        </div>
        <div class="auth-session-actions">
          <a href="index.php?route=%2Faccueil#appointment" class="btn auth-btn-sm">Prendre rendez-vous</a>
          <a href="index.php?route=%2Fresultats%2F" id="session-results-link" class="js-hidden btn auth-btn-sm auth-btn-outline">Mes résultats</a>
          <a href="index.php?route=%2Fadmin%2F" id="session-admin-link" class="js-hidden btn auth-btn-sm auth-btn-outline">Accéder au backoffice</a>
          <button type="button" id="banner-logout-btn" class="btn auth-btn-sm auth-btn-outline">Se déconnecter</button>
        </div>
      </div>

      <div class="auth-shell">
        <!-- Panneau de présentation -->
        <aside class="auth-aside" aria-label="Présentation de LabConnect">
          <a href="index.php?route=%2Faccueil" class="auth-aside-brand"><img src="public/images/logo.png" alt="" aria-hidden="true"> <span class="brand-text">Lab<span>Connect</span></span></a>
          <p class="auth-kicker">Laboratoires d’analyses médicales</p>
          <h2>Votre santé, connectée.</h2>
          <p>Un seul accès pour les patients et le personnel du laboratoire : chacun arrive directement dans son espace.</p>
          <ul class="auth-benefits">
            <li><span><i class="fa fa-calendar-check-o" aria-hidden="true"></i></span> Rendez-vous en ligne, au laboratoire ou à domicile</li>
            <li><span><i class="fa fa-bell-o" aria-hidden="true"></i></span> Notification dès que votre résultat est publié</li>
            <li><span><i class="fa fa-line-chart" aria-hidden="true"></i></span> Interprétation, évolution et tendance de vos valeurs</li>
            <li><span><i class="fa fa-qrcode" aria-hidden="true"></i></span> PDF signé et vérifiable par QR code</li>
          </ul>
          <img src="public/images/appointment-image.jpg" class="auth-aside-img" alt="" aria-hidden="true">
          <p class="auth-trust"><i class="fa fa-shield" aria-hidden="true"></i> Mot de passe chiffré · session sécurisée · données fictives</p>
        </aside>

        <!-- Formulaires -->
        <div class="auth-panel">
          <div class="auth-tabs" role="tablist" aria-label="Connexion ou inscription">
            <button type="button" role="tab" id="tab-login" aria-controls="panel-login" aria-selected="true">Connexion</button>
            <button type="button" role="tab" id="tab-register" aria-controls="panel-register" aria-selected="false" tabindex="-1">Créer un compte</button>
            <span class="auth-tabs-ink" aria-hidden="true"></span>
          </div>

          <!-- Connexion -->
          <section id="panel-login" role="tabpanel" aria-labelledby="tab-login" class="auth-pane">
            <h1 class="auth-title">Bon retour parmi nous</h1>
            <p class="auth-lead">Patient : vos résultats et rendez-vous. Laboratoire : le Back Office. Une seule connexion.</p>
            <form id="login-form" novalidate>
              <div class="form-group">
                <label for="login-email">E-mail</label>
                <div class="input-icon">
                  <i class="fa fa-envelope-o" aria-hidden="true"></i>
                  <input type="text" inputmode="email" class="form-control" id="login-email" name="email" placeholder="nom@exemple.com" autocomplete="username" aria-describedby="login-email-error">
                </div>
                <span class="field-error" id="login-email-error"></span>
              </div>
              <div class="form-group">
                <label for="login-password">Mot de passe</label>
                <div class="pwd-wrap input-icon">
                  <i class="fa fa-lock" aria-hidden="true"></i>
                  <input type="password" class="form-control" id="login-password" name="password" autocomplete="current-password" aria-describedby="login-password-error">
                  <button type="button" class="pwd-toggle" aria-controls="login-password" aria-pressed="false" aria-label="Afficher le mot de passe"><i class="fa fa-eye" aria-hidden="true"></i></button>
                </div>
                <span class="field-error" id="login-password-error"></span>
              </div>
              <div class="auth-row">
                <label class="auth-check" for="remember"><input type="checkbox" id="remember"> Se souvenir de mon e-mail</label>
                <button type="button" class="link-btn" data-goto="register">Pas encore de compte ?</button>
              </div>
              <button type="submit" class="btn auth-btn auth-btn-block" id="login-submit">Se connecter <i class="fa fa-arrow-right" aria-hidden="true"></i></button>
              <div class="form-ok" id="login-ok" role="status" aria-live="polite"></div>
              <div class="form-err" id="login-err" role="alert" aria-live="assertive"></div>
            </form>
          </section>

          <!-- Inscription en 2 étapes -->
          <section id="panel-register" role="tabpanel" aria-labelledby="tab-register" class="auth-pane" hidden>
            <h2 class="auth-title">Créer mon compte patient</h2>
            <p class="auth-lead">Gratuit et en moins d’une minute.</p>

            <ol class="stepper" aria-label="Étapes de l’inscription">
              <li class="active" id="step-ind-1" aria-current="step"><span>1</span> Identité</li>
              <li id="step-ind-2"><span>2</span> Sécurité</li>
            </ol>
            <div class="stepper-bar" aria-hidden="true"><span id="stepper-fill"></span></div>

            <form id="register-form" novalidate>
              <fieldset class="reg-step" id="reg-step-1">
                <legend class="sr-only">Étape 1 : identité</legend>
                <div class="form-group">
                  <label for="reg-name">Nom complet</label>
                  <div class="input-icon">
                    <i class="fa fa-user-o" aria-hidden="true"></i>
                    <input type="text" class="form-control" id="reg-name" name="name" placeholder="Prénom Nom" autocomplete="name" aria-describedby="reg-name-error">
                  </div>
                  <span class="field-error" id="reg-name-error"></span>
                </div>
                <div class="form-group">
                  <label for="reg-email">E-mail</label>
                  <div class="input-icon">
                    <i class="fa fa-envelope-o" aria-hidden="true"></i>
                    <input type="text" inputmode="email" class="form-control" id="reg-email" name="email" placeholder="nom@exemple.com" autocomplete="email" aria-describedby="reg-email-error">
                  </div>
                  <span class="field-error" id="reg-email-error"></span>
                </div>
                <div class="form-group">
                  <label for="reg-phone">Téléphone <small>(facultatif)</small></label>
                  <div class="input-prefix">
                    <span>+216</span>
                    <input type="tel" class="form-control" id="reg-phone" name="phone" placeholder="22 123 456" autocomplete="tel-national" inputmode="tel" aria-describedby="reg-phone-error">
                  </div>
                  <span class="field-error" id="reg-phone-error"></span>
                </div>
                <button type="button" class="btn auth-btn auth-btn-block" id="reg-next">Continuer <i class="fa fa-arrow-right" aria-hidden="true"></i></button>
              </fieldset>

              <fieldset class="reg-step" id="reg-step-2" hidden>
                <legend class="sr-only">Étape 2 : sécurité</legend>
                <div class="form-group">
                  <label for="reg-password">Mot de passe</label>
                  <div class="pwd-wrap input-icon">
                    <i class="fa fa-lock" aria-hidden="true"></i>
                    <input type="password" class="form-control" id="reg-password" data-mot-de-passe="1" name="password" autocomplete="new-password" aria-describedby="reg-password-error pwd-rules">
                    <button type="button" class="pwd-toggle" aria-controls="reg-password" aria-pressed="false" aria-label="Afficher le mot de passe"><i class="fa fa-eye" aria-hidden="true"></i></button>
                  </div>
                  <div class="pwd-meter" id="pwd-meter" data-score="" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
                  <small class="pwd-meter-label" id="pwd-meter-label" aria-live="polite"></small>
                  <ul class="pwd-rules" id="pwd-rules">
                    <li data-rule="len">8 caractères minimum</li>
                    <li data-rule="lettre">Une lettre</li>
                    <li data-rule="chiffre">Un chiffre</li>
                    <li data-rule="maj">Une majuscule (conseillé)</li>
                    <li data-rule="symbole">Un symbole (conseillé)</li>
                  </ul>
                  <span class="field-error" id="reg-password-error"></span>
                </div>
                <div class="form-group">
                  <label for="reg-confirm">Confirmer le mot de passe</label>
                  <div class="pwd-wrap input-icon">
                    <i class="fa fa-check-square-o" aria-hidden="true"></i>
                    <input type="password" class="form-control" id="reg-confirm" data-mot-de-passe="1" name="confirmPassword" autocomplete="new-password" aria-describedby="reg-confirm-error">
                    <button type="button" class="pwd-toggle" aria-controls="reg-confirm" aria-pressed="false" aria-label="Afficher le mot de passe"><i class="fa fa-eye" aria-hidden="true"></i></button>
                  </div>
                  <span class="field-error" id="reg-confirm-error"></span>
                </div>
                <label class="auth-check" for="reg-cgu"><input type="checkbox" id="reg-cgu" name="cgu" aria-describedby="reg-cgu-error"> J’accepte les conditions d’utilisation et le traitement de mes données de santé par le laboratoire.</label>
                <span class="field-error" id="reg-cgu-error"></span>
                <div class="reg-actions">
                  <button type="button" class="btn auth-btn-sm auth-btn-outline" id="reg-back"><i class="fa fa-arrow-left" aria-hidden="true"></i> Retour</button>
                  <button type="submit" class="btn auth-btn" id="reg-submit">Créer mon compte</button>
                </div>
              </fieldset>
              <div class="form-ok" id="reg-ok" role="status" aria-live="polite"></div>
              <div class="form-err" id="reg-err" role="alert" aria-live="assertive"></div>
            </form>

            <div class="reg-success" id="reg-success" hidden>
              <span class="reg-success-icon"><i class="fa fa-check" aria-hidden="true"></i></span>
              <h3>Compte créé !</h3>
              <p>Bienvenue <strong id="reg-success-name"></strong>. Connectez-vous avec votre e-mail et votre mot de passe.</p>
              <button type="button" class="btn auth-btn" data-goto="login">Se connecter</button>
            </div>
          </section>
          <p class="auth-site-link"><a href="index.php?route=%2Faccueil"><i class="fa fa-globe" aria-hidden="true"></i> Découvrir le site LabConnect</a></p>
        </div>
      </div>
    </div>
  </section>
  </main>

  <!-- ========== FOOTER ========== -->
  <footer>
    <div class="container">
      <div class="row">

        <!-- Contact -->
        <div class="col-md-4 col-sm-4">
          <div class="footer-thumb">
            <img src="public/images/logo.png" class="footer-logo" alt="LabConnect">
            <h4 class="wow fadeInUp" data-wow-delay="0.4s">Contact</h4>
            <p>Réseau de laboratoires d’analyses médicales : rendez-vous et résultats en ligne.</p>
            <div class="contact-info">
              <p><i class="fa fa-phone" aria-hidden="true"></i> <a href="tel:+21671000000">+216 71 000 000</a></p>
              <p><i class="fa fa-envelope-o" aria-hidden="true"></i> <a href="mailto:contact@labconnect.tn">contact@labconnect.tn</a></p>
            </div>
          </div>
        </div>

        <!-- Horaires + réseaux sociaux -->
        <div class="col-md-4 col-sm-4">
          <div class="footer-thumb">
            <div class="opening-hours">
              <h4 class="wow fadeInUp" data-wow-delay="0.4s">Horaires</h4>
              <p>Lundi - Vendredi <span>7h00 - 18h00</span></p>
              <p>Samedi <span>7h00 - 13h00</span></p>
              <p>Dimanche <span>Fermé</span></p>
            </div>
            <ul class="social-icon">
              <li><a href="https://www.facebook.com/" target="_blank" rel="noopener noreferrer" class="fa fa-facebook-square" aria-label="Facebook" title="Facebook"></a></li>
              <li><a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" class="fa fa-instagram" aria-label="Instagram" title="Instagram"></a></li>
              <li><a href="https://www.linkedin.com/" target="_blank" rel="noopener noreferrer" class="fa fa-linkedin-square" aria-label="LinkedIn" title="LinkedIn"></a></li>
            </ul>
          </div>
        </div>

        <!-- Copyright + liens -->
        <div class="col-md-12 col-sm-12 border-top">
          <div class="row">
            <div class="col-md-4 col-sm-6">
              <div class="copyright-text">
                <p>Copyright &copy; 2026 LabConnect | Projet Web 2A – données fictives</p>
              </div>
            </div>
            <div class="col-md-6 col-sm-6">
              <div class="footer-link">
                <a href="index.php?route=%2Faccueil#team">Laboratoires</a>
                <a href="index.php?route=%2Faccueil#appointment">Rendez-vous</a>
                <a href="index.php?route=%2Fresultats%2F">Résultats</a>
                <a href="index.php?route=%2Fconseil">Conseils</a>
              </div>
            </div>
            <div class="col-md-2 col-sm-12 text-align-center">
              <div class="angle-up-btn">
                <a href="#top" class="smoothScroll wow fadeInUp" data-wow-delay="1.2s" aria-label="Retour en haut"><i class="fa fa-angle-up" aria-hidden="true"></i></a>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  </footer>

  <!-- ========== SCRIPTS ========== -->
  <script src="<?= asset('public/js/vendor/jquery.js') ?>"></script>
  <script src="<?= asset('public/js/vendor/bootstrap.min.js') ?>"></script>
  <script src="<?= asset('public/js/vendor/jquery.sticky.js') ?>"></script>
  <script src="<?= asset('public/js/vendor/wow.min.js') ?>"></script>
  <script src="<?= asset('public/js/vendor/owl.carousel.min.js') ?>"></script>
  <script src="<?= asset('public/js/front/validation.js') ?>"></script>
  <script src="<?= asset('public/js/front/custom.js') ?>"></script>
</body>
</html>
