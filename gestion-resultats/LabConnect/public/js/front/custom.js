/* ============================================================
   LabConnect – Scripts du site patient
   ============================================================ */

(function ($) {
  'use strict';

  /* === Preloader === */
  $(function () {
    $('.preloader').fadeOut(1000);
  });

  /* === Navigation === */
  // Close the mobile menu after a link is clicked.
  $('.navbar-collapse a').on('click', function () {
    $('.navbar-collapse').collapse('hide');
  });

  /* === Smooth scroll (same-page anchors only) === */
  $('a.smoothScroll').on('click', function (event) {
    var href = $(this).attr('href');
    if (!href || href.charAt(0) !== '#') {
      return;
    }

    var $target = $(href);
    if (!$target.length) {
      return;
    }

    event.preventDefault();
    $('html, body').stop().animate({
      scrollTop: $target.offset().top - 49
    }, 1000);
  });

  /* === Hero carousel === */
  if ($('.owl-carousel').length) {
    $('.owl-carousel').owlCarousel({
      animateOut: 'fadeOut',
      items: 1,
      loop: true,
      autoplay: true,
      autoplayHoverPause: true,
      dots: true,
      nav: false
    });
  }

  /* === Scroll animations === */
  new WOW({ mobile: false }).init();

})(jQuery);


/* ============================================================
   Session & Auth UI (front-office)
   ============================================================ */

