'use strict';

/* ============================================================
   Back Office – Gestion des utilisateurs (CRUD)
   Create : POST /api/admin/utilisateurs        Read : GET  /api/admin/utilisateurs(/{id})
   Update : PUT  /api/admin/utilisateurs/{id}   Delete : DELETE /api/admin/utilisateurs/{id}
   Contrôle de saisie en JavaScript (mêmes règles que Model/Utilisateurs.php, qui revérifie tout).
   ============================================================ */
const UT = { liste: [], moi: 0, edition: null, suppression: null };
const ADMIN_API = '/api/admin/utilisateurs';

/* ---------- Règles de saisie (identiques au serveur) ---------- */
const REGLES = {
  'f-nom': (v) => {
    const t = v.trim().replace(/\s+/g, ' ');
    if (t === '') return 'Le nom est obligatoire.';
    if (t.length < 2 || t.length > 100) return 'Le nom doit contenir entre 2 et 100 caractères.';
    return /^[\p{L}' -]+$/u.test(t) ? '' : 'Le nom ne doit contenir que des lettres, espaces, apostrophes ou tirets.';
  },
  'f-email': (v) => {
    const t = v.trim();
    if (t === '') return 'L’adresse e-mail est obligatoire.';
    return t.length <= 150 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(t) ? '' : 'Adresse e-mail invalide (ex : nom@exemple.com).';
  },
  'f-identifiant': (v) => (v.trim() === '' || /^[a-z0-9._-]{3,30}$/.test(v.trim().toLowerCase()) ? '' : 'Identifiant : 3 à 30 caractères (lettres minuscules, chiffres, point, tiret, souligné).'),
  'f-telephone': (v) => {
    const t = v.replace(/[\s.-]/g, '');
    return t === '' || /^(?:(?:\+|00)216)?[2-9]\d{7}$/.test(t) ? '' : 'Numéro invalide : 8 chiffres, ex : 22 123 456 ou +216 22 123 456.';
  },
  'f-role': (v) => (v === 'user' || v === 'admin' ? '' : 'Choisissez un rôle.'),
  'f-mdp': (v) => {
    if (v === '') return UT.edition ? '' : 'Le mot de passe est obligatoire.';
    if (/^\s|\s$/.test(v)) return 'Le mot de passe ne doit ni commencer ni finir par un espace.';
    if (v.length < 8 || v.length > 72) return 'Le mot de passe doit contenir entre 8 et 72 caractères.';
    return /[a-z]/i.test(v) && /\d/.test(v) ? '' : 'Le mot de passe doit contenir des lettres et des chiffres.';
  },
  'f-confirmation': (v) => (v !== $('f-mdp').value ? 'Les mots de passe ne correspondent pas.' : '')
};

function erreurChamp(id, message) {
  $(id + '-error').textContent = message;
  $(id).classList.toggle('is-invalid', message !== '');
  $(id).setAttribute('aria-invalid', String(message !== ''));
}
function verifier(id) {
  const message = REGLES[id]($(id).value);
  erreurChamp(id, message);
  return message === '';
}
for (const id of Object.keys(REGLES)) {
  $(id).addEventListener('blur', () => { if ($(id).value !== '' || $(id).classList.contains('is-invalid')) verifier(id); });
  $(id).addEventListener('input', () => { if ($(id).classList.contains('is-invalid')) verifier(id); });
}
$('f-mdp').addEventListener('input', () => { if ($('f-confirmation').value !== '') verifier('f-confirmation'); });

/* ---------- Liste (Read) ---------- */
async function charger() {
  const p = new URLSearchParams();
  for (const [cle, id] of [['q', 'u-q'], ['role', 'u-role'], ['etat', 'u-etat']]) if ($(id).value.trim()) p.set(cle, $(id).value.trim());
  const data = await api(ADMIN_API + (p.toString() ? '?' + p.toString() : ''));
  UT.liste = data.utilisateurs;
  UT.moi = data.moi;
  afficher();
}

function afficher() {
  const l = UT.liste;
  $('u-total').textContent = l.length;
  $('u-patients').textContent = l.filter((u) => u.role === 'user').length;
  $('u-admins').textContent = l.filter((u) => u.role === 'admin').length;
  $('u-inactifs').textContent = l.filter((u) => !u.actif).length;
  $('u-vide').hidden = l.length !== 0;
  $('u-liste').replaceChildren(...l.map((u) => {
    const tr = element('tr');
    if (!u.actif) tr.classList.add('u-inactif');
    const nom = element('td');
    const bloc = element('div', undefined, 'cell-main u-cell');
    const av = element('span', BO.initiales(u.nom), 'av');
    const txt = element('div');
    txt.append(element('strong', u.nom + (u.id === UT.moi ? ' (vous)' : '')), element('small', u.identifiant ? '@' + u.identifiant : 'N° ' + u.id));
    bloc.append(av, txt);
    nom.append(bloc);
    const contact = element('td');
    const c = element('div', undefined, 'cell-main');
    c.append(element('span', u.email), element('small', u.telephone || '—'));
    contact.append(c);
    const role = element('td');
    role.append(element('span', u.roleLibelle, 'badge ' + (u.role === 'admin' ? 'info' : 'neutre')));
    const etat = element('td');
    etat.append(element('span', u.actif ? 'Actif' : 'Désactivé', 'badge ' + (u.actif ? 'confirme' : 'critique')));
    const actions = element('td');
    const zone = element('div', undefined, 'row-actions');
    zone.append(button('Voir', () => fiche(u.id), 'btn secondary sm'), button('Modifier', () => ouvrirFormulaire(u), 'btn secondary sm'));
    const suppr = button('Supprimer', () => ouvrirSuppression(u), 'btn danger sm');
    if (u.id === UT.moi) { suppr.disabled = true; suppr.title = 'Vous ne pouvez pas supprimer votre propre compte.'; }
    zone.append(suppr);
    actions.append(zone);
    tr.append(nom, contact, role, element('td', String(u.nbResultats)), etat, actions);
    return tr;
  }));
}

$('u-filtres').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('u-q').value.trim();
  const message = q.length > 100 ? 'La recherche est limitée à 100 caractères.' : /[<>{}]/.test(q) ? 'Caractères non autorisés : < > { }.' : '';
  $('u-q-error').textContent = message;
  $('u-q').classList.toggle('is-invalid', message !== '');
  if (!message) charger().catch((err) => BO.toast(err.message, 'erreur'));
});
$('u-role').addEventListener('change', () => charger().catch((err) => BO.toast(err.message, 'erreur')));
$('u-etat').addEventListener('change', () => charger().catch((err) => BO.toast(err.message, 'erreur')));

