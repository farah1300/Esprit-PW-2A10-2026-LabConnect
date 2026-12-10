'use strict';

/* ============================================================
   Back Office – Gestion des résultats
   CRUD, valeurs mesurées, validation / publication, valeur critique,
   traçabilité, + onglets de statut, filtres, tri, pagination,
   actions groupées, export CSV, statistiques du résultat, relance de paiement.
   ============================================================ */
const base = '/api/resultats/admin';
const PAR_PAGE = 10;
let refs;
let editing = null;
const vue = { rows: [], statut: 'tous', paiement: '', alerte: '', medecin: '', tri: 'id', sens: -1, page: 1, selection: new Set() };

/* ---------- Références (patients, analyses, médecins) ---------- */
function options(select, rows, value, label, placeholder) {
  select.replaceChildren(new Option(placeholder, ''), ...rows.map((row) => new Option(label(row), value(row))));
}

function setAnalyses(selected) {
  const patient = refs.patients.find((user) => String(user.id) === $('patientId').value);
  const analyses = patient ? refs.analyses.filter((row) => Number(row.userId) === Number(patient.id)) : [];
  options($('analyseId'), analyses, (row) => row.id, (row) => row.exam + ' · ' + row.date.split('-').reverse().join('/'),
    analyses.length ? 'Sélectionner' : 'Aucune analyse pour ce patient');
  if (selected) $('analyseId').value = selected;
}

async function loadReferences() {
  refs = await api(base + '/references');
  const selected = $('analysis-patient').value;
  options($('analysis-patient'), refs.patients, (user) => user.id, (user) => user.name + ' · ' + user.email, 'Sélectionner');
  if (selected) $('analysis-patient').value = selected;
  const medecinFiltre = $('f-medecin').value;
  options($('f-medecin'), refs.medecins, (m) => m.nom, (m) => m.nom, 'Tous les médecins');
  $('f-medecin').value = medecinFiltre;
  $('doctors').replaceChildren(...refs.medecins.map((row) => {
    const li = element('li');
    li.append(element('span', row.nom), element('small', ' · ' + row.specialite, 'muted'));
    return li;
  }));
  if (!refs.medecins.length) $('doctors').append(element('li', 'Aucun médecin enregistré.'));
}

/* ---------- Éditeur : valeurs mesurées ---------- */
const champsValeur = [
  ['parametre', 'Paramètre'], ['valeur', 'Valeur'], ['unite', 'Unité'], ['refMin', 'Réf. min'], ['refMax', 'Réf. max'],
  ['critiqueMin', 'Critique <'], ['critiqueMax', 'Critique >']
];

/* Modèles de bilans : paramètres, unités, références et seuils usuels (l'admin ne saisit que les valeurs). */
const MODELES = {
  sanguin: { nom: 'Bilan sanguin', montant: 20, cle: /sanguin|nfs/i, valeurs: [
    { parametre: 'Hémoglobine', unite: 'g/dL', refMin: 12, refMax: 16, critiqueMin: 7, critiqueMax: 20 },
    { parametre: 'Leucocytes', unite: 'G/L', refMin: 4, refMax: 10, critiqueMin: 1, critiqueMax: 30 },
    { parametre: 'Plaquettes', unite: 'G/L', refMin: 150, refMax: 400, critiqueMin: 50, critiqueMax: 1000 },
    { parametre: 'Glycémie', unite: 'g/L', refMin: 0.7, refMax: 1.1, critiqueMin: 0.4, critiqueMax: 2.5 }] },
  glycemie: { nom: 'Glycémie à jeun', montant: 8, cle: /glyc/i, valeurs: [
    { parametre: 'Glycémie', unite: 'g/L', refMin: 0.7, refMax: 1.1, critiqueMin: 0.4, critiqueMax: 2.5 }] },
  lipidique: { nom: 'Bilan lipidique', montant: 15, cle: /lipid|cholest/i, valeurs: [
    { parametre: 'Cholestérol total', unite: 'g/L', refMin: 1.2, refMax: 2, critiqueMax: 3 },
    { parametre: 'LDL', unite: 'g/L', refMin: 0, refMax: 1.3, critiqueMax: 2.2 },
    { parametre: 'HDL', unite: 'g/L', refMin: 0.4, refMax: 0.9 },
    { parametre: 'Triglycérides', unite: 'g/L', refMin: 0.35, refMax: 1.5, critiqueMax: 5 }] },
  thyroidien: { nom: 'Bilan thyroïdien', montant: 18, cle: /thyro|tsh/i, valeurs: [
    { parametre: 'TSH', unite: 'mUI/L', refMin: 0.4, refMax: 4, critiqueMax: 50 }] },
  hepatique: { nom: 'Bilan hépatique', montant: 16, cle: /h[ée]pat|foie/i, valeurs: [
    { parametre: 'ASAT', unite: 'UI/L', refMin: 5, refMax: 40, critiqueMax: 400 },
    { parametre: 'ALAT', unite: 'UI/L', refMin: 5, refMax: 40, critiqueMax: 400 }] }
};
const modeleDe = (libelleAnalyse) => Object.values(MODELES).find((m) => m.cle.test(libelleAnalyse || ''));

/* Même règle que Resultats::etat() / niveau() côté serveur. */
function etatValeur(v) {
  if (v.valeur === null) return null;
  let { critiqueMin: cmin, critiqueMax: cmax } = v;
  if (v.refMin !== null && v.refMax !== null) {
    const marge = (v.refMax - v.refMin) * 0.5;
    cmin ??= v.refMin - marge;
    cmax ??= v.refMax + marge;
  }
  if ((cmin !== null && v.valeur < cmin)) return ['Critique faible', 'critique'];
  if ((cmax !== null && v.valeur > cmax)) return ['Critique élevé', 'critique'];
  if (v.refMin !== null && v.valeur < v.refMin) return ['Faible', 'attente'];
  if (v.refMax !== null && v.valeur > v.refMax) return ['Élevé', 'alerte'];
  return ['Normal', 'confirme'];
}

