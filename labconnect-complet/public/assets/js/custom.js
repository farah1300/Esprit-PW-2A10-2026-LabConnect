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

  function applyAuthUI(user) {
    currentUser = user || null;

    if (currentUser) {
      $('#nav-auth-guest').hide();
      $('#nav-user-name').text(currentUser.name);
      $('#nav-auth-user').show();
      $('#nav-auth-logout').show();

      if (currentUser.role === 'admin') {
        $('#nav-auth-admin').show();
      } else {
        $('#nav-auth-admin').hide();
      }

      /* Utilisateur connecté : transformation de la navigation en Sidebar verticale à gauche */
      if (window.LCSidebar) {
        window.LCSidebar.mount(currentUser, { onLogout: performLogout });
        $.getJSON('/api/notifications').done(function (n) {
          if (n && typeof n.unreadCount === 'number') window.LCSidebar.setUnreadCount(n.unreadCount);
        });
        /* Même compteur de panier que sur les autres pages (lc.js) */
        $.getJSON('/api/panier').done(function (c) { window.LCSidebar.setCartCount(c.count); });
        /* Le menu réduit la largeur de la page : le carrousel recalcule la sienne */
        $('.owl-carousel').trigger('refresh.owl.carousel');
      }

      // Appointment form gating on index.html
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

      // Session banner on connexion.html
      if ($('#already-logged-box').length) {
        $('#session-user-label').text('Connecté en tant que ' + currentUser.name);
        $('#session-user-email').text(currentUser.email + (currentUser.role === 'admin' ? ' (Administrateur)' : ' (Patient)'));
        if (currentUser.role === 'admin') {
          $('#session-admin-link').show();
        } else {
          $('#session-admin-link').hide();
        }
        $('#already-logged-box').show();
      }
    } else {
      /* Visiteur non connecté : conserve la barre de navigation horizontale d'origine */
      if (window.LCSidebar) window.LCSidebar.remove();

      $('#nav-auth-guest').show();
      $('#nav-auth-user').hide();
      $('#nav-auth-admin').hide();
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
    $.getJSON('/api/auth/me').done(function (res) {
      applyAuthUI(res && res.authenticated ? res.user : null);
    }).fail(function () {
      applyAuthUI(null);
    });
  }

  function performLogout(event) {
    if (event) event.preventDefault();
    $.ajax({
      url: '/api/auth/logout',
      method: 'POST'
    }).always(function () {
      applyAuthUI(null);
      if ($('#appointment-form').length) {
        $('#appointment-form')[0].reset();
      }
    });
  }

  $(document).on('click', '#front-logout-btn, #appointment-logout-link, #banner-logout-btn', performLogout);

  loadSession();

  /* ============================================================
     Connexion & Inscription (front/connexion.html)
     ============================================================ */
  var $loginForm = $('#login-form');
  if ($loginForm.length) {
    $loginForm.on('submit', function (event) {
      event.preventDefault();
      $('#login-ok, #login-err').hide();

      var email = $('#login-email').val().trim();
      var password = $('#login-password').val();
      if (!email || !password) {
        $('#login-err').text('Veuillez saisir votre e-mail et votre mot de passe.').slideDown();
        return;
      }

      var $btn = $('#login-submit').prop('disabled', true);
      $.ajax({
        url: '/api/auth/login',
        method: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ email: email, password: password })
      }).done(function (res) {
        $('#login-ok').text('Connexion réussie, redirection...').slideDown();
        var nextUrl = LC.safeNext() || (res && res.redirect) || '/index.html#appointment';
        if (window.LCTransition) window.LCTransition.navigate(nextUrl);
        else window.location.href = nextUrl;
      }).fail(function (xhr) {
        var msg = (xhr.responseJSON && xhr.responseJSON.error) || 'Identifiants incorrects.';
        $('#login-err').text(msg).slideDown();
      }).always(function () {
        $btn.prop('disabled', false);
      });
    });
  }

  var $regForm = $('#register-form');
  if ($regForm.length) {
    $regForm.on('submit', function (event) {
      event.preventDefault();
      $('#reg-ok, #reg-err').hide();

      var name = $('#reg-name').val().trim();
      var email = $('#reg-email').val().trim();
      var phone = $('#reg-phone').val().trim();
      var password = $('#reg-password').val();
      var confirmPassword = $('#reg-confirm').val();

      if (name.length < 2) {
        $('#reg-err').text('Veuillez saisir votre nom complet (2 caractères minimum).').slideDown();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        $('#reg-err').text('Adresse e-mail invalide.').slideDown();
        return;
      }
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        $('#reg-err').text('Le mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.').slideDown();
        return;
      }
      if (password !== confirmPassword) {
        $('#reg-err').text('Les mots de passe ne correspondent pas.').slideDown();
        return;
      }

      var $btn = $('#reg-submit').prop('disabled', true);
      $.ajax({
        url: '/api/auth/register',
        method: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
          name: name,
          email: email,
          phone: phone,
          password: password,
          confirmPassword: confirmPassword
        })
      }).done(function () {
        $regForm[0].reset();
        $('#reg-ok').text('Compte créé avec succès ! Connectez-vous maintenant à gauche avec votre e-mail et votre mot de passe.').slideDown();
        $('#login-email').val(email);
        $('#login-password').val('').focus();
      }).fail(function (xhr) {
        var errors = (xhr.responseJSON && xhr.responseJSON.errors) ||
          [(xhr.responseJSON && xhr.responseJSON.error) || 'Erreur lors de la création du compte.'];
        $('#reg-err').text(errors.join(' ')).slideDown();
      }).always(function () {
        $btn.prop('disabled', false);
      });
    });
  }

  /* ============================================================
     Appointment form – POST /api/appointments (enregistré en base)
     ============================================================ */
  var $form = $('#appointment-form');
  if (!$form.length) {
    return;
  }

  var labsCache = [];
  var ordData = null;
  var ordName = '';

  function isSundayLocal(dateStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
    var d = new Date(dateStr + 'T12:00:00');
    return !isNaN(d) && d.getDay() === 0;
  }

  function todayIsoHome() {
    var today = new Date();
    var month = ('0' + (today.getMonth() + 1)).slice(-2);
    var day = ('0' + today.getDate()).slice(-2);
    return today.getFullYear() + '-' + month + '-' + day;
  }

  /* Set the date picker minimum to today (local time). */
  var dateInput = document.getElementById('date');
  if (dateInput) {
    dateInput.min = todayIsoHome();
  }

  function populateAnalysesForLab(labId) {
    var $exam = $('#exam').empty();
    var lab = labsCache.find(function (l) { return l.id === Number(labId); });
    if (!lab || !lab.analyses.length) {
      $exam.append('<option value="" selected disabled>Aucune analyse disponible</option>');
      $('#home-check-wrap').hide();
      return;
    }
    $exam.append('<option value="" selected disabled>Choisir un examen</option>');
    lab.analyses.forEach(function (a) {
      $exam.append($('<option>').val(a.id).text(a.name + ' (' + Number(a.price).toFixed(2) + ' DT)'));
    });
    if (lab.homeCollection) {
      $('#home-check-wrap').show();
    } else {
      $('#domicile').prop('checked', false);
      $('#home-check-wrap').hide();
    }
  }

  function loadSlotsForHome() {
    var labId = Number($('#labo').val() || 0);
    var date = $('#date').val();
    var $time = $('#time').empty();
    $('#form-err').hide();

    if (date && date < todayIsoHome()) {
      $('#date').val('');
      $time.append('<option value="" selected disabled>Date passée non autorisée</option>');
      $('#form-err').text('Impossible de sélectionner une date passée.').slideDown();
      return;
    }
    if (date && isSundayLocal(date)) {
      $('#date').val('');
      $time.append('<option value="" selected disabled>Non disponible le dimanche</option>');
      $('#form-err').text('Non disponible le dimanche. Veuillez sélectionner un jour du lundi au samedi.').slideDown();
      return;
    }
    if (!labId || !date) {
      $time.append('<option value="" selected disabled>Choisir laboratoire et date</option>');
      return;
    }
    $time.append('<option value="" selected disabled>Chargement…</option>');
    $.getJSON('/api/labs/' + labId + '/slots?date=' + encodeURIComponent(date)).done(function (res) {
      $time.empty();
      if (res && res.sunday) {
        $time.append('<option value="" selected disabled>Non disponible le dimanche</option>');
        $('#form-err').text('Non disponible le dimanche. Veuillez sélectionner un jour du lundi au samedi.').slideDown();
        return;
      }
      var free = (res && res.slots || []).filter(function (s) { return s.available; });
      if (!free.length) {
        $time.append('<option value="" selected disabled>Aucun créneau disponible ce jour</option>');
        return;
      }
      $time.append('<option value="" selected disabled>Choisir un créneau</option>');
      free.forEach(function (s) {
        $time.append($('<option>').val(s.time).text(s.time + ' (' + s.remaining + ' place' + (s.remaining > 1 ? 's' : '') + ')'));
      });
    }).fail(function () {
      $time.empty().append('<option value="" selected disabled>Erreur de chargement</option>');
    });
  }

  $.getJSON('/api/labs').done(function (res) {
    labsCache = (res && res.labs) || [];
    var $labo = $('#labo').empty();
    $labo.append('<option value="" selected disabled>Choisir un laboratoire</option>');
    labsCache.forEach(function (l) {
      $labo.append($('<option>').val(l.id).text(l.name + ' (' + l.city + ')'));
    });
  });

  $('#labo').on('change', function () {
    populateAnalysesForLab($(this).val());
    loadSlotsForHome();
  });
  $('#date').on('change', loadSlotsForHome);

  $('#ordonnance').on('change', function () {
    var file = this.files && this.files[0];
    ordData = null; ordName = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      $('#form-err').text("L'ordonnance dépasse 2 Mo.").slideDown();
      this.value = '';
      return;
    }
    var reader = new FileReader();
    reader.onload = function () { ordData = reader.result; ordName = file.name; };
    reader.readAsDataURL(file);
  });

  $form.on('submit', function (event) {
    event.preventDefault();

    var form = this;
    var $button = $('#cf-submit').prop('disabled', true);
    var fields = form.elements;

    $('#form-ok, #form-err').hide();

    var selectedDate = fields.namedItem('date').value;
    if (selectedDate && selectedDate < todayIsoHome()) {
      $('#form-err').text('Impossible de réserver dans le passé.').slideDown();
      $button.prop('disabled', false);
      return;
    }
    if (selectedDate && isSundayLocal(selectedDate)) {
      $('#form-err').text('Non disponible le dimanche. Veuillez sélectionner un jour du lundi au samedi.').slideDown();
      $button.prop('disabled', false);
      return;
    }

    var data = {
      name: fields.namedItem('name').value,
      email: fields.namedItem('email').value,
      date: selectedDate,
      time: fields.namedItem('time').value,
      labId: Number(fields.namedItem('labo').value),
      analyseIds: fields.namedItem('exam').value ? [Number(fields.namedItem('exam').value)] : [],
      phone: fields.namedItem('phone').value,
      domicile: fields.namedItem('domicile').checked,
      message: fields.namedItem('message').value,
      ordonnanceData: ordData || undefined,
      ordonnanceName: ordName || undefined
    };

    $.ajax({
      url: '/api/appointments',
      method: 'POST',
      contentType: 'application/json',
      data: JSON.stringify(data)
    }).done(function () {
      $('#form-ok').slideDown();
      form.reset();
      ordData = null; ordName = '';
      $('#time').empty().append('<option value="" selected disabled>Choisir laboratoire et date</option>');
      if (currentUser) {
        fields.namedItem('name').value = currentUser.name || '';
        fields.namedItem('email').value = currentUser.email || '';
        if (currentUser.phone) fields.namedItem('phone').value = currentUser.phone;
      }
    }).fail(function (xhr) {
      if (xhr.status === 401) {
        applyAuthUI(null);
        return;
      }
      var errors = (xhr.responseJSON && xhr.responseJSON.errors) ||
        [(xhr.responseJSON && xhr.responseJSON.error) || '[Erreur serveur, réessayez.]'];
      $('#form-err').text(errors.join(' ')).slideDown();
    }).always(function () {
      $button.prop('disabled', false);
    });
  });
});
