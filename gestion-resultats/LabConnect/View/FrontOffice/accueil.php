<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="LabConnect : prenez rendez-vous dans nos laboratoires d’analyses médicales et consultez vos résultats en ligne, avec détection des anomalies, historique et PDF sécurisé.">
  <meta name="author" content="LabConnect">
  <meta name="theme-color" content="#4A1E56">
  <title>Accueil – LabConnect</title>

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

  <!-- Keep the page usable if JavaScript is disabled -->
  <noscript><style>.preloader { display: none; }</style></noscript>
</head>
<body id="top" data-spy="scroll" data-target="#navbar-collapse" data-offset="50">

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
          <li><a href="#top" class="smoothScroll">Accueil</a></li>
          <li><a href="#about" class="smoothScroll">À propos</a></li>
          <li><a href="#service" class="smoothScroll">Services</a></li>
          <li><a href="#avance" class="smoothScroll">Innovations</a></li>
          <li><a href="#team" class="smoothScroll">Laboratoires</a></li>
          <li><a href="#google-map" class="smoothScroll">Contact</a></li>
          <li id="nav-auth-guest"><a href="index.php?route=%2Fconnexion"><i class="fa fa-sign-in" aria-hidden="true"></i> Connexion</a></li>
          <li id="nav-auth-user" class="js-hidden nav-user-item"><a href="#appointment" class="smoothScroll nav-user-label"><i class="fa fa-user-circle-o" aria-hidden="true"></i> <span id="nav-user-name"></span></a></li>
          <li id="nav-auth-results" class="js-hidden"><a href="index.php?route=%2Fresultats%2F"><i class="fa fa-file-text-o" aria-hidden="true"></i> Mes résultats</a></li>
          <li id="nav-auth-admin" class="js-hidden"><a href="index.php?route=%2Fadmin%2F"><i class="fa fa-tachometer" aria-hidden="true"></i> Backoffice</a></li>
          <li id="nav-auth-logout" class="js-hidden"><a href="#" id="front-logout-btn"><i class="fa fa-sign-out" aria-hidden="true"></i> Déconnexion</a></li>
          <li class="appointment-btn"><a href="#appointment" class="smoothScroll">Prendre rendez-vous</a></li>
        </ul>
      </div>
    </div>
  </nav>

  <main>
  <!-- ========== HERO / SLIDER ========== -->
  <section id="home" class="slider" aria-label="Présentation de LabConnect">
    <div class="container">
      <div class="row">
        <div class="owl-carousel owl-theme">

          <!-- Slide 1 -->
          <div class="item item-first">
            <div class="caption">
              <div class="col-md-offset-1 col-md-10">
                <h3>Laboratoires d’analyses médicales</h3>
                <h1>Des analyses fiables, près de chez vous</h1>
                <a href="#team" class="section-btn btn btn-default smoothScroll">Trouver un laboratoire</a>
              </div>
            </div>
          </div>

          <!-- Slide 2 -->
          <div class="item item-second">
            <div class="caption">
              <div class="col-md-offset-1 col-md-10">
                <h3>Rendez-vous en ligne en 1 minute</h3>
                <h2 class="hero-title">Votre rendez-vous en un clic</h2>
                <a href="#appointment" class="section-btn btn btn-default btn-gray smoothScroll">Prendre rendez-vous</a>
              </div>
            </div>
          </div>

          <!-- Slide 3 -->
          <div class="item item-third">
            <div class="caption">
              <div class="col-md-offset-1 col-md-10">
                <h3>Résultats intelligents et sécurisés</h3>
                <h2 class="hero-title">Vos résultats, compris et suivis</h2>
                <a href="#avance" class="section-btn btn btn-default btn-blue smoothScroll">Découvrir nos innovations</a>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  </section>

  <!-- ========== ABOUT ========== -->
  <section id="about">
    <div class="container">
      <div class="row">
        <div class="col-md-6 col-sm-6">
          <div class="about-info">
            <h2 class="wow fadeInUp" data-wow-delay="0.6s">Le laboratoire connecté à ses patients</h2>
            <div class="wow fadeInUp" data-wow-delay="0.8s">
              <p>LabConnect réunit un réseau de laboratoires d’analyses médicales et une plateforme en ligne. Le patient réserve son prélèvement, puis retrouve ses résultats validés par un biologiste dans un espace personnel protégé.</p>
              <p>Chaque résultat est interprété automatiquement par rapport aux valeurs de référence et comparé à vos analyses précédentes, pour un suivi clair et sans papier.</p>
            </div>
            <div class="objectifs wow fadeInUp" data-wow-delay="1s">
              <div class="objectif">
                <i class="fa fa-database" aria-hidden="true"></i>
                <div>
                  <h5>Un dossier unique</h5>
                  <p>Toutes vos analyses et leur historique au même endroit.</p>
                </div>
              </div>
              <div class="objectif">
                <i class="fa fa-bolt" aria-hidden="true"></i>
                <div>
                  <h5>Des résultats plus rapides</h5>
                  <p>Une notification dès que votre résultat est validé puis publié.</p>
                </div>
              </div>
              <div class="objectif">
                <i class="fa fa-shield" aria-hidden="true"></i>
                <div>
                  <h5>Des données protégées</h5>
                  <p>Accès par mot de passe chiffré, PDF signé et vérifiable.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="col-md-6 col-sm-6">
          <figure class="about-figure wow fadeInUp" data-wow-delay="0.8s">
            <img src="public/images/logo.png" class="img-responsive about-logo" alt="Logo LabConnect">
            <figcaption>LabConnect · Laboratoires d’analyses médicales</figcaption>
          </figure>
          <ul class="about-stats wow fadeInUp" data-wow-delay="1s">
            <li><strong>3</strong><span>laboratoires</span></li>
            <li><strong>6 j/7</strong><span>prélèvements</span></li>
            <li><strong>24 h</strong><span>délai moyen</span></li>
          </ul>
        </div>
      </div>
    </div>
  </section>

  <!-- ========== SERVICES ========== -->
  <section id="service">
    <div class="container">
      <div class="row">
        <div class="col-md-12 col-sm-12">
          <div class="section-title wow fadeInUp" data-wow-delay="0.1s">
            <h2>Nos services</h2>
            <p class="section-sub">Du rendez-vous au résultat, tout votre parcours en ligne</p>
          </div>
        </div>

        <!-- Service 1 -->
        <div class="col-md-4 col-sm-6">
          <div class="service-thumb wow fadeInUp" data-wow-delay="0.2s">
            <i class="fa fa-search" aria-hidden="true"></i>
            <h3 class="h4">Trouver un laboratoire</h3>
            <p>Consultez les adresses, les horaires et les coordonnées de nos laboratoires partenaires.</p>
          </div>
        </div>

        <!-- Service 2 -->
        <div class="col-md-4 col-sm-6">
          <div class="service-thumb wow fadeInUp" data-wow-delay="0.4s">
            <i class="fa fa-calendar-check-o" aria-hidden="true"></i>
            <h3 class="h4">Rendez-vous en ligne</h3>
            <p>Réservez votre prélèvement en choisissant le laboratoire, l’examen et la date qui vous conviennent.</p>
          </div>
        </div>

        <!-- Service 3 -->
        <div class="col-md-4 col-sm-6">
          <div class="service-thumb wow fadeInUp" data-wow-delay="0.6s">
            <i class="fa fa-file-text-o" aria-hidden="true"></i>
            <h3 class="h4">Résultats en ligne</h3>
            <p>Consultez vos résultats publiés et téléchargez votre compte rendu en PDF sécurisé.</p>
          </div>
        </div>

        <!-- Service 4 -->
        <div class="col-md-4 col-sm-6">
          <div class="service-thumb wow fadeInUp" data-wow-delay="0.2s">
            <i class="fa fa-bell-o" aria-hidden="true"></i>
            <h3 class="h4">Notifications</h3>
            <p>Soyez prévenu automatiquement à la validation puis à la publication de votre résultat.</p>
          </div>
        </div>

        <!-- Service 5 -->
        <div class="col-md-4 col-sm-6">
          <div class="service-thumb wow fadeInUp" data-wow-delay="0.4s">
            <i class="fa fa-home" aria-hidden="true"></i>
            <h3 class="h4">Prélèvement à domicile</h3>
            <p>Un technicien se déplace chez vous : cochez simplement l’option lors de la réservation.</p>
          </div>
        </div>

        <!-- Service 6 -->
        <div class="col-md-4 col-sm-6">
          <div class="service-thumb wow fadeInUp" data-wow-delay="0.6s">
            <i class="fa fa-credit-card" aria-hidden="true"></i>
            <h3 class="h4">Paiement en ligne</h3>
            <p>Réglez les frais de votre analyse depuis votre espace patient avant le téléchargement du PDF.</p>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ========== FONCTIONS AVANCÉES ========== -->
  <section id="avance">
    <div class="container">
      <div class="row">
        <div class="col-md-12 col-sm-12">
          <div class="section-title wow fadeInUp" data-wow-delay="0.1s">
            <h2>Nos fonctions avancées</h2>
            <p class="section-sub">Des résultats compris, comparés et sécurisés</p>
          </div>
        </div>

        <div class="col-md-4 col-sm-6">
          <article class="feature-card wow fadeInUp" data-wow-delay="0.2s">
            <span class="feature-icon"><i class="fa fa-exclamation-triangle" aria-hidden="true"></i></span>
            <h3>Détection des anomalies</h3>
            <p>Chaque valeur est classée automatiquement selon l’intervalle de référence.</p>
            <ul class="feature-tags" aria-label="Niveaux">
              <li class="lvl lvl-normal">Normal</li>
              <li class="lvl lvl-eleve">Élevé</li>
              <li class="lvl lvl-faible">Faible</li>
              <li class="lvl lvl-critique">Critique</li>
            </ul>
            <a href="#interpreter" class="feature-link smoothScroll">Essayer le simulateur <i class="fa fa-angle-right" aria-hidden="true"></i></a>
          </article>
        </div>

        <div class="col-md-4 col-sm-6">
          <article class="feature-card wow fadeInUp" data-wow-delay="0.4s">
            <span class="feature-icon"><i class="fa fa-line-chart" aria-hidden="true"></i></span>
            <h3>Comparaison historique</h3>
            <p>Votre résultat est comparé à la mesure précédente : écart, pourcentage et courbe sur plusieurs mois.</p>
            <a href="index.php?route=%2Fresultats%2Fevolution" class="feature-link">Voir mon évolution <i class="fa fa-angle-right" aria-hidden="true"></i></a>
          </article>
        </div>

        <div class="col-md-4 col-sm-6">
          <article class="feature-card wow fadeInUp" data-wow-delay="0.6s">
            <span class="feature-icon"><i class="fa fa-qrcode" aria-hidden="true"></i></span>
            <h3>Rapport PDF sécurisé</h3>
            <p>Données du patient, valeurs, signature du médecin, code d’authenticité et QR code vérifiable.</p>
            <a href="#verifier" class="feature-link smoothScroll">Vérifier un document <i class="fa fa-angle-right" aria-hidden="true"></i></a>
          </article>
        </div>

        <div class="col-md-4 col-sm-6">
          <article class="feature-card wow fadeInUp" data-wow-delay="0.2s">
            <span class="feature-icon"><i class="fa fa-bell" aria-hidden="true"></i></span>
            <h3>Notifications automatiques</h3>
            <p>Le patient est prévenu à la validation et à la publication, sans aucune donnée médicale dans le message.</p>
            <a href="index.php?route=%2Fresultats%2F" class="feature-link">Mes notifications <i class="fa fa-angle-right" aria-hidden="true"></i></a>
          </article>
        </div>

        <div class="col-md-4 col-sm-6">
          <article class="feature-card wow fadeInUp" data-wow-delay="0.4s">
            <span class="feature-icon"><i class="fa fa-history" aria-hidden="true"></i></span>
            <h3>Traçabilité des modifications</h3>
            <p>Qui a modifié un résultat, quand, et quelles valeurs ont changé : tout est enregistré dans un journal.</p>
            <span class="feature-link feature-link-muted"><i class="fa fa-lock" aria-hidden="true"></i> Réservé au laboratoire</span>
          </article>
        </div>

        <div class="col-md-4 col-sm-6">
          <article class="feature-card wow fadeInUp" data-wow-delay="0.6s">
            <span class="feature-icon"><i class="fa fa-magic" aria-hidden="true"></i></span>
            <h3>Analyse prédictive</h3>
            <p>Tendance à 90 jours calculée sur vos mesures et alerte précoce si une valeur risque de sortir de la norme.</p>
            <a href="index.php?route=%2Fresultats%2Fevolution" class="feature-link">Voir la tendance <i class="fa fa-angle-right" aria-hidden="true"></i></a>
          </article>
        </div>
      </div>
    </div>
  </section>

  <!-- ========== OUTILS : SIMULATEUR + VÉRIFICATION ========== -->
  <section id="outils">
    <div class="container">
      <div class="row">
        <!-- Simulateur d'interprétation -->
        <div class="col-md-7 col-sm-12" id="interpreter">
          <div class="tool-card wow fadeInUp" data-wow-delay="0.2s">
            <h2><i class="fa fa-flask" aria-hidden="true"></i> Interpréter une valeur</h2>
            <p class="tool-intro">Saisissez une valeur de votre bilan : elle est classée comme dans votre espace patient.</p>
            <form id="interpret-form" novalidate>
              <div class="row">
                <div class="col-sm-6 form-group">
                  <label for="int-param">Paramètre</label>
                  <select class="form-control" id="int-param" name="param" aria-describedby="int-param-error">
                    <option value="">Choisir un paramètre</option>
                    <option value="glycemie">Glycémie (g/L)</option>
                    <option value="hemoglobine">Hémoglobine (g/dL)</option>
                    <option value="cholesterol">Cholestérol total (g/L)</option>
                    <option value="ldl">LDL (g/L)</option>
                  </select>
                  <span class="field-error" id="int-param-error"></span>
                </div>
                <div class="col-sm-6 form-group">
                  <label for="int-value">Valeur mesurée</label>
                  <input type="text" inputmode="decimal" class="form-control" id="int-value" name="value" placeholder="ex : 1,05" autocomplete="off" aria-describedby="int-value-error">
                  <span class="field-error" id="int-value-error"></span>
                </div>
              </div>
              <button type="submit" class="btn auth-btn">Interpréter</button>
            </form>
            <div class="interpret-result" id="interpret-result" aria-live="polite" hidden>
              <div class="interpret-head">
                <span class="lvl" id="interpret-badge"></span>
                <strong id="interpret-title"></strong>
              </div>
              <div class="gauge" aria-hidden="true">
                <div class="gauge-zone" id="gauge-zone"></div>
                <div class="gauge-marker" id="gauge-marker"></div>
              </div>
              <p class="gauge-legend" id="gauge-legend"></p>
              <p class="tool-note"><i class="fa fa-info-circle" aria-hidden="true"></i> Résultat indicatif : seul votre médecin peut interpréter votre bilan.</p>
            </div>
          </div>
        </div>

        <!-- Vérification d'un PDF -->
        <div class="col-md-5 col-sm-12" id="verifier">
          <div class="tool-card wow fadeInUp" data-wow-delay="0.4s">
            <h2><i class="fa fa-qrcode" aria-hidden="true"></i> Vérifier un PDF</h2>
            <p class="tool-intro">Le numéro et le code figurent en bas de chaque compte rendu LabConnect, sous le QR code.</p>
            <form id="verify-form" method="get" action="index.php?route=%2Faccueil" novalidate>
              <input type="hidden" name="route" value="/verifier">
              <div class="form-group">
                <label for="verify-id">Numéro du résultat</label>
                <input type="text" inputmode="numeric" class="form-control" id="verify-id" name="id" placeholder="ex : 12" autocomplete="off" aria-describedby="verify-id-error">
                <span class="field-error" id="verify-id-error"></span>
              </div>
              <div class="form-group">
                <label for="verify-code">Code d’authenticité</label>
                <input type="text" class="form-control" id="verify-code" name="code" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" aria-describedby="verify-code-error">
                <span class="field-error" id="verify-code-error"></span>
              </div>
              <button type="submit" class="btn auth-btn">Vérifier le document</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ========== LABORATOIRES ========== -->
  <section id="team">
    <div class="container">
      <div class="row">
        <div class="col-md-12 col-sm-12">
          <div class="about-info">
            <h2 class="wow fadeInUp" data-wow-delay="0.1s">Nos laboratoires</h2>
          </div>
        </div>

        <!-- Laboratoire 1 -->
        <div class="col-md-4 col-sm-6">
          <div class="lab-thumb wow fadeInUp" data-wow-delay="0.2s">
            <img src="public/images/slider2.jpg" alt="Façade du laboratoire LabConnect Tunis Centre" loading="lazy">
            <div class="lab-info">
              <h3>LabConnect Tunis Centre</h3>
              <span class="lab-ville">Tunis</span>
              <ul>
                <li><i class="fa fa-map-marker" aria-hidden="true"></i> 12, avenue Habib Bourguiba</li>
                <li><i class="fa fa-phone" aria-hidden="true"></i> +216 71 000 001</li>
                <li><i class="fa fa-clock-o" aria-hidden="true"></i> Lun – Sam : 7h00 – 18h00</li>
              </ul>
              <a href="#appointment" class="btn-lab smoothScroll" data-labo="tunis-centre">Réserver</a>
            </div>
          </div>
        </div>

        <!-- Laboratoire 2 -->
        <div class="col-md-4 col-sm-6">
          <div class="lab-thumb wow fadeInUp" data-wow-delay="0.4s">
            <img src="public/images/news-image1.jpg" alt="Façade du laboratoire LabConnect Ariana" loading="lazy">
            <div class="lab-info">
              <h3>LabConnect Ariana</h3>
              <span class="lab-ville">Ariana</span>
              <ul>
                <li><i class="fa fa-map-marker" aria-hidden="true"></i> 5, rue de la Santé, Ariana Ville</li>
                <li><i class="fa fa-phone" aria-hidden="true"></i> +216 71 000 002</li>
                <li><i class="fa fa-clock-o" aria-hidden="true"></i> Lun – Sam : 7h30 – 17h30</li>
              </ul>
              <a href="#appointment" class="btn-lab smoothScroll" data-labo="ariana">Réserver</a>
            </div>
          </div>
        </div>

        <!-- Laboratoire 3 -->
        <div class="col-md-4 col-sm-6">
          <div class="lab-thumb wow fadeInUp" data-wow-delay="0.6s">
            <img src="public/images/news-image2.jpg" alt="Équipements d’analyse du laboratoire LabConnect Sousse" loading="lazy">
            <div class="lab-info">
              <h3>LabConnect Sousse</h3>
              <span class="lab-ville">Sousse</span>
              <ul>
                <li><i class="fa fa-map-marker" aria-hidden="true"></i> 30, boulevard du 14 Janvier</li>
                <li><i class="fa fa-phone" aria-hidden="true"></i> +216 73 000 003</li>
                <li><i class="fa fa-clock-o" aria-hidden="true"></i> Lun – Sam : 7h00 – 17h00</li>
              </ul>
              <a href="#appointment" class="btn-lab smoothScroll" data-labo="sousse">Réserver</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ========== COMMENT ÇA MARCHE ========== -->
  <section id="news">
    <div class="container">
      <div class="row">
        <div class="col-md-12 col-sm-12">
          <div class="section-title wow fadeInUp" data-wow-delay="0.1s">
            <h2>Comment ça marche ?</h2>
          </div>
        </div>

        <!-- Étape 1 -->
        <div class="col-md-4 col-sm-4">
          <div class="step-thumb wow fadeInUp" data-wow-delay="0.2s">
            <span class="step-num">1</span>
            <h3>Je crée mon compte</h3>
            <p>Inscrivez-vous en quelques secondes avec votre e-mail et un mot de passe sécurisé.</p>
          </div>
        </div>

        <!-- Étape 2 -->
        <div class="col-md-4 col-sm-4">
          <div class="step-thumb wow fadeInUp" data-wow-delay="0.4s">
            <span class="step-num">2</span>
            <h3>Je prends rendez-vous</h3>
            <p>Choisissez le laboratoire, l’examen et la date, au laboratoire ou à domicile.</p>
          </div>
        </div>

        <!-- Étape 3 -->
        <div class="col-md-4 col-sm-4">
          <div class="step-thumb wow fadeInUp" data-wow-delay="0.6s">
            <span class="step-num">3</span>
            <h3>Je consulte mes résultats</h3>
            <p>Recevez une notification, lisez l’interprétation de vos valeurs et téléchargez votre PDF.</p>
          </div>
        </div>

        <div class="col-md-12">
          <a href="index.php?route=%2Fconseil" class="section-btn btn btn-default wow fadeInUp" data-wow-delay="0.8s">Lire nos conseils</a>
        </div>
      </div>
    </div>
  </section>

  <!-- ========== PRENDRE RENDEZ-VOUS ========== -->
  <section id="appointment">
    <div class="container">
      <div class="row">
        <div class="col-md-6 col-sm-6">
          <img src="public/images/appointment-image.jpg" class="img-responsive appointment-illustration" alt="Calendrier de rendez-vous confirmé et prélèvement à domicile" loading="lazy">
        </div>
        <div class="col-md-6 col-sm-6">
          <!-- Gate shown when not authenticated -->
          <div id="appointment-auth-gate" class="appointment-auth-gate">
            <div class="section-title">
              <h2>Prendre rendez-vous</h2>
            </div>
            <h3><i class="fa fa-lock" aria-hidden="true"></i> Connexion requise pour prendre rendez-vous</h3>
            <p>Créez votre compte puis connectez-vous avec votre adresse e-mail et votre mot de passe pour accéder à la prise de rendez-vous.</p>
            <a href="index.php?route=%2Fconnexion" class="section-btn btn btn-default">Se connecter / Créer un compte</a>
          </div>

          <!-- Contrôle de saisie en JavaScript (js/custom.js) puis en PHP (app/Resultats.php) : pas de validation HTML5 -->
          <form id="appointment-form" method="post" action="#" novalidate class="js-hidden">
            <div class="section-title wow fadeInUp" data-wow-delay="0.4s">
              <h2>Prendre rendez-vous</h2>
            </div>
            <div class="js-hidden appointment-user-bar" id="appointment-user-bar">
              <span>Connecté : <strong id="appointment-user-label"></strong></span>
              <a href="#" id="appointment-logout-link">Déconnexion</a>
            </div>
            <div class="wow fadeInUp" data-wow-delay="0.8s">
              <div class="col-md-6 col-sm-6">
                <label for="name">Nom complet</label>
                <input type="text" class="form-control" id="name" name="name" placeholder="Votre nom et prénom" autocomplete="name" aria-describedby="name-error">
                <span class="field-error" id="name-error"></span>
              </div>
              <div class="col-md-6 col-sm-6">
                <label for="email">E-mail</label>
                <input type="text" inputmode="email" class="form-control" id="email" name="email" placeholder="nom@exemple.com" autocomplete="email" aria-describedby="email-error">
                <span class="field-error" id="email-error"></span>
              </div>
              <div class="col-md-6 col-sm-6">
                <label for="date">Date</label>
                <input type="date" id="date" name="date" class="form-control" aria-describedby="date-error">
                <span class="field-error" id="date-error"></span>
              </div>
              <div class="col-md-6 col-sm-6">
                <label for="labo">Laboratoire</label>
                <select class="form-control" id="labo" name="labo" aria-describedby="labo-error">
                  <option value="" selected>Choisir un laboratoire</option>
                  <option value="tunis-centre">LabConnect Tunis Centre</option>
                  <option value="ariana">LabConnect Ariana</option>
                  <option value="sousse">LabConnect Sousse</option>
                </select>
                <span class="field-error" id="labo-error"></span>
              </div>
              <div class="col-md-12 col-sm-12">
                <label for="exam">Type d’examen</label>
                <select class="form-control" id="exam" name="exam" aria-describedby="exam-error">
                  <option value="" selected>Choisir un examen</option>
                  <option value="bilan-sanguin">Bilan sanguin (NFS)</option>
                  <option value="glycemie">Glycémie à jeun</option>
                  <option value="bilan-lipidique">Bilan lipidique</option>
                  <option value="bilan-thyroidien">Bilan thyroïdien (TSH)</option>
                  <option value="bilan-hepatique">Bilan hépatique</option>
                </select>
                <span class="field-error" id="exam-error"></span>
                <label for="phone">Téléphone (facultatif)</label>
                <input type="tel" class="form-control" id="phone" name="phone" placeholder="ex : 22 123 456" autocomplete="tel" inputmode="tel" aria-describedby="phone-error">
                <span class="field-error" id="phone-error"></span>
                <label class="home-check" for="domicile">
                  <input type="checkbox" id="domicile" name="domicile"> Je souhaite un prélèvement à domicile
                </label>
                <label for="message">Message (facultatif) <small class="char-count" id="message-count">0 / 500</small></label>
                <textarea class="form-control" rows="4" id="message" name="message" placeholder="Précisions pour le laboratoire (traitement en cours, accès au domicile…)" aria-describedby="message-error"></textarea>
                <span class="field-error" id="message-error"></span>
                <p class="auth-hint">Les prélèvements ont lieu du lundi au samedi. Pensez à venir à jeun pour une glycémie ou un bilan lipidique.</p>
                <button type="submit" class="form-control" id="cf-submit">Confirmer le rendez-vous</button>
                <div class="form-ok" id="form-ok" role="status" aria-live="polite"><i class="fa fa-check-circle" aria-hidden="true"></i> Rendez-vous enregistré ! Il apparaît dans votre espace et le laboratoire vous attend.</div>
                <div class="form-err" id="form-err" role="alert" aria-live="assertive"></div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  </section>

  <!-- ========== GOOGLE MAP ========== -->
  <section id="google-map" aria-label="Localisation de LabConnect Tunis Centre">
    <iframe class="map-embed" src="https://www.google.com/maps?q=Avenue+Habib+Bourguiba,Tunis&amp;output=embed" width="100%" height="350" title="Carte : LabConnect Tunis Centre, avenue Habib Bourguiba" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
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

        <!-- Liens utiles -->
        <div class="col-md-4 col-sm-4">
          <div class="footer-thumb">
            <h4 class="wow fadeInUp" data-wow-delay="0.4s">Espace patient</h4>
            <ul class="odd-list">
              <li><a href="index.php?route=%2Fresultats%2F"><b>Mes résultats</b> · notifications et PDF</a></li>
              <li><a href="index.php?route=%2Fresultats%2Fevolution"><b>Évolution</b> · courbes et tendance</a></li>
              <li><a href="#verifier" class="smoothScroll"><b>Vérifier</b> · authenticité d’un PDF</a></li>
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
                <a href="#team" class="smoothScroll">Laboratoires</a>
                <a href="#appointment" class="smoothScroll">Rendez-vous</a>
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