function lireLigne(ligne) {
  const n = (cle) => {
    const brut = ligne.querySelector('[data-field="' + cle + '"]').value.trim().replace(',', '.');
    return brut !== '' && /^-?\d{1,6}(\.\d{1,3})?$/.test(brut) ? Number(brut) : null;
  };
  return { parametre: ligne.querySelector('[data-field="parametre"]').value.trim(), unite: ligne.querySelector('[data-field="unite"]').value.trim(),
    valeur: n('valeur'), refMin: n('refMin'), refMax: n('refMax'), critiqueMin: n('critiqueMin'), critiqueMax: n('critiqueMax') };
}

function majEtat(ligne) {
  const etat = etatValeur(lireLigne(ligne));
  const cible = ligne.querySelector('.row-state');
  cible.replaceChildren(etat ? element('span', etat[0], 'badge ' + etat[1]) : element('span', '—', 'muted'));
  ligne.classList.toggle('is-critique', etat?.[1] === 'critique');
}

function addValueRow(valeur = {}, disabled = false) {
  const ligne = element('div', undefined, 'value-row');
  for (const [cle, titre] of champsValeur) {
    const input = element('input');
    input.dataset.field = cle;
    input.placeholder = titre;
    input.setAttribute('aria-label', titre);
    input.disabled = disabled;
    if (valeur[cle] != null) input.value = String(valeur[cle]).replace('.', cle === 'parametre' || cle === 'unite' ? '.' : ',');
    ligne.append(input);
  }
  const etat = element('span', undefined, 'row-state');
  etat.setAttribute('aria-live', 'polite');
  ligne.append(etat);
  const remove = button('×', () => { ligne.remove(); salir(); }, 'icon-button');
  remove.setAttribute('aria-label', 'Retirer cette valeur');
  remove.disabled = disabled;
  ligne.append(remove);
  ligne.addEventListener('input', () => majEtat(ligne));
  $('values-rows').append(ligne);
  majEtat(ligne);
  return ligne;
}

/* Applique un modèle : garde les lignes déjà remplies, ajoute les paramètres manquants. */
function appliquerModele(cleModele) {
  const m = MODELES[cleModele];
  const existants = new Set([...$('values-rows').children].map((l) => lireLigne(l).parametre.toLowerCase()));
  [...$('values-rows').children].forEach((l) => { if (!lireLigne(l).parametre && lireLigne(l).valeur === null) l.remove(); });
  let premier = null;
  for (const v of m.valeurs) {
    if (existants.has(v.parametre.toLowerCase())) continue;
    const ligne = addValueRow(v);
    premier ??= ligne;
  }
  premier?.querySelector('[data-field="valeur"]').focus();
  if (montantParDefaut()) $('montant').value = m.montant.toFixed(2).replace('.', ',');
  salir();
}
const montantParDefaut = () => ['', '10,00', '10'].includes($('montant').value.trim());

function afficherModeles() {
  const zone = $('templates');
  zone.querySelectorAll('button').forEach((b) => b.remove());
  for (const [cle, m] of Object.entries(MODELES)) {
    const b = button(m.nom, () => appliquerModele(cle), 'chip-btn');
    b.dataset.modele = cle;
    zone.append(b);
  }
}
afficherModeles();

function readValues() {
  const nombre = (texte, nom, requis) => {
    const brut = texte.trim().replace(',', '.');
    if (brut === '') {
      if (requis) throw new Error(nom + ' est obligatoire.');
      return null;
    }
    if (!/^-?\d{1,6}(\.\d{1,3})?$/.test(brut)) throw new Error(nom + ' doit être un nombre (3 décimales au maximum).');
    return Number(brut);
  };
  return [...$('values-rows').children].filter((ligne) => [...ligne.querySelectorAll('input')].some((i) => i.value.trim() !== '')).map((ligne) => {
    const lire = (cle) => ligne.querySelector('[data-field="' + cle + '"]').value;
    const parametre = lire('parametre').trim();
    if (parametre.length < 2 || parametre.length > 80) throw new Error('Le paramètre doit contenir entre 2 et 80 caractères.');
    const unite = lire('unite').trim();
    if (unite.length > 20) throw new Error('L’unité est limitée à 20 caractères.');
    const v = { parametre, unite, valeur: nombre(lire('valeur'), 'La valeur de ' + parametre, true),
      refMin: nombre(lire('refMin'), 'La référence minimale', false), refMax: nombre(lire('refMax'), 'La référence maximale', false),
      critiqueMin: nombre(lire('critiqueMin'), 'Le seuil critique bas', false), critiqueMax: nombre(lire('critiqueMax'), 'Le seuil critique haut', false) };
    if (v.refMin !== null && v.refMax !== null && v.refMin > v.refMax) throw new Error(parametre + ' : la référence minimale dépasse la maximale.');
    return v;
  });
}

