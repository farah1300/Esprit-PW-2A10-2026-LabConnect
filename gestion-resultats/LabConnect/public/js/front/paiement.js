'use strict';

/* ============================================================
   LabConnect – Page de paiement d'un résultat (espace patient)
   Contrôle de saisie JavaScript (mêmes règles que Model/Paiements.php),
   puis envoi à l'API : POST /api/resultats/patient/{id}/paiement-demo
   Mode test : aucune donnée de carte n'est enregistrée.
   ============================================================ */
(() => {
  const base = '/api/resultats/patient';
  const id = Number(new URLSearchParams(location.search).get('id'));
  const pageResultat = () => routeUrl('/resultats/?ouvrir=' + id);

  function notice(message) {
    $('notice').textContent = message;
    $('notice').hidden = false;
  }

  const dateFr = (iso) => iso ? new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(iso.replace(' ', 'T'))) : '—';

  /* ---------- Règles (identiques au serveur) ---------- */
  const chiffres = (v) => v.replace(/[\s-]/g, '');
  const regles = {
    'carte-nom': (v) => /^[\p{L}' -]{2,60}$/u.test(v.trim()) ? '' : 'Saisissez le nom du titulaire (lettres uniquement).',
    'carte-numero': (v) => /^\d{16}$/.test(chiffres(v)) ? '' : 'Le numéro de carte doit contenir 16 chiffres.',
    'carte-exp': (v) => {
      const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(v.trim());
      if (!m) return 'Date d’expiration invalide : saisissez le mois et l’année, ex. 12/28.';
      const finMois = new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59, 59);
      return finMois >= new Date() ? '' : 'Cette carte est expirée.';
    },
    'carte-cvc': (v) => /^\d{3}$/.test(v.trim()) ? '' : 'Le code de sécurité (CVC) doit contenir 3 chiffres.'
  };

  function verifierChamp(champ) {
    const message = regles[champ]($(champ).value);
    $(champ + '-error').textContent = message;
    $(champ).classList.toggle('is-invalid', message !== '');
    $(champ).setAttribute('aria-invalid', String(message !== ''));
    return message === '';
  }

  /* ---------- Mise en forme pendant la saisie + carte visuelle ---------- */
  $('carte-numero').addEventListener('input', () => {
    const v = chiffres($('carte-numero').value).replace(/\D/g, '').slice(0, 16);
    $('carte-numero').value = v.replace(/(\d{4})(?=\d)/g, '$1 ');
    $('v-numero').textContent = (v + '•'.repeat(16 - v.length)).replace(/(.{4})(?=.)/g, '$1 ');
  });
  /* Expiration : accepte 12/28, 1228, 1/28, 5 28, 05/2028… et affiche toujours MM/AA */
  function formaterExpiration(brut) {
    const parties = brut.trim().split(/\s*[\/\-. ]\s*/).filter((p) => p !== '');
    let mois;
    let annee;
    if (parties.length >= 2) {
      mois = parties[0].replace(/\D/g, '').slice(0, 2);
      annee = parties[1].replace(/\D/g, '');
      if (mois.length === 1 && (annee !== '' || /[\/\-. ]$/.test(brut))) mois = '0' + mois;
    } else {
      const chiffres = brut.replace(/\D/g, '');
      mois = /^[2-9]/.test(chiffres) ? '0' + chiffres.slice(0, 1) : chiffres.slice(0, 2);
      annee = chiffres.slice(/^[2-9]/.test(chiffres) ? 1 : 2);
      if (/[\/\-. ]$/.test(brut) && mois.length === 1) mois = '0' + mois;
    }
    annee = annee.slice(0, 4); // 28 ou 2028 pendant la saisie ; réduit à 2 chiffres en quittant le champ
    if (mois.length < 2) return mois;
    return annee === '' && !/[\/\-. ]$/.test(brut) && brut.replace(/\D/g, '').length <= 2 ? mois : mois + '/' + annee;
  }
  $('carte-exp').addEventListener('input', (event) => {
    if (event.inputType === 'deleteContentBackward') { $('v-exp').textContent = $('carte-exp').value || 'MM/AA'; return; }
    const v = formaterExpiration($('carte-exp').value);
    $('carte-exp').value = v;
    $('v-exp').textContent = v || 'MM/AA';
  });
  $('carte-exp').addEventListener('blur', () => {
    const v = $('carte-exp').value.trim();
    const m = /^(\d{1,2})\s*[\/\-. ]?\s*(\d{2}|\d{4})$/.exec(v);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) $('carte-exp').value = m[1].padStart(2, '0') + '/' + m[2].slice(-2);
    $('v-exp').textContent = $('carte-exp').value || 'MM/AA';
  });
  $('carte-cvc').addEventListener('input', () => { $('carte-cvc').value = $('carte-cvc').value.replace(/\D/g, '').slice(0, 3); });
  $('carte-nom').addEventListener('input', () => { $('v-nom').textContent = $('carte-nom').value.trim().toUpperCase() || 'NOM PRÉNOM'; });
  for (const champ of Object.keys(regles)) {
    $(champ).addEventListener('blur', () => { if ($(champ).value !== '') verifierChamp(champ); });
  }

  /* Boutons « carte de test » : remplissent le formulaire */
  function remplir(numero) {
    const annee = String((new Date().getFullYear() + 3) % 100).padStart(2, '0');
    if ($('carte-nom').value.trim() === '') $('carte-nom').value = $('nav-user-name').textContent.trim() || 'Patient Démo';
    $('carte-numero').value = numero;
    $('carte-exp').value = '12/' + annee;
    $('carte-cvc').value = '123';
    for (const champ of Object.keys(regles)) $(champ).dispatchEvent(new Event('input'));
    for (const champ of Object.keys(regles)) verifierChamp(champ);
  }
  $('remplir-ok').addEventListener('click', () => remplir('4242424242424242'));
  $('remplir-ko').addEventListener('click', () => remplir('4000000000000002'));

  /* ---------- Envoi ---------- */
  $('pay-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const valides = Object.keys(regles).map(verifierChamp);
    if (valides.includes(false)) {
      $('pay-error').textContent = 'Corrigez les champs indiqués.';
      return;
    }
    action($('pay-submit'), $('pay-error'), async () => {
      $('pay-submit').classList.add('en-cours');
      try {
        await api(base + '/' + id + '/paiement-demo', 'POST', {
          nom: $('carte-nom').value.trim(), numero: chiffres($('carte-numero').value),
          expiration: $('carte-exp').value.trim(), cvc: $('carte-cvc').value.trim()
        });
      } finally {
        $('pay-submit').classList.remove('en-cours');
      }
      afficherSucces();
    });
  });

  function afficherSucces() {
    $('pay-form-zone').hidden = true;
    $('pay-succes').hidden = false;
    $('pay-recu').textContent = 'Reçu n° LC-' + String(id).padStart(5, '0') + ' · ' + $('pay-montant').textContent + ' · '
      + new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());
    $('voir-resultat').href = pageResultat();
    $('telecharger-pdf').href = routeUrl(base + '/' + id + '/pdf');
    $('pay-succes').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ---------- Chargement du résultat (uniquement s'il appartient au patient : contrôle serveur) ---------- */
  async function init() {
    if (!Number.isInteger(id) || id <= 0) throw new Error('Résultat introuvable.');
    const row = await api(base + '/' + id);
    $('pay-titre').textContent = row.titre;
    $('pay-analyse').textContent = row.analyse || '—';
    $('pay-medecin').textContent = row.medecin || '—';
    $('pay-date').textContent = dateFr(row.publishedAt);
    $('pay-montant').textContent = euros(row.montantCentimes);
    $('pay-montant-btn').textContent = euros(row.montantCentimes);
    $('pay-page').hidden = false;
    if (row.paiement === 'payé') {
      afficherSucces();
      $('succes-title').textContent = 'Ce résultat est déjà réglé';
    } else if (row.montantCentimes <= 0) {
      $('pay-form-zone').replaceChildren(element('h2', 'Paiement impossible'),
        element('p', 'Les frais de ce résultat ne sont pas encore définis : contactez le laboratoire.', 'form-error-line'));
    }
  }

  init().catch((error) => notice(error.message));
})();
