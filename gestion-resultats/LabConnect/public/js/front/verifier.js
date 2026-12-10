/* Contrôle de saisie de la page de vérification (pas de validation HTML5). */
(function () {
  'use strict';
  var form = document.getElementById('verif-form');
  if (!form) return;

  var regles = {
    'v-id': function (v) {
      if (v === '') return 'Saisissez le numéro du résultat.';
      return /^[1-9]\d{0,9}$/.test(v) ? '' : 'Le numéro est un nombre entier positif.';
    },
    'v-code': function (v) {
      if (v === '') return 'Saisissez le code d’authenticité.';
      return /^[0-9A-F]{24}$/.test(v.toUpperCase().replace(/[\s-]/g, '')) ? ''
        : 'Le code comporte 24 caractères (0-9, A-F), ex : 1A2B-3C4D-…';
    }
  };

  function verifier(id) {
    var input = document.getElementById(id);
    var message = regles[id](input.value.trim());
    document.getElementById(id + '-error').textContent = message;
    input.classList.toggle('is-invalid', message !== '');
    if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    return message === '';
  }

  Object.keys(regles).forEach(function (id) {
    document.getElementById(id).addEventListener('blur', function () { verifier(id); });
  });

  form.addEventListener('submit', function (event) {
    var ok = Object.keys(regles).map(verifier).every(Boolean);
    if (!ok) {
      event.preventDefault();
      form.querySelector('.is-invalid').focus();
      return;
    }
    var code = document.getElementById('v-code');
    code.value = code.value.toUpperCase().replace(/[\s-]/g, '').match(/.{1,4}/g).join('-');
  });
})();