function openEditor(row) {
  editing = row?.id ?? null;
  $('result-form').reset();
  $('editor-error').textContent = '';
  const publication = row?.statut === 'publie';
  $('revision-note').hidden = !publication;
  $('editor-title').textContent = publication ? 'Corriger le résultat publié' : row ? 'Modifier le résultat #' + row.id : 'Ajouter un résultat';
  for (const key of ['patientId', 'analyseId', 'montant']) $(key).disabled = publication;
  $('values-rows').replaceChildren();
  for (const valeur of row?.valeurs ?? []) addValueRow(valeur, publication);
  if (!row) addValueRow();
  $('add-value').disabled = publication;
  $('values-editor').querySelector('legend').textContent = publication ? 'Valeurs mesurées (figées après publication)' : 'Valeurs mesurées';
  const values = row?.revision ?? row;
  options($('patientId'), refs.patients, (user) => user.id, (user) => user.name + ' · ' + user.email, 'Sélectionner');
  options($('medecinId'), refs.medecins, (medecin) => medecin.id, (medecin) => medecin.nom, 'Sélectionner');
  $('montant').value = '10,00';
  // Médecin : dernier médecin utilisé (mémorisé localement), sinon le seul disponible
  let dernierMedecin = '';
  try { dernierMedecin = localStorage.getItem('lc_medecin') || ''; } catch { /* stockage indisponible */ }
  if (refs.medecins.some((m) => String(m.id) === dernierMedecin)) $('medecinId').value = dernierMedecin;
  else if (refs.medecins.length === 1) $('medecinId').value = String(refs.medecins[0].id);
  if (values) {
    for (const key of ['patientId', 'medecinId', 'titre', 'compteRendu']) $(key).value = values[key];
    $('montant').value = (values.montantCentimes / 100).toFixed(2).replace('.', ',');
  }
  $('cr-count').textContent = $('compteRendu').value.length + ' / 5000';
  setAnalyses(values?.analyseId);
  $('quick-analysis').hidden = true;
  $('qa-toggle').hidden = publication;
  document.querySelectorAll('#templates button').forEach((b) => { b.disabled = publication; });
  $('save-validate').hidden = false;
  $('save-validate').lastChild.textContent = publication ? ' Enregistrer et valider la correction' : ' Enregistrer et valider';
  suggererModele();
  sale = false;
  $('editor').showModal();
  (publication ? $('titre') : $('patientId').value ? $('analyseId') : $('patientId')).focus();
}

/* ---------- Confort de saisie ---------- */
let sale = false;
const salir = () => { sale = true; };

function libelleAnalyseChoisie() {
  return refs.analyses.find((a) => String(a.id) === $('analyseId').value) || null;
}

/* Met en avant le modèle correspondant à l'analyse et pré-remplit titre / frais / valeurs si vides. */
function suggererModele(remplir = false) {
  const analyse = libelleAnalyseChoisie();
  const m = analyse ? modeleDe(analyse.exam) : null;
  document.querySelectorAll('#templates button').forEach((b) => b.classList.toggle('suggested', !!m && MODELES[b.dataset.modele] === m));
  if (!remplir || !analyse) return;
  if (!$('titre').value.trim()) {
    const [a, mo] = analyse.date.split('-').map(Number);
    const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(a, mo - 1, 1));
    $('titre').value = analyse.exam.replace(/\s*·.*$/, '') + ' de ' + mois;
  }
  const vide = [...$('values-rows').children].every((l) => !lireLigne(l).parametre && lireLigne(l).valeur === null);
  if (m && vide && !$('add-value').disabled) appliquerModele(Object.keys(MODELES).find((k) => MODELES[k] === m));
}

function fermerEditeur() {
  if (sale && !confirm('Des modifications ne sont pas enregistrées. Fermer quand même ?')) return;
  sale = false;
  $('editor').close();
}

function resultBody() {
  const data = Object.fromEntries(['patientId', 'analyseId', 'medecinId', 'titre', 'compteRendu', 'montant'].map((key) => [key, $(key).value]));
  const titre = data.titre.trim();
  const compteRendu = data.compteRendu.trim();
  const montant = data.montant.trim().replace(',', '.');
  if (!data.patientId || !data.analyseId || !data.medecinId) throw new Error('Sélectionnez le patient, l’analyse et le médecin.');
  if (titre.length < 3 || titre.length > 120) throw new Error('Le titre doit contenir entre 3 et 120 caractères.');
  if (compteRendu.length < 5 || compteRendu.length > 5000) throw new Error('Le compte rendu doit contenir entre 5 et 5 000 caractères.');
  const montantCentimes = Math.round(Number(montant) * 100);
  // Paiement obligatoire : plus de résultat gratuit.
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(montant) || montantCentimes < 50 || montantCentimes > 100000) {
    throw new Error('Les frais sont obligatoires : saisissez un montant entre 0,50 € et 1 000 €.');
  }
  const body = { patientId: Number(data.patientId), analyseId: Number(data.analyseId), medecinId: Number(data.medecinId), titre, compteRendu, montantCentimes };
  if (!$('add-value').disabled) body.valeurs = readValues();
  return body;
}

/* ============================================================
   Liste : onglets, filtres, tri, pagination, sélection
   ============================================================ */
const statutEffectif = (r) => r.revisionStatut ?? r.statut;

function filtrer() {
  return vue.rows.filter((r) => {
    if (vue.statut === 'correction' && !r.revisionStatut) return false;
    if (!['tous', 'correction'].includes(vue.statut) && r.statut !== vue.statut) return false;
    if (vue.paiement === 'payé' && r.paiement !== 'payé') return false;
    if (vue.paiement === 'à payer' && !(r.statut === 'publie' && r.paiement === 'à payer')) return false;
    if (vue.paiement === 'facturer' && !(r.statut !== 'publie' && r.paiement !== 'payé')) return false;
    if (vue.alerte === 'critique' && !r.critique) return false;
    if (vue.alerte === 'hors' && !r.nbHorsNorme) return false;
    if (vue.alerte === 'normal' && r.nbHorsNorme) return false;
    if (vue.medecin && r.medecin !== vue.medecin) return false;
    return true;
  }).sort((a, b) => {
    const x = a[vue.tri] ?? '';
    const y = b[vue.tri] ?? '';
    return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * vue.sens;
  });
}

