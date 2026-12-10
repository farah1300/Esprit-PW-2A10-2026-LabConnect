'use strict';

/* ============================================================
   LabConnect – Mon profil (espace patient)
   Read   : GET    /api/compte
   Update : PUT    /api/compte   et   POST /api/compte/mot-de-passe
   Delete : DELETE /api/compte   (refusé par le serveur si des résultats existent)
   Contrôle de saisie JS identique au PHP (Model/Utilisateurs.php revérifie tout).
   ============================================================ */
(() => {
  let compte = null;

  const regles = {
    'p-nom': (v) => {
      const t = v.trim().replace(/\s+/g, ' ');
      if (t === '') return 'Le nom est obligatoire.';
      if (t.length < 2 || t.length > 100) return 'Le nom doit contenir entre 2 et 100 caractères.';
      return /^[\p{L}' -]+$/u.test(t) ? '' : 'Le nom ne doit contenir que des lettres, espaces, apostrophes ou tirets.';
    },
    'p-email': (v) => (v.trim() === '' ? 'L’adresse e-mail est obligatoire.'
      : v.trim().length <= 150 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.trim()) ? '' : 'Adresse e-mail invalide (ex : nom@exemple.com).'),
    'p-telephone': (v) => {
      const t = v.replace(/[\s.-]/g, '');
      return t === '' || /^(?:(?:\+|00)216)?[2-9]\d{7}$/.test(t) ? '' : 'Numéro invalide : 8 chiffres, ex : 22 123 456 ou +216 22 123 456.';
    },
    'm-actuel': (v) => (v === '' ? 'Saisissez votre mot de passe actuel.' : ''),
    'm-nouveau': (v) => {
      if (v === '') return 'Saisissez le nouveau mot de passe.';
      if (/^\s|\s$/.test(v)) return 'Le mot de passe ne doit ni commencer ni finir par un espace.';
      if (v.length < 8 || v.length > 72) return 'Le mot de passe doit contenir entre 8 et 72 caractères.';
      if (!/[a-z]/i.test(v) || !/\d/.test(v)) return 'Le mot de passe doit contenir des lettres et des chiffres.';
      return v === $('m-actuel').value ? 'Choisissez un mot de passe différent de l’actuel.' : '';
    },
    'm-confirmation': (v) => (v !== $('m-nouveau').value ? 'Les mots de passe ne correspondent pas.' : ''),
    's-mdp': (v) => (v === '' ? 'Saisissez votre mot de passe pour confirmer.' : '')
  };

  function erreur(id, message) {
    $(id + '-error').textContent = message;
    $(id).classList.toggle('is-invalid', message !== '');
    $(id).setAttribute('aria-invalid', String(message !== ''));
  }
  const verifier = (id) => { const m = regles[id]($(id).value); erreur(id, m); return m === ''; };
  for (const id of Object.keys(regles)) {
    $(id).addEventListener('blur', () => { if ($(id).value !== '' || $(id).classList.contains('is-invalid')) verifier(id); });
    $(id).addEventListener('input', () => { if ($(id).classList.contains('is-invalid')) verifier(id); });
  }

  /* Force du nouveau mot de passe */
  $('m-nouveau').addEventListener('input', () => {
    const v = $('m-nouveau').value;
    let score = 0;
    if (v.length >= 8) score++;
    if (v.length >= 12) score++;
    if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
    if (/\d/.test(v) && /[^A-Za-z0-9\s]/.test(v)) score++;
    $('m-force').textContent = v ? 'Force : ' + ['Très faible', 'Faible', 'Moyen', 'Bon', 'Excellent'][score] : '';
    $('m-force').dataset.score = v ? String(score) : '';
    if ($('m-confirmation').value !== '') verifier('m-confirmation');
  });

  function afficher(c) {
    compte = c;
    $('pr-initiales').textContent = c.nom.split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase();
    $('pr-nom').textContent = c.nom;
    $('pr-email').textContent = c.email;
    $('pr-resultats').textContent = c.nbResultats;
    $('pr-role').textContent = c.roleLibelle;
    $('p-nom').value = c.nom;
    $('p-email').value = c.email;
    $('p-telephone').value = c.telephone || '';
    const bloque = c.nbResultats > 0;
    $('suppr-regle').textContent = bloque
      ? 'Votre compte contient ' + c.nbResultats + ' résultat(s) médical(aux) que le laboratoire doit conserver : il ne peut pas être supprimé en ligne. Contactez le laboratoire pour le faire désactiver.'
      : 'Votre compte ne contient aucun résultat : vous pouvez le supprimer. Vos notifications seront effacées.';
    for (const id of ['s-mdp', 's-ok', 'suppr-ok']) $(id).disabled = bloque;
    const nomBarre = $('nav-user-name');
    if (nomBarre) nomBarre.textContent = c.nom;
  }

  /* Update : informations */
  $('form-infos').addEventListener('submit', (e) => {
    e.preventDefault();
    if (['p-nom', 'p-email', 'p-telephone'].map(verifier).includes(false)) { $('infos-error').textContent = 'Corrigez les champs indiqués.'; return; }
    action($('infos-ok'), $('infos-error'), async () => {
      afficher(await api('/api/compte', 'PUT', { nom: $('p-nom').value.trim(), email: $('p-email').value.trim(), telephone: $('p-telephone').value.trim() }));
      $('notice').textContent = 'Vos informations ont été mises à jour.';
      $('notice').hidden = false;
    });
  });

  /* Update : mot de passe */
  $('form-mdp').addEventListener('submit', (e) => {
    e.preventDefault();
    if (['m-actuel', 'm-nouveau', 'm-confirmation'].map(verifier).includes(false)) { $('mdp-error').textContent = 'Corrigez les champs indiqués.'; return; }
    action($('mdp-ok'), $('mdp-error'), async () => {
      await api('/api/compte/mot-de-passe', 'POST', { actuel: $('m-actuel').value, nouveau: $('m-nouveau').value, confirmation: $('m-confirmation').value });
      $('form-mdp').reset();
      $('m-force').textContent = '';
      $('notice').textContent = 'Mot de passe changé. Vos autres sessions ont été déconnectées.';
      $('notice').hidden = false;
    });
  });

  /* Delete */
  $('form-suppr').addEventListener('submit', (e) => {
    e.preventDefault();
    const okMdp = verifier('s-mdp');
    const coche = $('s-ok').checked;
    $('s-ok-error').textContent = coche ? '' : 'Cochez la case pour confirmer.';
    if (!okMdp || !coche) return;
    action($('suppr-ok'), $('suppr-error'), async () => {
      await api('/api/compte', 'DELETE', { motDePasse: $('s-mdp').value });
      location.assign(routeUrl('/connexion'));
    });
  });

  api('/api/compte').then(afficher).catch((e) => { $('notice').textContent = e.message; $('notice').hidden = false; });
})();
