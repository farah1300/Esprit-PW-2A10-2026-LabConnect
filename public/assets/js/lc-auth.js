/* LabConnect – Connexion & inscription patient */
(function () {
  'use strict';
  var $ = LC.$;

  function msg(id, text) { var e = $(id); e.textContent = text || ''; e.classList.toggle('show', !!text); }
  function redirectAfter(res) {
    var url = LC.safeNext() || (res && res.redirect) || 'compte.html';
    if (window.LCTransition) window.LCTransition.navigate(url);
    else location.href = url;
  }

  function login(email, password) {
    return LC.api('/api/auth/login', { method: 'POST', body: { email: email, password: password } });
  }

  if ($('#login-form')) $('#login-form').addEventListener('submit', function (e) {
    e.preventDefault(); msg('#login-ok'); msg('#login-err');
    var email = $('#login-email').value.trim(), pwd = $('#login-password').value;
    if (!email || !pwd) return msg('#login-err', 'Veuillez saisir votre e-mail et votre mot de passe.');
    var btn = $('#login-submit'); btn.disabled = true;
    login(email, pwd).then(function (res) { msg('#login-ok', 'Connexion réussie, redirection…'); redirectAfter(res); })
      .catch(function (err) { msg('#login-err', err.message); btn.disabled = false; });
  });

  if ($('#register-form')) $('#register-form').addEventListener('submit', function (e) {
    e.preventDefault(); msg('#reg-ok'); msg('#reg-err');
    var name = $('#reg-name').value.trim(), email = $('#reg-email').value.trim(), phone = $('#reg-phone').value.trim();
    var pwd = $('#reg-password').value, conf = $('#reg-confirm').value;
    if (name.length < 2) return msg('#reg-err', 'Veuillez saisir votre nom complet (2 caractères minimum).');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return msg('#reg-err', 'Adresse e-mail invalide.');
    if (phone && !/^[0-9+\s().-]{6,20}$/.test(phone)) return msg('#reg-err', 'Numéro de téléphone invalide.');
    if (pwd.length < 8 || !/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) return msg('#reg-err', 'Le mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.');
    if (pwd !== conf) return msg('#reg-err', 'Les mots de passe ne correspondent pas.');
    var btn = $('#reg-submit'); btn.disabled = true;
    LC.api('/api/auth/register', { method: 'POST', body: { name: name, email: email, phone: phone, password: pwd, confirmPassword: conf } })
      .then(function () { msg('#reg-ok', 'Compte créé ! Connexion en cours…'); return login(email, pwd); })
      .then(redirectAfter)
      .catch(function (err) { msg('#reg-err', err.message); btn.disabled = false; });
  });

  document.addEventListener('lc:ready', function () {
    if (!$('#already-logged-box')) return;
    LC.me().then(function (u) {
      if (!u) return;
      $('#session-user-label').textContent = 'Connecté en tant que ' + u.name;
      $('#session-user-email').textContent = u.email + (u.role === 'admin' ? ' (Administrateur)' : ' (Patient)');
      $('#session-admin-link').hidden = u.role !== 'admin';
      $('#already-logged-box').classList.add('show');
    });
    if ($('#banner-logout-btn')) $('#banner-logout-btn').addEventListener('click', function () { LC.logout(); });
  });

  /* ---------- Mot de passe oublié ---------- */
  if ($('#forgot-form')) $('#forgot-form').addEventListener('submit', function (e) {
    e.preventDefault(); msg('#fg-ok'); msg('#fg-err');
    var email = $('#fg-email').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return msg('#fg-err', 'Adresse e-mail invalide.');
    var btn = $('#fg-submit'); btn.disabled = true;
    LC.api('/api/auth/forgot-password', { method: 'POST', body: { email: email } })
      .then(function (d) { msg('#fg-ok', d.message); })
      .catch(function (err) { msg('#fg-err', err.message); })
      .then(function () { setTimeout(function () { btn.disabled = false; }, 4000); });
  });

  /* ---------- Réinitialisation (lien reçu par e-mail) ---------- */
  if ($('#reset-form')) {
    var token = new URLSearchParams(location.search).get('token') || '';
    if (!/^[a-f0-9]{64}$/.test(token)) { msg('#rs-err', 'Lien invalide ou incomplet. Refaites une demande de réinitialisation.'); $('#rs-submit').disabled = true; }
    $('#reset-form').addEventListener('submit', function (e) {
      e.preventDefault(); msg('#rs-ok'); msg('#rs-err');
      var pwd = $('#rs-pass').value;
      if (pwd.length < 8 || !/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) return msg('#rs-err', 'Le mot de passe doit contenir au moins 8 caractères, avec des lettres et des chiffres.');
      if (pwd !== $('#rs-conf').value) return msg('#rs-err', 'Les mots de passe ne correspondent pas.');
      var btn = $('#rs-submit'); btn.disabled = true;
      LC.api('/api/auth/reset-password', { method: 'POST', body: { token: token, password: pwd, confirmPassword: $('#rs-conf').value } })
        .then(function (d) {
          msg('#rs-ok', d.message + ' Redirection…');
          setTimeout(function () {
            if (window.LCTransition) window.LCTransition.navigate('connexion.html');
            else location.href = 'connexion.html';
          }, 1800);
        })
        .catch(function (err) { msg('#rs-err', err.message); btn.disabled = false; });
    });
  }
})();