function compter() {
  const rows = vue.rows;
  $('stat-total').textContent = rows.length;
  $('stat-open').textContent = rows.filter((r) => r.statut !== 'publie' || r.revisionStatut).length;
  $('stat-published').textContent = rows.filter((r) => r.statut === 'publie').length;
  $('stat-unpaid').textContent = rows.filter((r) => r.statut === 'publie' && r.paiement === 'à payer').length;
  $('n-tous').textContent = rows.length;
  for (const s of ['brouillon', 'valide', 'publie']) $('n-' + s).textContent = rows.filter((r) => r.statut === s).length;
  $('n-correction').textContent = rows.filter((r) => r.revisionStatut).length;
}

function ligne(r) {
  const tr = element('tr', undefined, vue.selection.has(r.id) ? 'selected' : '');
  const tdCheck = element('td');
  const box = element('input');
  box.type = 'checkbox';
  box.checked = vue.selection.has(r.id);
  box.setAttribute('aria-label', 'Sélectionner le résultat ' + r.id);
  box.addEventListener('change', () => { box.checked ? vue.selection.add(r.id) : vue.selection.delete(r.id); afficher(); });
  tdCheck.append(box);

  const patient = element('td');
  const person = element('div', undefined, 'person');
  const cell = element('div', undefined, 'cell-main');
  cell.append(element('strong', r.titre), element('small', r.patient + ' · ' + r.patientEmail));
  person.append(element('span', BO.initiales(r.patient), 'av'), cell);
  patient.append(person);

  const analyse = element('td');
  const ca = element('div', undefined, 'cell-main');
  ca.append(element('strong', r.analyse), element('small', BO.dateFr(r.dateAnalyse)));
  analyse.append(ca);

  const statut = element('td');
  statut.append(BO.statutBadge(r));
  const paiement = element('td');
  const cp = element('div', undefined, 'cell-main');
  cp.append(element('span', euros(r.montantCentimes), 'amount'), document.createElement('br'), BO.paiementBadge(r));
  paiement.append(cp);

  const actions = element('td');
  const groupe = element('div', undefined, 'row-actions');
  const voir = button('Consulter', () => action(voir, $('notice'), () => showDetails(r.id)), 'btn secondary sm');
  const modifier = button('Modifier', () => action(modifier, $('notice'), async () => {
    const [details] = await Promise.all([api(base + '/' + r.id), loadReferences()]);
    openEditor(details);
  }), 'btn secondary sm');
  groupe.append(voir, modifier);
  const etat = statutEffectif(r);
  if (etat === 'brouillon') groupe.append(button('Valider', (e) => rapide(e.currentTarget, r, 'valider'), 'btn sm'));
  else if (etat === 'valide' && !(r.critique && !r.critiqueConfirmee)) groupe.append(button('Publier', (e) => rapide(e.currentTarget, r, 'publier'), 'btn success sm'));
  actions.append(groupe);
  tr.append(tdCheck, element('td', '#' + r.id, 'muted'), patient, analyse, element('td', r.medecin), statut, paiement, actions);
  tr.addEventListener('dblclick', (e) => { if (!e.target.closest('button, input, a')) showDetails(r.id).catch((err) => { $('notice').textContent = err.message; }); });
  tr.title = 'Double-clic pour consulter';
  return tr;
}

function afficher() {
  const rows = filtrer();
  const pages = Math.max(1, Math.ceil(rows.length / PAR_PAGE));
  vue.page = Math.min(vue.page, pages);
  const debut = (vue.page - 1) * PAR_PAGE;
  const visibles = rows.slice(debut, debut + PAR_PAGE);
  $('results').replaceChildren(...visibles.map(ligne));
  $('empty').hidden = rows.length !== 0;
  $('pager-info').textContent = rows.length ? (debut + 1) + '–' + Math.min(debut + PAR_PAGE, rows.length) + ' sur ' + rows.length + ' résultat(s)' : '';
  $('pages').replaceChildren();
  if (pages > 1) {
    const nav = (texte, p, actif = false, off = false) => {
      const b = button(texte, () => { vue.page = p; afficher(); }, actif ? 'active' : '');
      b.disabled = off;
      if (actif) b.setAttribute('aria-current', 'page');
      return b;
    };
    $('pages').append(nav('‹', vue.page - 1, false, vue.page === 1));
    for (let p = 1; p <= pages; p++) $('pages').append(nav(String(p), p, p === vue.page));
    $('pages').append(nav('›', vue.page + 1, false, vue.page === pages));
  }
  const ids = visibles.map((r) => r.id);
  $('check-all').checked = ids.length > 0 && ids.every((id) => vue.selection.has(id));
  $('bulk').hidden = vue.selection.size === 0;
  $('bulk-label').textContent = vue.selection.size + ' sélectionné' + (vue.selection.size > 1 ? 's' : '');
  document.querySelectorAll('th[data-sort]').forEach((th) => {
    th.classList.toggle('sort-asc', th.dataset.sort === vue.tri && vue.sens === 1);
    th.classList.toggle('sort-desc', th.dataset.sort === vue.tri && vue.sens === -1);
    th.setAttribute('aria-sort', th.dataset.sort === vue.tri ? (vue.sens === 1 ? 'ascending' : 'descending') : 'none');
  });
}

async function loadResults(query = $('query').value.trim()) {
  vue.rows = await api(base + '?q=' + encodeURIComponent(query));
  const existants = new Set(vue.rows.map((r) => r.id));
  for (const id of [...vue.selection]) if (!existants.has(id)) vue.selection.delete(id);
  compter();
  afficher();
  BO.compteurs();
}

async function rapide(btn, r, quoi) {
  if (quoi === 'publier' && !confirm('Publier « ' + r.titre + ' » dans l’espace de ' + r.patient + ' ?')) return;
  await action(btn, $('notice'), async () => {
    await api(base + '/' + r.id + '/' + quoi, 'POST');
    $('notice').textContent = quoi === 'valider' ? 'Résultat #' + r.id + ' validé.' : 'Résultat #' + r.id + ' publié : le patient est notifié.';
    await loadResults();
  });
}