/* ---------- Fiche (Read détail) ---------- */
async function fiche(id) {
  const u = await api(ADMIN_API + '/' + id);
  $('u-fiche-titre').textContent = u.nom;
  const dl = element('dl', undefined, 'u-fiche');
  for (const [k, v] of [['Rôle', u.roleLibelle], ['État', u.actif ? 'Actif' : 'Désactivé'], ['E-mail', u.email], ['Identifiant', u.identifiant || '—'],
    ['Téléphone', u.telephone || '—'], ['Résultats médicaux', String(u.nbResultats)]]) dl.append(element('dt', k), element('dd', v));
  const corps = [dl];
  if (u.resultats.length) {
    corps.push(element('h3', 'Derniers résultats'));
    const ul = element('ul', undefined, 'u-resultats');
    for (const r of u.resultats) {
      const li = element('li');
      const a = element('a', '#' + r.id + ' · ' + r.titre);
      a.href = routeUrl('/admin/resultats?ouvrir=' + r.id);
      li.append(a, element('span', libelle[r.statut] || r.statut, 'badge neutre'));
      ul.append(li);
    }
    corps.push(ul);
  }
  const actions = element('div', undefined, 'row-actions');
  actions.append(button('Modifier', () => { $('u-fiche').close(); ouvrirFormulaire(u); }, 'btn sm'));
  corps.push(actions);
  $('u-fiche-corps').replaceChildren(...corps);
  $('u-fiche').showModal();
}

