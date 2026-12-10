<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Conseils LabConnect : comment bien préparer sa prise de sang (jeûne, eau, médicaments) et comprendre ses résultats.">
  <meta name="author" content="LabConnect">
  <meta name="theme-color" content="#4A1E56">
  <title>Bien préparer sa prise de sang – LabConnect</title>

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
<body id="top">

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
          <li id="nav-auth-guest"><a href="index.php?route=%2Fconnexion"><i class="fa fa-sign-in" aria-hidden="true"></i> Connexion</a></li>
          <li id="nav-auth-user" class="js-hidden nav-user-item"><a href="index.php?route=%2Faccueil#appointment" class="nav-user-label"><i class="fa fa-user-circle-o" aria-hidden="true"></i> <span id="nav-user-name"></span></a></li>
          <li id="nav-auth-results" class="js-hidden"><a href="index.php?route=%2Fresultats%2F"><i class="fa fa-file-text-o" aria-hidden="true"></i> Mes résultats</a></li>
          <li id="nav-auth-admin" class="js-hidden"><a href="index.php?route=%2Fadmin%2F"><i class="fa fa-tachometer" aria-hidden="true"></i> Backoffice</a></li>
          <li id="nav-auth-logout" class="js-hidden"><a href="#" id="front-logout-btn"><i class="fa fa-sign-out" aria-hidden="true"></i> Déconnexion</a></li>
          <li class="appointment-btn"><a href="index.php?route=%2Faccueil#appointment">Prendre rendez-vous</a></li>
        </ul>
      </div>
    </div>
  </nav>

  <!-- ========== ARTICLE / CONSEIL ========== -->
  <main>
  <section id="news-detail">
    <div class="container">
      <div class="row">
        <div class="col-md-8 col-sm-7">
          <article class="news-detail-thumb">
            <figure class="news-image">
              <img src="public/images/news-image3.jpg" class="img-responsive" alt="Horloge, verre d’eau et assiette barrée : venir à jeun en s’hydratant">
              <figcaption>Venir à jeun, mais bien hydraté : la règle d’or avant une prise de sang.</figcaption>
            </figure>

            <p class="article-meta"><i class="fa fa-calendar" aria-hidden="true"></i> <time datetime="2026-12-01">1er décembre 2026</time> · <i class="fa fa-clock-o" aria-hidden="true"></i> 4 min de lecture</p>
            <h1 class="article-title">Bien préparer sa prise de sang : le guide LabConnect</h1>
            <p>Un résultat d’analyse fiable commence avant même le prélèvement. Le repas de la veille, un effort physique intense ou certains médicaments peuvent modifier vos valeurs et fausser leur interprétation. Voici les bons réflexes à adopter.</p>

            <h2 id="jeun">Faut-il venir à jeun ?</h2>
            <p>Pour certains examens, oui : la <strong>glycémie</strong> et le <strong>bilan lipidique</strong> (cholestérol, triglycérides) se mesurent après un jeûne. Pour une numération sanguine simple, ce n’est généralement pas nécessaire. Dans le doute, venez à jeun le matin.</p>

            <table class="table conseil-table">
              <caption>Durée de jeûne conseillée selon l’examen</caption>
              <thead>
                <tr><th scope="col">Examen</th><th scope="col">Jeûne</th><th scope="col">Remarque</th></tr>
              </thead>
              <tbody>
                <tr><td>Glycémie à jeun</td><td>8 à 12 h</td><td>Eau autorisée</td></tr>
                <tr><td>Bilan lipidique</td><td>12 h</td><td>Repas léger la veille</td></tr>
                <tr><td>Bilan sanguin (NFS)</td><td>Non obligatoire</td><td>Évitez un repas copieux</td></tr>
                <tr><td>Bilan thyroïdien (TSH)</td><td>Non obligatoire</td><td>Prélèvement le matin conseillé</td></tr>
              </tbody>
            </table>

            <blockquote>Jeûner ne veut pas dire ne pas boire : un verre d’eau facilite le prélèvement et n’influence pas vos résultats.</blockquote>

            <h2 id="checklist">La check-list de la veille</h2>
            <ul>
              <li>Prendre un dîner léger et éviter l’alcool 24 h avant.</li>
              <li>Éviter le sport intense la veille et le matin du prélèvement.</li>
              <li>Signaler au laboratoire vos traitements en cours (sans les arrêter sans avis médical).</li>
              <li>Préparer votre ordonnance et votre pièce d’identité.</li>
            </ul>

            <h2 id="resultats">Après le prélèvement : lire ses résultats</h2>
            <p>Dans votre espace LabConnect, chaque valeur est comparée à son intervalle de référence et marquée <span class="lvl lvl-normal">Normal</span> <span class="lvl lvl-eleve">Élevé</span> <span class="lvl lvl-faible">Faible</span>. La page « Évolution » compare vos mesures dans le temps. Une valeur hors norme n’est pas forcément un problème : votre médecin l’interprète selon votre situation.</p>

            <h2 id="faq">Questions fréquentes</h2>
            <details class="faq">
              <summary>Puis-je prendre un café le matin ?</summary>
              <p>Non si l’examen demande d’être à jeun : le café, même sans sucre, peut modifier la glycémie. Seule l’eau est autorisée.</p>
            </details>
            <details class="faq">
              <summary>En combien de temps aurai-je mes résultats ?</summary>
              <p>La plupart des bilans courants sont publiés sous 24 h. Vous recevez une notification dès la validation puis la publication.</p>
            </details>
            <details class="faq">
              <summary>Comment savoir si mon compte rendu PDF est authentique ?</summary>
              <p>Scannez le QR code du PDF ou saisissez son numéro et son code sur la <a href="index.php?route=%2Faccueil#verifier">page de vérification</a>.</p>
            </details>

            <!-- Partage social -->
            <div class="news-social-share">
              <h2 class="h4">Partager cet article</h2>
              <a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Flabconnect.tn%2Fconseil.html" target="_blank" rel="noopener noreferrer" class="btn btn-primary" aria-label="Partager sur Facebook"><i class="fa fa-facebook" aria-hidden="true"></i> Facebook</a>
              <a href="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Flabconnect.tn%2Fconseil.html" target="_blank" rel="noopener noreferrer" class="btn btn-success" aria-label="Partager sur LinkedIn"><i class="fa fa-linkedin" aria-hidden="true"></i> LinkedIn</a>
              <a href="mailto:?subject=Bien%20pr%C3%A9parer%20sa%20prise%20de%20sang&amp;body=Conseils%20LabConnect" class="btn btn-danger" aria-label="Partager par e-mail"><i class="fa fa-envelope-o" aria-hidden="true"></i> E-mail</a>
            </div>
          </article>
        </div>

        <!-- Sidebar -->
        <aside class="col-md-4 col-sm-5">
          <div class="news-sidebar">
            <div class="news-author">
              <h2 class="h4">À propos</h2>
              <p>Les conseils LabConnect sont rédigés pour aider les patients à préparer leurs analyses et à mieux comprendre leurs résultats. Ils ne remplacent pas l’avis de votre médecin.</p>
            </div>

            <nav class="news-categories" aria-label="Sommaire de l’article">
              <h2 class="h4">Sommaire</h2>
              <ul>
                <li><a href="#jeun"><i class="fa fa-angle-right" aria-hidden="true"></i> Faut-il venir à jeun ?</a></li>
                <li><a href="#checklist"><i class="fa fa-angle-right" aria-hidden="true"></i> La check-list de la veille</a></li>
                <li><a href="#resultats"><i class="fa fa-angle-right" aria-hidden="true"></i> Lire ses résultats</a></li>
                <li><a href="#faq"><i class="fa fa-angle-right" aria-hidden="true"></i> Questions fréquentes</a></li>
              </ul>
            </nav>

            <div class="news-tags">
              <h2 class="h4">Mots-clés</h2>
              <ul>
                <li><a href="#jeun">Jeûne</a></li>
                <li><a href="#checklist">Prise de sang</a></li>
                <li><a href="#resultats">Résultats</a></li>
                <li><a href="index.php?route=%2Faccueil#appointment">Rendez-vous</a></li>
              </ul>
            </div>

            <div class="sidebar-cta">
              <h2 class="h4">Prêt pour votre bilan ?</h2>
              <p>Réservez votre prélèvement en ligne, au laboratoire ou à domicile.</p>
              <a href="index.php?route=%2Faccueil#appointment" class="section-btn btn btn-default">Prendre rendez-vous</a>
            </div>
          </div>
        </aside>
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