/* Actions groupées : chaque dossier passe par la même API (et les mêmes contrôles serveur). */
async function groupe(quoi, filtreOk, libelleOk) {
  const cibles = vue.rows.filter((r) => vue.selection.has(r.id));
  const eligibles = cibles.filter(filtreOk);
  if (!eligibles.length) { BO.toast('Aucun dossier sélectionné ne permet cette action.', 'info'); return; }
  if (!confirm(libelleOk + ' : ' + eligibles.length + ' dossier(s) sur ' + cibles.length + ' sélectionné(s). Continuer ?')) return;
  const bilan = await Promise.allSettled(eligibles.map((r) => api(base + '/' + r.id + '/' + quoi, 'POST')));
  const ok = bilan.filter((b) => b.status === 'fulfilled').length;
  const ko = bilan.length - ok;
  BO.toast(libelleOk + ' : ' + ok + ' réussi(s)' + (ko ? ', ' + ko + ' refusé(s)' : '') + '.', ko && !ok ? 'erreur' : 'ok');
  vue.selection.clear();
  await loadResults();
}
$('bulk-valider').addEventListener('click', () => groupe('valider', (r) => statutEffectif(r) === 'brouillon', 'Validation'));
$('bulk-publier').addEventListener('click', () => groupe('publier', (r) => statutEffectif(r) === 'valide' && !(r.critique && !r.critiqueConfirmee), 'Publication'));
$('bulk-relancer').addEventListener('click', () => groupe('relancer', (r) => r.statut === 'publie' && r.paiement === 'à payer', 'Relance de paiement'));
$('bulk-clear').addEventListener('click', () => { vue.selection.clear(); afficher(); });
$('check-all').addEventListener('change', () => {
  const debut = (vue.page - 1) * PAR_PAGE;
  for (const r of filtrer().slice(debut, debut + PAR_PAGE)) $('check-all').checked ? vue.selection.add(r.id) : vue.selection.delete(r.id);
  afficher();
});

function exporter(rows, nom) {
  const lignes = [['N°', 'Patient', 'E-mail', 'Analyse', 'Date', 'Titre', 'Médecin', 'Statut', 'Correction', 'Paiement', 'Montant (€)', 'Payé le', 'Hors norme', 'Critique']];
  for (const r of rows) {
    lignes.push([r.id, r.patient, r.patientEmail, r.analyse, r.dateAnalyse, r.titre, r.medecin, libelle[r.statut], r.revisionStatut ? libelle[r.revisionStatut] : '',
      r.paiement, (r.montantCentimes / 100).toFixed(2).replace('.', ','), r.paiementLe || '', r.nbHorsNorme || 0, r.critique ? (r.critiqueConfirmee ? 'confirmée' : 'à confirmer') : 'non']);
  }
  BO.csv(nom, lignes);
  BO.toast(rows.length + ' résultat(s) exporté(s).');
}
$('export-csv').addEventListener('click', () => exporter(filtrer(), 'LabConnect-resultats-' + new Date().toISOString().slice(0, 10) + '.csv'));
$('bulk-export').addEventListener('click', () => exporter(vue.rows.filter((r) => vue.selection.has(r.id)), 'LabConnect-selection.csv'));

document.querySelectorAll('[data-statut]').forEach((tab) => tab.addEventListener('click', () => {
  document.querySelectorAll('[data-statut]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
  vue.statut = tab.dataset.statut;
  vue.page = 1;
  afficher();
}));
for (const [id, cle] of [['f-paiement', 'paiement'], ['f-alerte', 'alerte'], ['f-medecin', 'medecin']]) {
  $(id).addEventListener('change', () => { vue[cle] = $(id).value; vue.page = 1; afficher(); });
}
document.querySelectorAll('th[data-sort]').forEach((th) => {
  th.tabIndex = 0;
  const trier = () => {
    vue.sens = vue.tri === th.dataset.sort ? -vue.sens : 1;
    vue.tri = th.dataset.sort;
    afficher();
  };
  th.addEventListener('click', trier);
  th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); trier(); } });
});

/* Recherche serveur : contrôle de saisie JS avant l'envoi */
$('search').addEventListener('submit', (event) => {
  event.preventDefault();
  const q = $('query').value.trim();
  const erreur = q.length > 150 ? 'La recherche est limitée à 150 caractères.' : /[<>{}]/.test(q) ? 'Caractères non autorisés : < > { }.' : '';
  $('query-error').textContent = erreur;
  $('query').classList.toggle('is-invalid', !!erreur);
  if (!erreur) action(event.submitter || $('search').querySelector('button'), $('notice'), () => loadResults(q));
});

/* ============================================================
   Détail : méta, valeurs, statistiques du résultat, historique
   ============================================================ */
async function historiqueNode(id) {
  const { historique } = await api(base + '/' + id + '/historique');
  const bloc = element('details', undefined, 'tool-form historique');
  bloc.open = historique.length <= 4;
  bloc.append(element('summary', 'Historique des modifications (' + historique.length + ')'));
  const liste = element('ol', undefined, 'journal');
  for (const entree of historique) {
    const item = element('li');
    item.append(element('strong', entree.libelle), element('small', BO.dateFr(entree.date, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' · ' + entree.acteur, 'muted'));
    if (entree.note) item.append(element('span', entree.note, 'journal-note'));
    for (const changement of entree.changements) {
      const diff = element('div', undefined, 'journal-diff');
      diff.append(element('b', changement.champ + ' : '), element('del', changement.avant || '(vide)'), document.createTextNode(' → '), element('ins', changement.apres || '(vide)'));
      item.append(diff);
    }
    liste.append(item);
  }
  bloc.append(historique.length ? liste : element('p', 'Aucune entrée.', 'muted'));
  return bloc;
}

function mini(historique) {
  if (historique.length < 2) return null;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 30');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'spark');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Historique du patient : ' + historique.map((h) => nombreFr(h.valeur)).join(', '));
  const vals = historique.map((h) => h.valeur);
  const lo = Math.min(...vals); const hi = Math.max(...vals);
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * 96 + 2, 27 - ((v - lo) / ((hi - lo) || 1)) * 24]);
  const pl = document.createElementNS(ns, 'polyline');
  pl.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  const c = document.createElementNS(ns, 'circle');
  c.setAttribute('cx', String(pts.at(-1)[0])); c.setAttribute('cy', String(pts.at(-1)[1])); c.setAttribute('r', '2.5');
  svg.append(pl, c);
  return svg;
}