/* ---------- Formulaire (Create / Update) ---------- */
function ouvrirFormulaire(u = null) {
  UT.edition = u;
  $('u-form').reset();
  for (const id of Object.keys(REGLES)) erreurChamp(id, '');
  $('u-form-error').textContent = '';
  $('u-form-titre').textContent = u ? 'Modifier « ' + u.nom + ' »' : 'Nouvel utilisateur';
  $('u-mdp-legende').textContent = u ? 'Réinitialiser le mot de passe (facultatif)' : 'Mot de passe';
  $('u-actif-zone').hidden = !u;
  if (u) {
    $('f-nom').value = u.nom;
    $('f-email').value = u.email;
    $('f-identifiant').value = u.identifiant || '';
    $('f-telephone').value = u.telephone || '';
    $('f-role').value = u.role;
    $('f-actif').checked = u.actif;
    const soiMeme = u.id === UT.moi;
    $('f-role').disabled = soiMeme;
    $('f-actif').disabled = soiMeme;
    if (soiMeme) $('f-role-error').textContent = '';
  } else {
    $('f-role').disabled = false;
    $('f-actif').disabled = false;
    $('f-role').value = 'user';
  }
  $('u-dialog').showModal();
  $('f-nom').focus();
}

$('u-ajouter').addEventListener('click', () => ouvrirFormulaire(null));

$('u-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const valides = Object.keys(REGLES).map(verifier);
  if (valides.includes(false)) {
    $('u-form-error').textContent = 'Corrigez les champs indiqués.';
    document.querySelector('#u-form .is-invalid')?.focus();
    return;
  }
  const corps = {
    nom: $('f-nom').value.trim(), email: $('f-email').value.trim(), identifiant: $('f-identifiant').value.trim(),
    telephone: $('f-telephone').value.trim(), role: $('f-role').value, motDePasse: $('f-mdp').value, confirmation: $('f-confirmation').value
  };
  if (UT.edition) corps.actif = $('f-actif').checked;
  action($('u-enregistrer'), $('u-form-error'), async () => {
    if (UT.edition) await api(ADMIN_API + '/' + UT.edition.id, 'PUT', corps);
    else await api(ADMIN_API, 'POST', corps);
    $('u-dialog').close();
    BO.toast(UT.edition ? 'Compte modifié.' : 'Compte créé : l’utilisateur peut se connecter.');
    await charger();
  });
});

/* ---------- Suppression (Delete) ---------- */
function ouvrirSuppression(u) {
  UT.suppression = u;
  $('u-suppr-error').textContent = '';
  $('u-suppr-texte').textContent = u.nbResultats
    ? '« ' + u.nom + ' » possède ' + u.nbResultats + ' résultat(s) médical(aux) : le serveur refusera la suppression. Désactivez plutôt le compte (bouton Modifier).'
    : 'Supprimer définitivement le compte « ' + u.nom + ' » (' + u.email + ') ? Cette action est irréversible.';
  $('u-suppr-ok').disabled = false;
  $('u-suppr').showModal();
}
$('u-suppr-ok').addEventListener('click', () => action($('u-suppr-ok'), $('u-suppr-error'), async () => {
  await api(ADMIN_API + '/' + UT.suppression.id, 'DELETE');
  $('u-suppr').close();
  BO.toast('Compte supprimé.');
  await charger();
}));

/* ---------- Divers ---------- */
document.querySelectorAll('[data-fermer]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$('u-export').addEventListener('click', () => {
  const lignes = [['N°', 'Nom', 'E-mail', 'Identifiant', 'Téléphone', 'Rôle', 'État', 'Résultats']];
  for (const u of UT.liste) lignes.push([u.id, u.nom, u.email, u.identifiant || '', u.telephone, u.roleLibelle, u.actif ? 'Actif' : 'Désactivé', u.nbResultats]);
  BO.csv('LabConnect-utilisateurs.csv', lignes);
});

BO.session.then(charger).catch((e) => BO.toast(e.message, 'erreur'));