jQuery(function ($) {
  'use strict';

  var currentUser = null;
  var BACKOFFICE_URL = apiUrl('/admin/');

  /* Les routes du back passent par index.php?route=... (XAMPP, sans réécriture d'URL). */
  function apiUrl(path) {
    return 'index.php?route=' + encodeURIComponent(path);
  }

  /* Appel JSON. Pour POST/PUT/DELETE, le jeton CSRF est lu juste avant l'envoi. */
  function apiCall(path, method, body) {
    var d = $.Deferred();
    function relay(target) {
      return function () { target.apply(d, arguments); };
    }
    function send(token) {
      var options = { url: apiUrl(path), method: method, dataType: 'json' };
      if (method !== 'GET') {
        options.contentType = 'application/json';
        options.headers = { 'X-CSRF-Token': token };
        options.data = JSON.stringify(body || {});
      }
      $.ajax(options).done(relay(d.resolve)).fail(relay(d.reject));
    }
    if (method === 'GET') {
      send();
    } else {
      $.ajax({ url: apiUrl('/api/auth/me'), dataType: 'json' })
        .done(function (res) { send(res && res.csrf); })
        .fail(relay(d.reject));
    }
    return d.promise();
  }

  function applyAuthUI(user) {
    currentUser = user || null;

    if (currentUser) {
      $('#nav-auth-guest').hide();
      $('#nav-user-name').text(currentUser.name);
      $('#nav-auth-user').show();
      $('#nav-auth-logout').show();

      if (currentUser.role === 'admin') {
        $('#nav-auth-admin').show();
        $('#nav-auth-results').hide();
      } else {
        $('#nav-auth-admin').hide();
        $('#nav-auth-results').show();
      }

      // Formulaire de rendez-vous (View/FrontOffice/accueil.php)
      if ($('#appointment-form').length) {
        $('#appointment-auth-gate').hide();
        $('#appointment-form').show();
        $('#appointment-user-label').text(currentUser.name + ' (' + currentUser.email + ')');
        $('#appointment-user-bar').show();

        var $name = $('#name');
        var $email = $('#email');
        var $phone = $('#phone');
        if ($name.length && !$name.val()) $name.val(currentUser.name || '');
        if ($email.length && !$email.val()) $email.val(currentUser.email || '');
        if ($phone.length && !$phone.val() && currentUser.phone) $phone.val(currentUser.phone);
      }

      // Bandeau de session (View/FrontOffice/connexion.php)
      if ($('#already-logged-box').length) {
        $('#session-user-label').text('Connecté en tant que ' + currentUser.name);
        $('#session-user-email').text(currentUser.email + (currentUser.role === 'admin' ? ' (Administrateur)' : ' (Patient)'));
        if (currentUser.role === 'admin') {
          $('#session-admin-link').show();
          $('#session-results-link').hide();
        } else {
          $('#session-admin-link').hide();
          $('#session-results-link').show();
        }
        $('#already-logged-box').show();
      }
    } else {
      $('#nav-auth-guest').show();
      $('#nav-auth-user').hide();
      $('#nav-auth-admin').hide();
      $('#nav-auth-results').hide();
      $('#nav-auth-logout').hide();

      if ($('#appointment-form').length) {
        $('#appointment-form').hide();
        $('#appointment-user-bar').hide();
        $('#appointment-auth-gate').show();
      }

      if ($('#already-logged-box').length) {
        $('#already-logged-box').hide();
      }
    }
  }

  function loadSession() {
    apiCall('/api/auth/me', 'GET').done(function (res) {
      applyAuthUI(res && res.authenticated ? res.user : null);
    }).fail(function () {
      applyAuthUI(null);
    });
  }

  function performLogout(event) {
    if (event) event.preventDefault();
    apiCall('/api/auth/logout', 'POST').always(function () {
      applyAuthUI(null);
      if ($('#appointment-form').length) {
        $('#appointment-form')[0].reset();
      }
    });
  }

  $(document).on('click', '#front-logout-btn, #appointment-logout-link, #banner-logout-btn', performLogout);

  loadSession();


  var V = window.LCValidation;
  var R = V.regles;

  /* ============================================================
     Connexion & Inscription (View/FrontOffice/connexion.php)
     ============================================================ */
  /* Redirection après connexion : liste blanche (pas d'URL libre dans le paramètre). */
  var REDIRECTIONS = {
    resultats: apiUrl('/resultats/'),
    evolution: apiUrl('/resultats/evolution'),
    rdv: 'index.php?route=%2Faccueil#appointment'
  };
  var redirectParam = new URLSearchParams(window.location.search).get('redirect');

  /* Mémoriser l'e-mail (stockage local, facultatif) */
  function lireEmailMemorise() {
    try { return window.localStorage.getItem('lc_email') || ''; } catch (e) { return ''; }
  }
  function memoriserEmail(email) {
    try {
      if (email) window.localStorage.setItem('lc_email', email); else window.localStorage.removeItem('lc_email');
    } catch (e) { /* stockage indisponible : on ignore */ }
  }

  /* ---------- Onglets Connexion / Créer un compte ---------- */
  function afficherOnglet(nom) {
    var login = nom === 'login';
    $('#tab-login').attr({ 'aria-selected': String(login), tabindex: login ? 0 : -1 });
    $('#tab-register').attr({ 'aria-selected': String(!login), tabindex: login ? -1 : 0 });
    $('#panel-login').prop('hidden', !login);
    $('#panel-register').prop('hidden', login);
    $('.auth-tabs').toggleClass('is-register', !login);
    if (!login && !$('#reg-success').prop('hidden')) {
      $('#reg-success').prop('hidden', true);
      $('#register-form').show();
      $('.stepper, .stepper-bar').show();
    }
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search + (login ? '' : '#inscription'));
    }
  }
  if ($('.auth-tabs').length) {
    $('#tab-login').on('click', function () { afficherOnglet('login'); });
    $('#tab-register').on('click', function () { afficherOnglet('register'); });
    $('.auth-tabs [role="tab"]').on('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        var cible = this.id === 'tab-login' ? 'register' : 'login';
        afficherOnglet(cible);
        $('#tab-' + cible).focus();
      }
    });
    $(document).on('click', '[data-goto]', function () {
      afficherOnglet($(this).data('goto'));
      if ($(this).data('goto') === 'login') $('#login-password').focus();
    });
    afficherOnglet(window.location.hash === '#inscription' ? 'register' : 'login');
  }

  /* ---------- Connexion ---------- */
  var loginRules = {
    'login-email': R.email,
    'login-password': function (v) { return v === '' ? 'Le mot de passe est obligatoire.' : ''; }
  };
  var $loginForm = $('#login-form');
  if ($loginForm.length) {
    V.live(loginRules);
    var memorise = lireEmailMemorise();
    if (memorise) {
      $('#login-email').val(memorise);
      $('#remember').prop('checked', true);
    }
    $loginForm.on('submit', function (event) {
      event.preventDefault();
      $('#login-ok, #login-err').hide();
      if (!V.validate(loginRules)) return;

      var email = $('#login-email').val().trim();
      var password = $('#login-password').val();
      var $btn = $('#login-submit').prop('disabled', true);
      apiCall('/api/auth/login', 'POST', { email: email, password: password }).done(function (res) {
        memoriserEmail($('#remember').prop('checked') ? email : '');
        $('#login-ok').text('Connexion réussie, redirection...').slideDown();
        var admin = res && res.user && res.user.role === 'admin';
        window.location.href = admin ? BACKOFFICE_URL : (REDIRECTIONS[redirectParam] || REDIRECTIONS.resultats);
      }).fail(function (xhr) {
        var msg = (xhr.responseJSON && xhr.responseJSON.error) || 'Identifiants incorrects.';
        $('#login-err').text(msg).slideDown();
      }).always(function () {
        $btn.prop('disabled', false);
      });
    });
  }

  /* Message après une déconnexion automatique (inactivité) */
  if (/[?&]expire=1/.test(window.location.search) && $('#login-err').length) {
    $('#login-err').text('Votre session a expiré après 30 minutes d’inactivité. Reconnectez-vous.').show();
  }

  /* ---------- Inscription en 2 étapes ---------- */
  var etape1 = { 'reg-name': R.nom, 'reg-email': R.email, 'reg-phone': R.telephoneFacultatif };
  var etape2 = {
    'reg-password': R.motDePasse,
    'reg-confirm': function (v) {
      if (v === '') return 'Confirmez le mot de passe.';
      return v !== $('#reg-password').val() ? 'Les mots de passe ne correspondent pas.' : '';
    },
    'reg-cgu': function (coche) { return coche ? '' : 'Vous devez accepter les conditions d’utilisation.'; }
  };

  function allerEtape(n) {
    $('#reg-step-1').prop('hidden', n !== 1);
    $('#reg-step-2').prop('hidden', n !== 2);
    $('#step-ind-1').toggleClass('done', n === 2).toggleClass('active', n === 1).attr('aria-current', n === 1 ? 'step' : null);
    $('#step-ind-2').toggleClass('active', n === 2).attr('aria-current', n === 2 ? 'step' : null);
    $('#stepper-fill').toggleClass('half', n === 1).toggleClass('full', n === 2);
    $(n === 1 ? '#reg-name' : '#reg-password').trigger('focus');
  }

  var $regForm = $('#register-form');
  if ($regForm.length) {
    V.live(etape1);
    V.live(etape2);
    $('#stepper-fill').addClass('half');
    $('#reg-next').on('click', function () {
      if (V.validate(etape1)) allerEtape(2);
    });
    $('#reg-step-1 input').on('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('#reg-next').trigger('click'); }
    });
    $('#reg-back').on('click', function () { allerEtape(1); });
    $('#reg-next').on('click', function () { setTimeout(majForce, 0); });

    /* Force du mot de passe + liste des règles cochées en direct */
    var labels = ['Très faible', 'Faible', 'Moyen', 'Bon', 'Excellent'];
    var regles = {
      len: function (v) { return v.length >= 8; },
      lettre: function (v) { return /[A-Za-z]/.test(v); },
      chiffre: function (v) { return /\d/.test(v); },
      maj: function (v) { return /[A-Z]/.test(v); },
      symbole: function (v) { return /[^A-Za-z0-9\s]/.test(v); }
    };
    function majForce() {
      var v = $('#reg-password').val();
      var score = V.force(v);
      $('#pwd-meter').attr('data-score', v ? score : '');
      $('#pwd-meter-label').text(v ? 'Force : ' + labels[score] : '');
      $('#pwd-rules li').each(function () {
        $(this).toggleClass('ok', regles[$(this).data('rule')](v));
      });
    }
    /* Met à jour le message de confirmation sans déplacer le curseur */
    function verifierConfirmation() {
      var champ = document.getElementById('reg-confirm');
      if (champ.value !== '') V.setError(champ, etape2['reg-confirm'](champ.value) || '');
    }
    /* La force et la confirmation sont recalculées à chaque changement du mot de passe
       (saisie, collage, remplissage automatique du navigateur). */
    $('#reg-password').on('input change', function () {
      majForce();
      verifierConfirmation();
    });
    $('#reg-confirm').on('change', function () {
      verifierConfirmation();
    });

    $regForm.on('submit', function (event) {
      event.preventDefault();
      $('#reg-ok, #reg-err').hide();
      if (!V.validate(etape1)) { allerEtape(1); V.validate(etape1); return; }
      majForce();
      if (!V.validate(etape2)) return;

      var email = $('#reg-email').val().trim();
      var name = $('#reg-name').val().trim();
      var $btn = $('#reg-submit').prop('disabled', true);
      apiCall('/api/auth/register', 'POST', {
        name: name,
        email: email,
        phone: $('#reg-phone').val().trim(),
        password: $('#reg-password').val(),
        confirmPassword: $('#reg-confirm').val(),
        cgu: $('#reg-cgu').prop('checked')
      }).done(function () {
        $regForm[0].reset();
        V.reset($regForm[0]);
        $('#pwd-meter').attr('data-score', '');
        $('#pwd-meter-label').text('');
        $('#pwd-rules li').removeClass('ok');
        $('#reg-success-name').text(name);
        $regForm.hide();
        $('.stepper, .stepper-bar').hide();
        $('#reg-success').prop('hidden', false);
        $('#login-email').val(email);
        allerEtape(1);
      }).fail(function (xhr) {
        var errors = (xhr.responseJSON && xhr.responseJSON.errors) ||
          [(xhr.responseJSON && xhr.responseJSON.error) || 'Erreur lors de la création du compte.'];
        $('#reg-err').text(errors.join(' ')).slideDown();
      }).always(function () {
        $btn.prop('disabled', false);
      });
    });
  }

  /* Afficher / masquer un mot de passe */
  $(document).on('click', '.pwd-toggle', function () {
    var $input = $('#' + $(this).attr('aria-controls'));
    var visible = $input.attr('type') === 'text';
    $input.attr('type', visible ? 'password' : 'text');
    $(this).attr('aria-pressed', String(!visible))
      .attr('aria-label', visible ? 'Afficher le mot de passe' : 'Masquer le mot de passe')
      .find('.fa').toggleClass('fa-eye fa-eye-slash');
  });

  /* ============================================================
     Simulateur d'interprétation (détection des anomalies)
     Même règle que Resultats::etat()/niveau() côté serveur.
     ============================================================ */
  var PARAMETRES = {
    glycemie: { nom: 'Glycémie', unite: 'g/L', min: 0.70, max: 1.10, critMin: 0.40, critMax: 2.50 },
    hemoglobine: { nom: 'Hémoglobine', unite: 'g/dL', min: 12, max: 16, critMin: 7, critMax: 20 },
    cholesterol: { nom: 'Cholestérol total', unite: 'g/L', min: 1.20, max: 2.00, critMin: null, critMax: 3.00 },
    ldl: { nom: 'LDL', unite: 'g/L', min: 0, max: 1.30, critMin: null, critMax: 2.20 }
  };

  function nombreFr(x) {
    return String(Math.round(x * 100) / 100).replace('.', ',');
  }

  function classer(p, x) {
    var marge = (p.max - p.min) * 0.5;
    var critMin = p.critMin !== null ? p.critMin : p.min - marge;
    var critMax = p.critMax !== null ? p.critMax : p.max + marge;
    if (x < critMin) return { cle: 'critique', texte: 'Critique faible' };
    if (x > critMax) return { cle: 'critique', texte: 'Critique élevé' };
    if (x < p.min) return { cle: 'faible', texte: 'Faible' };
    if (x > p.max) return { cle: 'eleve', texte: 'Élevé' };
    return { cle: 'normal', texte: 'Normal' };
  }

  var interpretRules = {
    'int-param': R.choix('un paramètre'),
    'int-value': function (v) {
      if (v === '') return 'Saisissez une valeur.';
      if (!V.REGEX.decimal.test(v)) return 'Nombre positif attendu (ex : 1,05).';
      return '';
    }
  };
  var $interpret = $('#interpret-form');
  if ($interpret.length) {
    V.live(interpretRules);
    $interpret.on('submit', function (event) {
      event.preventDefault();
      if (!V.validate(interpretRules)) { $('#interpret-result').prop('hidden', true); return; }
      var p = PARAMETRES[$('#int-param').val()];
      var x = parseFloat($('#int-value').val().trim().replace(',', '.'));
      var c = classer(p, x);

      // Jauge : de 0 à 1,6 × borne critique haute
      var haut = (p.critMax !== null ? p.critMax : p.max * 1.5) * 1.15;
      var pct = function (v) { return Math.max(0, Math.min(100, v / haut * 100)); };
      $('#gauge-zone').css({ left: pct(p.min) + '%', width: (pct(p.max) - pct(p.min)) + '%' });
      $('#gauge-marker').css('left', pct(x) + '%').attr('data-level', c.cle);

      $('#interpret-badge').attr('class', 'lvl lvl-' + c.cle).text(c.texte);
      $('#interpret-title').text(p.nom + ' : ' + nombreFr(x) + ' ' + p.unite);
      $('#gauge-legend').text('Intervalle de référence : ' + nombreFr(p.min) + ' – ' + nombreFr(p.max) + ' ' + p.unite +
        (c.cle === 'normal' ? '. Valeur dans la norme.' :
          c.cle === 'critique' ? '. Valeur très éloignée de la norme : contactez rapidement votre médecin.' :
            '. Valeur hors de l’intervalle de référence.'));
      $('#interpret-result').prop('hidden', false);
    });
  }

  /* ============================================================
     Vérification d'un PDF (formulaire GET vers index.php?route=/verifier)
     ============================================================ */
  var verifyRules = {
    'verify-id': function (v) {
      if (v === '') return 'Saisissez le numéro du résultat.';
      return V.REGEX.entier.test(v) ? '' : 'Le numéro est un nombre entier positif.';
    },
    'verify-code': function (v) {
      if (v === '') return 'Saisissez le code d’authenticité.';
      var hex = v.toUpperCase().replace(/[\s-]/g, '');
      return V.REGEX.codeHex.test(hex) ? '' : 'Le code comporte 24 caractères (chiffres 0-9 et lettres A-F), ex : 1A2B-3C4D-…';
    }
  };
  var $verify = $('#verify-form');
  if ($verify.length) {
    V.live(verifyRules);
    $verify.on('submit', function (event) {
      if (!V.validate(verifyRules)) {
        event.preventDefault();
        return;
      }
      // Normalise le code au format XXXX-XXXX-… avant l'envoi
      var hex = $('#verify-code').val().toUpperCase().replace(/[\s-]/g, '');
      $('#verify-code').val(hex.match(/.{1,4}/g).join('-'));
    });
  }

  /* ============================================================
     Appointment form – POST /api/appointments
     ============================================================ */
  var $form = $('#appointment-form');
  if (!$form.length) {
    return;
  }

  var appointmentRules = {
    name: R.nom,
    email: R.email,
    date: R.dateRendezVous,
    labo: R.choix('un laboratoire'),
    exam: R.choix('un type d’examen'),
    phone: R.telephoneFacultatif,
    message: R.texteFacultatif(500)
  };
  V.live(appointmentRules);

  /* Compteur de caractères du message */
  $('#message').on('input', function () {
    var n = this.value.length;
    $('#message-count').text(n + ' / 500').toggleClass('over', n > 500);
  });

  /* Le bouton « Réserver » d'une carte laboratoire présélectionne ce laboratoire */
  $(document).on('click', '.btn-lab[data-labo]', function () {
    $('#labo').val($(this).data('labo'));
    V.setError(document.getElementById('labo'), '');
  });

  $form.on('submit', function (event) {
    event.preventDefault();
    $('#form-ok, #form-err').hide();
    if (!V.validate(appointmentRules)) return;

    var form = this;
    var $button = $('#cf-submit').prop('disabled', true);
    var data = {
      name: $('#name').val().trim(),
      email: $('#email').val().trim(),
      date: $('#date').val(),
      labo: $('#labo').val(),
      exam: $('#exam').val(),
      phone: $('#phone').val().trim(),
      domicile: $('#domicile').prop('checked'),
      message: $('#message').val().trim()
    };

    apiCall('/api/appointments', 'POST', data).done(function () {
      $('#form-ok').slideDown();
      form.reset();
      V.reset(form);
      $('#message-count').text('0 / 500');
      if (currentUser) {
        $('#name').val(currentUser.name || '');
        $('#email').val(currentUser.email || '');
        if (currentUser.phone) $('#phone').val(currentUser.phone);
      }
    }).fail(function (xhr) {
      if (xhr.status === 401) {
        applyAuthUI(null);
        return;
      }
      var errors = (xhr.responseJSON && xhr.responseJSON.errors) ||
        [(xhr.responseJSON && xhr.responseJSON.error) || 'Erreur serveur, veuillez réessayer.'];
      $('#form-err').text(errors.join(' ')).slideDown();
    }).always(function () {
      $button.prop('disabled', false);
    });
  });
});