async function statistiquesNode(id) {
  const { statistiques } = await api(base + '/' + id + '/statistiques');
  if (!statistiques.length) return null;
  const section = element('section', undefined, 'stat-section');
  const titre = element('h3');
  titre.append(element('i', undefined, 'fa fa-bar-chart'), document.createTextNode(' Statistiques du résultat'));
  titre.firstChild.setAttribute('aria-hidden', 'true');
  section.append(titre, element('p', 'Chaque valeur comparée à toutes les valeurs publiées du même paramètre (tous patients) et à l’historique du patient.', 'muted panel-copy'));
  const grille = element('div', undefined, 'stat-grid');
  for (const s of statistiques) {
    const carte = element('article', undefined, 'stat-card');
    const tete = element('header');
    tete.append(element('strong', s.parametre + ' : ' + nombreFr(s.valeur) + (s.unite ? ' ' + s.unite : '')), badgeEtat(s));
    carte.append(tete);
    if (s.effectif) {
      const dl = element('dl');
      const u = s.unite ? ' ' + s.unite : '';
      for (const [k, v] of [['Effectif', s.effectif + ' mesure(s) · ' + s.patients + ' patient(s)'], ['Moyenne', nombreFr(s.moyenne) + u], ['Médiane', nombreFr(s.mediane) + u],
        ['Écart-type', nombreFr(s.ecartType)], ['Min – max', nombreFr(s.min) + ' – ' + nombreFr(s.max) + u], ['Écart (z-score)', (s.zScore > 0 ? '+' : '') + nombreFr(s.zScore) + ' σ'],
        ['Hors norme (population)', nombreFr(s.tauxHorsNorme) + ' %'], ['Centile', s.centile + 'ᵉ']]) {
        dl.append(element('dt', k), element('dd', v));
      }
      carte.append(dl);
      const barre = element('div', undefined, 'centile');
      barre.setAttribute('role', 'img');
      barre.setAttribute('aria-label', 'Centile ' + s.centile + ' sur 100');
      const point = element('span');
      point.style.left = s.centile + '%';
      barre.append(point);
      const legende = element('div', undefined, 'centile-legend');
      legende.append(element('span', 'Plus bas'), element('span', 'Centile ' + s.centile), element('span', 'Plus haut'));
      carte.append(barre, legende);
    }
    const spark = mini(s.historiquePatient);
    if (spark) carte.append(element('small', 'Historique du patient (' + s.historiquePatient.length + ' mesures)', 'muted'), spark);
    grille.append(carte);
  }
  section.append(grille);
  return section;
}

let detailCourant = null;
function voisin(delta) {
  const liste = filtrer();
  const i = liste.findIndex((r) => r.id === detailCourant);
  return i === -1 ? null : liste[i + delta] || null;
}

