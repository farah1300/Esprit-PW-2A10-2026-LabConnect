/* LabConnect – connexion administrateur */
(function () {
  'use strict';
  var form = document.getElementById('f'), err = document.getElementById('err'), btn = document.getElementById('go');
  function show(msg) { err.textContent = msg; err.hidden = !msg; }
  form.addEventListener('submit', function (event) {
    event.preventDefault(); show('');
    var email = document.getElementById('u').value.trim(), password = document.getElementById('p').value;
    if (!email || !password) return show('Veuillez saisir votre identifiant et votre mot de passe.');
    btn.disabled = true;
    fetch('/api/admin/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, password: password }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) { if (res.ok) location.href = '/admin/'; else { show(res.d.error || 'Identifiants incorrects.'); btn.disabled = false; } })
      .catch(function () { show('Impossible de contacter le serveur.'); btn.disabled = false; });
  });
})();
