/* ============================================================
   LabConnect – Contrôle de saisie côté client (JavaScript natif)
   ------------------------------------------------------------
   Aucune validation HTML5 n'est utilisée (pas de required, pattern,
   min, maxlength, type="email") : tous les formulaires portent
   novalidate et sont contrôlés ici, puis de nouveau en PHP.
   ============================================================ */

var LCValidation = (function () {
  'use strict';

  var REGEX = {
    nom: /^[A-Za-zÀ-ÖØ-öø-ÿ' -]{2,100}$/,
    email: /^[^\s@]{1,64}@[^\s@]+\.[A-Za-z]{2,}$/,
    // Numéro tunisien : 8 chiffres, indicatif +216 / 00216 facultatif, espaces autorisés
    telephone: /^(?:(?:\+|00)216)?[2-9]\d{7}$/,
    entier: /^[1-9]\d{0,9}$/,
    decimal: /^\d{1,4}(?:[.,]\d{1,3})?$/,
    codeHex: /^[0-9A-F]{24}$/
  };

  /** Affiche (ou efface si message vide) l'erreur sous un champ. */
  function setError(input, message) {
    if (!input) return;
    var errorBox = document.getElementById(input.id + '-error');
    if (message) {
      input.classList.add('is-invalid');
      input.classList.remove('is-valid');
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
      if (input.value !== '') input.classList.add('is-valid');
    }
    if (errorBox) errorBox.textContent = message || '';
  }

  /**
   * Valide un formulaire à partir d'un dictionnaire { idDuChamp: fonction(valeur) -> message|'' }.
   * Retourne true si tout est correct ; sinon place le focus sur le premier champ invalide.
   */
  /** Valeur d'un champ : case cochée, mot de passe tel quel (jamais rogné : un espace en compte), sinon texte sans espaces aux bords. */
  function valeur(input) {
    if (input.type === 'checkbox') return input.checked;
    return input.type === 'password' || input.dataset.motDePasse === '1' ? input.value : input.value.trim();
  }

  function validate(rules) {
    var firstInvalid = null;
    Object.keys(rules).forEach(function (id) {
      var input = document.getElementById(id);
      if (!input) return;
      var value = valeur(input);
      var message = rules[id](value, input) || '';
      setError(input, message);
      if (message && !firstInvalid) firstInvalid = input;
    });
    if (firstInvalid) firstInvalid.focus();
    return firstInvalid === null;
  }

  /** Revalide un champ dès que l'utilisateur le corrige (événements input / change / blur). */
  function live(rules) {
    Object.keys(rules).forEach(function (id) {
      var input = document.getElementById(id);
      if (!input) return;
      var handler = function () {
        if (input.classList.contains('is-invalid') || input.value.trim() !== '') {
          setError(input, rules[id](valeur(input), input) || '');
        }
      };
      input.addEventListener('blur', handler);
      input.addEventListener(input.tagName === 'SELECT' ? 'change' : 'input', function () {
        if (input.classList.contains('is-invalid')) handler();
      });
    });
  }

  function reset(form) {
    Array.prototype.forEach.call(form.querySelectorAll('.is-invalid, .is-valid'), function (el) {
      setError(el, '');
      el.classList.remove('is-valid');
    });
  }

  /* ---------- Règles réutilisables ---------- */
  function nom(v) {
    if (v === '') return 'Le nom est obligatoire.';
    if (v.length < 2) return 'Le nom doit contenir au moins 2 caractères.';
    if (v.length > 100) return 'Le nom est limité à 100 caractères.';
    if (!REGEX.nom.test(v)) return 'Utilisez uniquement des lettres, espaces, apostrophes ou tirets.';
    return '';
  }

  function email(v) {
    if (v === '') return 'L’adresse e-mail est obligatoire.';
    if (v.length > 150 || !REGEX.email.test(v)) return 'Adresse e-mail invalide (ex : nom@exemple.com).';
    return '';
  }

  function telephoneFacultatif(v) {
    if (v === '') return '';
    if (!REGEX.telephone.test(v.replace(/[\s.-]/g, ''))) return 'Numéro invalide : 8 chiffres, ex : 22 123 456 ou +216 22 123 456.';
    return '';
  }

  function motDePasse(v) {
    if (v === '') return 'Le mot de passe est obligatoire.';
    if (/^\s|\s$/.test(v)) return 'Le mot de passe ne doit ni commencer ni finir par un espace.';
    if (v.length < 8 || v.length > 72) return 'Entre 8 et 72 caractères.';
    if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return 'Le mot de passe doit contenir des lettres et des chiffres.';
    return '';
  }

  function choix(libelle) {
    return function (v) { return v === '' ? 'Veuillez choisir ' + libelle + '.' : ''; };
  }

  /** Date de rendez-vous : aujourd'hui ou plus tard, au plus 6 mois, pas le dimanche. */
  function dateRendezVous(v) {
    if (v === '') return 'Choisissez une date.';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return 'Date invalide.';
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (d.getMonth() !== Number(m[2]) - 1) return 'Date invalide.';
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var max = new Date(today); max.setMonth(max.getMonth() + 6);
    if (d < today) return 'La date ne peut pas être dans le passé.';
    if (d > max) return 'Les rendez-vous sont ouverts sur 6 mois maximum.';
    if (d.getDay() === 0) return 'Les laboratoires sont fermés le dimanche.';
    return '';
  }

  function texteFacultatif(max) {
    return function (v) { return v.length > max ? 'Limité à ' + max + ' caractères (' + v.length + ' saisis).' : ''; };
  }

  /** Force d'un mot de passe : 0 à 4. */
  function force(v) {
    var score = 0;
    if (v.length >= 8) score++;
    if (v.length >= 12) score++;
    if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
    if (/\d/.test(v) && /[^A-Za-z0-9\s]/.test(v)) score++;
    return score;
  }

  return {
    REGEX: REGEX, setError: setError, validate: validate, live: live, reset: reset, force: force,
    regles: {
      nom: nom, email: email, telephoneFacultatif: telephoneFacultatif, motDePasse: motDePasse,
      choix: choix, dateRendezVous: dateRendezVous, texteFacultatif: texteFacultatif
    }
  };
})();