async function showDetails(id) {
  const row = await api(base + '/' + id);
  detailCourant = id;
  $('detail-title').textContent = '#' + row.id + ' · ' + row.titre;
  $('detail-error').textContent = '';
  const body = $('detail-body');
  const meta = element('div', undefined, 'meta-grid');
  for (const [k, v] of [['Patient', row.patient + ' · ' + row.patientEmail], ['Analyse', row.analyse + ' · ' + BO.dateFr(row.dateAnalyse)], ['Médecin', row.medecin + (row.medecinSpecialite ? ' · ' + row.medecinSpecialite : '')],
    ['Statut', libelle[row.statut] + (row.revisionStatut ? ' · correction ' + libelle[row.revisionStatut].toLowerCase() : '')],
    ['Paiement', row.paiement + ' · ' + euros(row.montantCentimes) + (row.paiementLe ? ' le ' + BO.dateFr(row.paiementLe) : '')],
    ['Publication', row.publishedAt ? BO.dateFr(row.publishedAt) : 'non publiée']]) {
    const item = element('div', undefined, 'meta-item');
    item.append(element('b', k), document.createTextNode(v));
    meta.append(item);
  }
  body.replaceChildren(meta);
  if (row.revisionStatut) body.append(element('p', 'Correction en cours : « ' + row.revision.titre + ' » · ' + libelle[row.revisionStatut], 'feedback'));
  const confirmationRequise = row.critique && !row.critiqueConfirmee && row.statut !== 'publie';
  if (row.critique) {
    body.append(element('p', confirmationRequise ? 'Valeur critique détectée : la publication est bloquée tant que le médecin n’a pas confirmé explicitement ce résultat.'
      : 'Valeur critique confirmée par le médecin.', 'critical-banner'));
  }
  body.append(element('div', row.revision?.compteRendu ?? row.compteRendu, 'report'));
  if (row.valeurs?.length) body.append(valuesTable(row.valeurs));
  const [stats, historique] = await Promise.all([statistiquesNode(id).catch(() => null), historiqueNode(id)]);
  if (stats) body.append(stats);
  body.append(historique);

  const container = $('detail-actions');
  container.replaceChildren();
  const edit = button('Modifier', () => action(edit, $('detail-error'), async () => {
    await loadReferences();
    $('detail').close();
    openEditor(row);
  }), 'btn secondary');
  container.append(edit);
  if (confirmationRequise) {
    const confirmCritical = button('Confirmer la valeur critique', () => action(confirmCritical, $('detail-error'), async () => {
      if (!confirm('Confirmer que vous avez pris connaissance de la valeur critique de ce résultat ?')) return;
      await api(base + '/' + id + '/confirmer-critique', 'POST');
      $('notice').textContent = 'Valeur critique confirmée. Le résultat peut être publié une fois validé.';
      await loadResults();
      await showDetails(id);
    }), 'btn danger');
    container.append(confirmCritical);
  }
  if (row.statut === 'publie' && row.paiement === 'à payer') {
    const relance = button('Relancer le paiement', () => action(relance, $('detail-error'), async () => {
      await api(base + '/' + id + '/relancer', 'POST');
      $('notice').textContent = 'Relance de paiement envoyée à ' + row.patient + '.';
      await showDetails(id);
    }), 'btn secondary');
    relance.prepend(element('i', undefined, 'fa fa-bell'));
    container.append(relance);
  }
  if (row.statut !== 'publie' || row.revisionStatut) {
    const validating = (row.revisionStatut ?? row.statut) === 'brouillon';
    const state = button(validating ? 'Valider' : 'Publier', () => action(state, $('detail-error'), async () => {
      if (!validating && !confirm(row.revisionStatut ? 'Publier la version corrigée ?' : 'Publier ce résultat dans l’espace du patient ?')) return;
      await api(base + '/' + id + (validating ? '/valider' : '/publier'), 'POST');
      $('notice').textContent = validating ? 'Résultat validé.' : 'Résultat publié : le patient est notifié.';
      await loadResults();
      await showDetails(id);
    }), validating ? 'btn' : 'btn success');
    if (!validating && confirmationRequise) state.disabled = true;
    container.append(state);
  }
  if (!row.suppressionBloquee) {
    const remove = button('Supprimer', () => action(remove, $('detail-error'), async () => {
      if (!confirm('Supprimer définitivement ce résultat ?')) return;
      await api(base + '/' + id, 'DELETE');
      $('detail').close();
      $('notice').textContent = 'Résultat supprimé.';
      await loadResults();
    }), 'btn danger');
    container.append(remove);
  }
  const nav = element('div', undefined, 'detail-nav');
  const prec = voisin(-1);
  const suiv = voisin(1);
  const bPrec = button('‹ Précédent', () => action(bPrec, $('detail-error'), () => showDetails(prec.id)), 'btn secondary sm');
  const bSuiv = button('Suivant ›', () => action(bSuiv, $('detail-error'), () => showDetails(suiv.id)), 'btn secondary sm');
  bPrec.disabled = !prec;
  bSuiv.disabled = !suiv;
  bPrec.title = 'Flèche gauche';
  bSuiv.title = 'Flèche droite';
  nav.append(bPrec, bSuiv);
  container.prepend(nav);
  if (!$('detail').open) $('detail').showModal();
}

/* Flèches gauche / droite : résultat précédent / suivant */
document.addEventListener('keydown', (e) => {
  if (!$('detail').open || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  const cible = e.key === 'ArrowLeft' ? voisin(-1) : e.key === 'ArrowRight' ? voisin(1) : null;
  if (cible) { e.preventDefault(); showDetails(cible.id).catch((err) => { $('detail-error').textContent = err.message; }); }
});

/* ============================================================
   Formulaires
   ============================================================ */
$('patientId').addEventListener('change', () => setAnalyses());
$('add-value').addEventListener('click', () => addValueRow());
$('compteRendu').addEventListener('input', () => { $('cr-count').textContent = $('compteRendu').value.length + ' / 5000'; });
$('add-result').addEventListener('click', () => action($('add-result'), $('notice'), async () => {
  await loadReferences();
  openEditor();
}));

$('result-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const bouton = event.submitter || $('save-only');
  const valider = bouton.id === 'save-validate';
  action(bouton, $('editor-error'), async () => {
    const body = resultBody();
    const { id } = await api(base + (editing ? '/' + editing : ''), editing ? 'PUT' : 'POST', body);
    try { localStorage.setItem('lc_medecin', String(body.medecinId)); } catch { /* stockage indisponible */ }
    const cible = id || editing;
    let message = editing ? 'Résultat modifié.' : 'Résultat ajouté (brouillon).';
    if (valider) {
      try {
        await api(base + '/' + cible + '/valider', 'POST');
        message = 'Résultat #' + cible + ' enregistré et validé : prêt à publier.';
      } catch (e) {
        message = 'Résultat enregistré, mais pas validé : ' + e.message;
      }
    }
    sale = false;
    $('editor').close();
    $('notice').textContent = message;
    await loadResults();
  });
});

$('result-form').addEventListener('input', salir);
$('editor-close').addEventListener('click', fermerEditeur);
$('editor-cancel').addEventListener('click', fermerEditeur);
$('editor').addEventListener('cancel', (e) => { e.preventDefault(); fermerEditeur(); });
$('analyseId').addEventListener('change', () => suggererModele(true));

/* Ctrl + S : enregistrer l'éditeur ouvert */
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && $('editor').open) {
    e.preventDefault();
    $('result-form').requestSubmit($('save-only'));
  }
});

/* Création d'une analyse sans quitter l'éditeur */
$('qa-toggle').addEventListener('click', () => {
  $('quick-analysis').hidden = !$('quick-analysis').hidden;
  if (!$('qa-date').value) $('qa-date').valueAsDate = new Date();
  if (!$('quick-analysis').hidden) $('qa-exam').focus();
});
$('qa-exam').addEventListener('change', () => { $('qa-other-wrap').hidden = $('qa-exam').value !== 'autre'; });
$('qa-create').addEventListener('click', () => action($('qa-create'), $('qa-error'), async () => {
  const patientId = Number($('patientId').value);
  const libelleAnalyse = $('qa-exam').value === 'autre' ? $('qa-other').value.trim() : $('qa-exam').value;
  const date = $('qa-date').value;
  if (!patientId) throw new Error('Choisissez d’abord le patient.');
  if (!libelleAnalyse || libelleAnalyse.length < 2 || libelleAnalyse.length > 120) throw new Error('Choisissez un examen (2 à 120 caractères).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Indiquez une date valide.');
  await api(base + '/analyses', 'POST', { patientId, libelle: libelleAnalyse, date });
  refs = await api(base + '/references');
  const nouvelle = refs.analyses.filter((a) => Number(a.userId) === patientId && a.exam === libelleAnalyse && a.date === date)
    .sort((a, b) => Number(b.id) - Number(a.id))[0];
  setAnalyses(nouvelle?.id);
  $('quick-analysis').hidden = true;
  suggererModele(true);
  BO.toast('Analyse « ' + libelleAnalyse + ' » créée et sélectionnée.');
}));

/* Brouillon de compte rendu à partir des valeurs saisies */
$('cr-generate').addEventListener('click', () => {
  const lignes = [...$('values-rows').children].map(lireLigne).filter((v) => v.parametre && v.valeur !== null);
  if (!lignes.length) { $('editor-error').textContent = 'Saisissez au moins une valeur pour générer le compte rendu.'; return; }
  const nb = (x) => String(x).replace('.', ',');
  const texte = lignes.map((v) => {
    const e = etatValeur(v);
    const ref = v.refMin !== null && v.refMax !== null ? ' (référence ' + nb(v.refMin) + ' – ' + nb(v.refMax) + ')' : '';
    return '• ' + v.parametre + ' : ' + nb(v.valeur) + (v.unite ? ' ' + v.unite : '') + ref + ' – ' + e[0].toLowerCase() + '.';
  });
  const anormaux = lignes.filter((v) => etatValeur(v)[1] !== 'confirme');
  const critiques = lignes.filter((v) => etatValeur(v)[1] === 'critique');
  texte.push('', critiques.length ? 'Conclusion : valeur(s) critique(s) (' + critiques.map((v) => v.parametre).join(', ') + '). Contacter le patient sans délai.'
    : anormaux.length ? 'Conclusion : ' + anormaux.map((v) => v.parametre).join(', ') + ' hors de la référence. Contrôle conseillé.'
      : 'Conclusion : toutes les valeurs sont dans les normes.');
  if ($('compteRendu').value.trim() && !confirm('Remplacer le compte rendu actuel ?')) return;
  $('compteRendu').value = texte.join('\n');
  $('cr-count').textContent = $('compteRendu').value.length + ' / 5000';
  salir();
});

$('analysis-date').valueAsDate = new Date();
$('analysis-form').addEventListener('submit', (event) => {
  event.preventDefault();
  action(event.submitter || $('analysis-form').querySelector('button'), $('analysis-error'), async () => {
    const patientId = Number($('analysis-patient').value);
    const libelleAnalyse = $('analysis-label').value.trim();
    const date = $('analysis-date').value;
    if (!patientId) throw new Error('Sélectionnez un patient.');
    if (libelleAnalyse.length < 2 || libelleAnalyse.length > 120) throw new Error('Le nom de l’analyse doit contenir entre 2 et 120 caractères.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Indiquez une date valide.');
    await api(base + '/analyses', 'POST', { patientId, libelle: libelleAnalyse, date });
    $('analysis-label').value = '';
    $('analysis-form').closest('details').open = false;
    await loadReferences();
    $('notice').textContent = 'Analyse enregistrée.';
  });
});

$('doctor-form').addEventListener('submit', (event) => {
  event.preventDefault();
  action(event.submitter || $('doctor-form').querySelector('button'), $('doctor-error'), async () => {
    const nom = $('nom').value.trim();
    const specialite = $('specialite').value.trim();
    if ([nom, specialite].some((value) => value.length < 2 || value.length > 100)) throw new Error('Le nom et la spécialité doivent contenir entre 2 et 100 caractères.');
    if (!/^[\p{L}' .-]+$/u.test(nom)) throw new Error('Le nom du médecin ne doit contenir que des lettres.');
    await api(base + '/medecins', 'POST', { nom, specialite });
    $('doctor-form').reset();
    $('doctor-form').closest('details').open = false;
    await loadReferences();
    $('notice').textContent = 'Médecin ajouté.';
  });
});

/* Raccourci clavier : N = nouveau résultat */
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  $('add-result').click();
});

/* Démarrage (+ paramètres d'URL : ouvrir, nouveau, q, statut) */
Promise.all([loadReferences(), loadResults()]).then(async () => {
  const p = new URLSearchParams(location.search);
  const statut = p.get('statut');
  if (statut) document.querySelector('[data-statut="' + CSS.escape(statut) + '"]')?.click();
  for (const [param, id, cle] of [['alerte', 'f-alerte', 'alerte'], ['paiement', 'f-paiement', 'paiement']]) {
    const v = p.get(param);
    if (v && [...$(id).options].some((o) => o.value === v)) { $(id).value = v; vue[cle] = v; afficher(); }
  }
  if (p.get('q')) { $('query').value = p.get('q').slice(0, 150); await loadResults(); }
  if (p.get('nouveau')) openEditor();
  const ouvrir = Number(p.get('ouvrir'));
  if (Number.isInteger(ouvrir) && ouvrir > 0) await showDetails(ouvrir);
  if ([...p.keys()].some((k) => k !== 'route')) history.replaceState(null, '', routeUrl('/admin/resultats'));
}).catch((error) => {
  if (error.status === 401 || error.status === 403) location.href = routeUrl('/connexion');
  else $('notice').textContent = error.message;
});
