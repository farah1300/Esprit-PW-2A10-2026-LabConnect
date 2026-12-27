/* ============================================================
   LabConnect – Administration : Résultats & Paiements
   Chargé après admin.js, dont il réutilise $, api, esc, money, formatDate, setBadge, load.
   ============================================================ */
'use strict';

let allResults = [];
let pendingAnalyses = [];
let allPayments = [];
let allDoctors = [];
let openedResult = null;
const checkedResults = new Set();

const RESULT_STATUS = {
  brouillon: ['Brouillon', 'attente'], valide: ['Validé', 'role-user'], publie: ['Publié', 'confirme']
};
const badge = ([texte, classe]) => `<span class="badge ${classe}">${esc(texte)}</span>`;
/* Ligne d'une liste : initiales colorées, titre, note, étiquette, bouton facultatif */
const initials = (nom) => String(nom).trim().split(/\s+/).map((m) => m[0]).slice(0, 2).join('').toUpperCase();
const listRow = ({ ton, nom, titre, note, etiquette, action = '' }) => `<li class="${ton}"><span class="ini" aria-hidden="true">${esc(initials(nom))}</span>
  <div><b>${esc(titre)}</b><small>${esc(note)}</small></div>${badge(etiquette)}${action}</li>`;
const emptyRow = (texte) => `<li class="vide">${esc(texte)}</li>`;
const dateTime = (iso) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const dayFr = (d) => String(d || '').split('-').reverse().join('/');
const num = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
const send = (url, method, body = {}) => api(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
/* Message bref en bas de l'écran */
function notify(message, type = '') {
  const el = document.createElement('div');
  el.className = `res-toast ${type}`;
  el.textContent = message;
  $('res-toasts').append(el);
  setTimeout(() => el.remove(), 6000);
}
const showError = (err) => { if (err.message !== '401') notify(err.message, 'ko'); };

/* Question posée dans la page. confirm() n'est pas utilisé : un navigateur peut bloquer ses fenêtres, et l'action ne se ferait jamais. */
let answerAsk = null;
function ask(message, titre = 'Confirmer') {
  if (answerAsk) answerAsk(false);
  const avant = document.activeElement;
  $('ask-title').textContent = titre;
  $('ask-yes').textContent = titre;
  $('ask-text').textContent = message;
  $('ask-modal').hidden = false;
  $('ask-yes').focus();
  return new Promise((resolve) => {
    answerAsk = (reponse) => { answerAsk = null; $('ask-modal').hidden = true; if (avant) avant.focus(); resolve(reponse); };
  });
}
$('ask-yes').addEventListener('click', () => answerAsk && answerAsk(true));
$('ask-no').addEventListener('click', () => answerAsk && answerAsk(false));
$('ask-modal').addEventListener('click', (e) => { if (e.target === $('ask-modal') && answerAsk) answerAsk(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && answerAsk) { e.stopImmediatePropagation(); answerAsk(false); } }, true);

/* Paramètres proposés selon l'analyse : références indicatives, modifiables avant l'enregistrement */
const p = (parametre, unite, refMin, refMax, critiqueMin = null, critiqueMax = null) => ({ parametre, unite, refMin, refMax, critiqueMin, critiqueMax });
const MODELES = [
  [/nfs|num[ée]ration|h[ée]mogramme/i, [p('Hémoglobine', 'g/dL', 12, 16, 7, 20), p('Leucocytes', 'G/L', 4, 10, 1, 30), p('Plaquettes', 'G/L', 150, 400, 50, 1000)]],
  [/glyc/i, [p('Glycémie', 'g/L', 0.7, 1.1, 0.4, 2.5)]],
  [/lipid|cholest/i, [p('Cholestérol total', 'g/L', 1.2, 2, null, 3), p('LDL', 'g/L', 0, 1.3, null, 2.2), p('HDL', 'g/L', 0.4, 0.9), p('Triglycérides', 'g/L', 0.35, 1.5, null, 5)]],
  [/tsh|thyro/i, [p('TSH', 'mUI/L', 0.4, 4, null, 50)]],
  [/ferritine/i, [p('Ferritine', 'µg/L', 20, 200, 5, 1000)]],
  [/vitamine d/i, [p('Vitamine D', 'ng/mL', 30, 60, 5, 150)]],
  [/crp/i, [p('CRP', 'mg/L', 0, 5, null, 100)]],
  [/h[ée]pat|foie/i, [p('ASAT', 'UI/L', 5, 40, null, 400), p('ALAT', 'UI/L', 5, 40, null, 400)]]
];

/* ---------- Chargement (appelé par load() et par le changement d'onglet) ---------- */
async function loadResults() {
  try {
    const [r, pay, { stats }] = await Promise.all([api('/api/admin/resultats'), api('/api/admin/paiements'), api('/api/admin/resultats/stats')]);
    allResults = r.resultats;
    pendingAnalyses = r.enAttente;
    allDoctors = r.medecins;
    allPayments = pay.paiements;
    const medecins = [...new Set(allResults.map((x) => x.medecin))].sort((a, b) => a.localeCompare(b));
    fillSelect('rdoc', medecins, 'Tous les médecins');
    fillSelect('fr-doctor', allDoctors.map((m) => m.nom), 'Choisir un médecin');
    renderDoctors();
    renderResults();
    renderCounters();
    renderCircuit();
    renderPatients();
    renderSynthese(stats);
    refreshDossier();
    renderPayments();
    renderPaymentStats(pay.stats);
    if (!$('res-stats').hidden) loadResultStats();
  } catch (err) {
    if (err.message !== '401') console.error(err);
  }
}

/* ---------- Liste ---------- */
const aConfirmer = (r) => r.statut !== 'publie' && r.critique && !r.critiqueConfirmee;
const paiementDe = (r) => (r.paye ? 'paye' : r.statut === 'publie' ? 'impaye' : 'facturer');

/* court : seulement « Voir » et l'étape suivante (cartes du circuit) */
function resultActions(r, court = false) {
  const b = (act, texte, classe = '') => `<button type="button" class="act ${classe}" data-rid="${r.id}" data-ract="${act}">${texte}</button>`;
  const objet = r.correction ? ' la correction' : '';
  return [
    b('view', 'Voir'),
    r.etape === 'brouillon' ? b('valider', `Valider${objet}`, 'ok') : '',
    aConfirmer(r) ? b('confirmer-critique', 'Confirmer la valeur critique', 'warn') : '',
    r.etape === 'valide' && !aConfirmer(r) ? b('publier', `Publier${objet}`, 'ok') : '',
    court ? '' : b('edit', r.statut === 'publie' ? 'Corriger' : 'Modifier', 'edit'),
    court || r.paye ? '' : b('delete', 'Supprimer', 'del')
  ].join('');
}

function resultFlags(r) {
  return [
    r.critique ? badge([r.critiqueConfirmee ? 'Critique confirmée' : 'Valeur critique', 'annule']) : '',
    r.horsNorme && !r.critique ? badge([`${r.horsNorme} hors norme`, 'attente']) : '',
    r.correction ? badge([r.correction.statut === 'valide' ? 'Correction validée' : 'Correction à valider', 'attente']) : ''
  ].join(' ');
}

/* Filtres spéciaux ; les autres choix sont des étapes du circuit */
const RESULT_FILTERS = { critique: aConfirmer, alerte: (r) => r.alertes.length > 0, hors: (r) => r.horsNorme > 0 };

function visibleResults() {
  const query = $('rq').value.trim().toLowerCase();
  const status = $('rst').value;
  return allResults.filter((r) => {
    if (status && !(RESULT_FILTERS[status] ? RESULT_FILTERS[status](r) : r.etape === status)) return false;
    if ($('rpay').value && paiementDe(r) !== $('rpay').value) return false;
    if ($('rdoc').value && r.medecin !== $('rdoc').value) return false;
    return !query || [r.patient, r.patientEmail, r.titre, r.analyse, r.medecin, r.labo].join(' ').toLowerCase().includes(query);
  });
}

function renderResults() {
  const list = visibleResults();
  setBadge('tab-count-results', allResults.filter((r) => r.etape !== 'publie').length + pendingAnalyses.length);
  $('res-pending').hidden = !pendingAnalyses.length;
  $('res-pending-text').textContent = `${pendingAnalyses.length} analyse(s) prélevée(s) attendent un résultat.`;
  $('empty-results').style.display = list.length ? 'none' : 'block';
  $('rows-results').innerHTML = list.map((r) => `
    <tr>
      <td><input type="checkbox" data-check="${r.id}" ${checkedResults.has(r.id) ? 'checked' : ''} aria-label="Cocher ${esc(r.titre)}, ${esc(r.patient)}"></td>
      <td><b>${esc(r.patient)}</b><small>${esc(r.labo)}</small></td>
      <td><b>${esc(r.titre)}</b><small>${esc(r.analyse)} · prélevé le ${dayFr(r.dateAnalyse)}</small><small>${esc(r.medecin)}</small>
        ${r.alertes.map((a) => `<span class="refusal-note">⚠ ${esc(a.message)}</span>`).join('')}</td>
      <td>${badge(RESULT_STATUS[r.statut])} ${resultFlags(r)}</td>
      <td class="nowrap"><b>${esc(money(r.montant))}</b>${r.statut === 'publie' ? `<small>${r.paye ? 'Payé' : 'À payer'}</small>` : ''}</td>
      <td><div class="acts">${resultActions(r)}</div></td>
    </tr>`).join('');
  renderBulk(list);
}

/* Mêmes chiffres dans la Vue d'ensemble et dans Résultats : chaque [data-count] est rempli ici */
function renderCounters() {
  const etape = (e) => allResults.filter((r) => r.etape === e).length;
  const valeurs = {
    brouillon: etape('brouillon'), valide: etape('valide'), publie: etape('publie'), critique: allResults.filter(aConfirmer).length,
    impaye: money(allPayments.filter((x) => x.etat === 'impaye').reduce((s, x) => s + x.montant, 0))
  };
  document.querySelectorAll('[data-count]').forEach((el) => { el.textContent = valeurs[el.dataset.count]; });
}

/* ---------- Actions groupées ---------- */
/* Exécute une action sur plusieurs dossiers l'un après l'autre, puis affiche un bilan */
async function runBatch(ids, url, question) {
  if (!ids.length) { notify('Aucun dossier concerné par cette action.'); return; }
  if (!await ask(question)) return;
  const refus = [];
  for (const id of ids) {
    try { await send(url(id), 'POST'); } catch (err) { if (err.message === '401') return; refus.push(err.message); }
  }
  checkedResults.clear();
  await loadResults();
  notify(`${ids.length - refus.length} dossier(s) traité(s)${refus.length ? `, ${refus.length} refusé(s) : ${[...new Set(refus)].join(' ')}` : '.'}`, refus.length ? 'ko' : 'ok');
}
const resultUrl = (act) => (id) => `/api/admin/resultats/${id}/${act}`;
const remindUrl = (id) => `/api/admin/paiements/${id}/relancer`;

/* Ce que chaque action groupée accepte parmi les dossiers cochés */
const BULK = {
  valider: [(r) => r.etape === 'brouillon' && !alerteHaute(r), resultUrl('valider'), (n) => `Valider ${n} dossier(s) ? Ceux qui ont une alerte haute se valident un par un.`],
  publier: [(r) => r.etape === 'valide' && !aConfirmer(r), resultUrl('publier'), (n) => `Publier ${n} dossier(s) ? Chaque patient recevra une notification.`],
  relancer: [(r) => paiementDe(r) === 'impaye', remindUrl, (n) => `Envoyer une relance de paiement pour ${n} dossier(s) ?`]
};
const checkedFor = (act) => allResults.filter((r) => checkedResults.has(r.id) && BULK[act][0](r)).map((r) => r.id);

/* Seuls les dossiers affichés restent cochés : on n'agit jamais sur une ligne cachée par un filtre */
function renderBulk(list) {
  const visibles = new Set(list.map((r) => r.id));
  [...checkedResults].forEach((id) => { if (!visibles.has(id)) checkedResults.delete(id); });
  $('r-bulk').hidden = !checkedResults.size;
  $('r-bulk-text').textContent = `${checkedResults.size} dossier(s) coché(s)`;
  $('r-all').checked = list.length > 0 && checkedResults.size === list.length;
  document.querySelectorAll('[data-bulk]').forEach((b) => { if (b.dataset.bulk) b.disabled = !checkedFor(b.dataset.bulk).length; });
}

function exportResults(liste = visibleResults(), nom = 'LabConnect-resultats.csv') {
  downloadCsv(nom, [['N°', 'Patient', 'E-mail', 'Résultat', 'Analyse', 'Laboratoire', 'Médecin', 'Prélevé le', 'Étape', 'Hors norme', 'Frais (DT)', 'Paiement'],
    ...liste.map((r) => [r.id, r.patient, r.patientEmail, r.titre, r.analyse, r.labo, r.medecin, dayFr(r.dateAnalyse), RESULT_STATUS[r.etape][0], r.horsNorme, num(r.montant.toFixed(2)), PAY_STATUS[paiementDe(r)][0]])]);
}

const alerteHaute = (r) => r.alertes.some((a) => a.gravite === 'haute');

async function resultAction(id, act) {
  const r = allResults.find((x) => x.id === id);
  if (!r) return;
  try {
    if (act === 'view') return await openResultDetail(id);
    if (act === 'edit') return await openResultForm(id);
    if (act === 'delete') {
      if (!await ask(`Le résultat « ${r.titre} » de ${r.patient} sera supprimé définitivement.`, 'Supprimer')) return;
      await send(`/api/admin/resultats/${id}`, 'DELETE', { confirm: 'SUPPRIMER' });
    } else {
      if (act === 'confirmer-critique' && !await ask('Confirmez-vous avoir vérifié la valeur critique de ce résultat ?')) return;
      if (act === 'valider' && alerteHaute(r) && !await ask(`Saisie à vérifier :\n\n${r.alertes.map((a) => `• ${a.message}`).join('\n')}\n\nValider quand même ?`, 'Valider')) return;
      if (act === 'publier' && aConfirmer(r)) { notify('Confirmez d’abord la valeur critique de ce résultat.', 'ko'); return; }
      if (act === 'publier' && !await ask(`Publier « ${r.titre} » ? ${r.patient} recevra une notification.`, 'Publier')) return;
      await send(`/api/admin/resultats/${id}/${act}`, 'POST');
    }
    $('result-detail-modal').hidden = true;
    await loadResults();
    if (act === 'delete') load();   /* le rendez-vous redevient modifiable */
    notify({ valider: 'Résultat validé.', publier: 'Résultat publié : le patient est prévenu.', 'confirmer-critique': 'Valeur critique confirmée.', delete: 'Résultat supprimé.' }[act], 'ok');
  } catch (err) { showError(err); }
}

/* ---------- Détail ---------- */
const etatBadge = (v) => badge(v.etat === 'normal' ? ['Normal', 'confirme']
  : [`${v.etat === 'critique' ? 'Critique ' : ''}${v.niveau === 'faible' ? 'faible' : 'élevé'}`.replace(/^./, (c) => c.toUpperCase()), v.etat === 'critique' ? 'annule' : 'attente']);
const reference = (v) => (v.refMin !== null && v.refMax !== null ? `${num(v.refMin)} – ${num(v.refMax)}` : v.refMin !== null ? `min ${num(v.refMin)}` : v.refMax !== null ? `max ${num(v.refMax)}` : '—');

async function openResultDetail(id) {
  const { resultat: r, historique, comparaison } = await api(`/api/admin/resultats/${id}`);
  const ligne = allResults.find((x) => x.id === id) || { ...r, etape: r.statut, alertes: [] };
  $('rd-title').textContent = r.titre;
  $('rd-body').innerHTML = `
    <p>${badge(RESULT_STATUS[r.statut])} ${resultFlags(r)} ${r.statut === 'publie' ? badge(r.paye ? ['Payé', 'confirme'] : ['À payer', 'attente']) : ''}</p>
    <p class="res-meta"><b>${esc(r.patient)}</b> · ${esc(r.patientEmail)}<br>${esc(r.analyse)} · ${esc(r.labo)} · prélevé le ${dayFr(r.dateAnalyse)}<br>
      ${esc(r.medecin)} · frais : <b>${esc(money(r.montant))}</b></p>
    ${ligne.alertes.map((a) => `<p class="refusal-note">⚠ ${esc(a.message)}</p>`).join('')}
    ${r.valeurs.length ? `<div class="table-wrap"><table><thead><tr><th>Paramètre</th><th>Valeur</th><th>Référence</th><th>État</th><th>Précédent</th></tr></thead><tbody>
      ${r.valeurs.map((v) => `<tr><td><b>${esc(v.parametre)}</b></td><td>${num(v.valeur)} ${esc(v.unite)}</td><td>${reference(v)}</td><td>${etatBadge(v)}</td>
        <td>${v.precedent ? `${num(v.precedent.valeur)}<small>${dayFr(v.precedent.date)}</small>` : '—'}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${compareTable(comparaison)}
    <h4>Compte rendu</h4><p class="res-text">${esc(r.compteRendu)}</p>
    ${r.correction ? `<h4>Correction en attente</h4><p><b>${esc(r.correction.titre)}</b> · ${esc(r.correction.medecin)}</p><p class="res-text">${esc(r.correction.compteRendu)}</p>` : ''}
    <h4>Historique</h4><ul class="res-list">${historique.map((h) => `<li>${dateTime(h.createdAt)} · <b>${esc(auditLabel(h.action))}</b> · ${esc(h.details)}${h.user ? ` · ${esc(h.user)}` : ''}</li>`).join('')}</ul>`;
  $('rd-actions').innerHTML = resultActions(ligne).replace(/<button[^>]*data-ract="view".*?<\/button>/, '')
    + (r.statut === 'publie' ? `<a class="act edit" href="/api/admin/resultats/${id}/pdf" target="_blank" rel="noopener">PDF</a>` : '');
  $('result-detail-modal').hidden = false;
}

/* ---------- Saisie ---------- */
const VALUE_FIELDS = [['parametre', 'Paramètre'], ['valeur', 'Valeur'], ['unite', 'Unité'], ['refMin', 'Réf. min'], ['refMax', 'Réf. max'], ['critiqueMin', 'Critique min'], ['critiqueMax', 'Critique max']];

function addValueRow(v = {}) {
  const row = document.createElement('div');
  row.className = 'value-row';
  row.innerHTML = VALUE_FIELDS.map(([k, label]) =>
    `<label>${label}<input data-k="${k}" ${k === 'parametre' || k === 'unite' ? `maxlength="${k === 'unite' ? 20 : 80}"` : 'inputmode="decimal"'} value="${esc(k in v ? num(v[k]) : '')}"></label>`).join('')
    + '<button type="button" class="act del" aria-label="Retirer cette valeur">&times;</button><div class="value-state"></div>';
  $('fr-values').append(row);
}

const readValues = () => [...$('fr-values').children].map((row) =>
  Object.fromEntries([...row.querySelectorAll('input')].map((i) => [i.dataset.k, i.value.trim()])));

/* État de chaque valeur pendant la saisie. Le serveur applique les mêmes règles que pour le patient. */
let previewTimer = null, previewCall = 0;
const previewValues = (valeurs) => send('/api/admin/resultats/apercu', 'POST', { valeurs });
async function showValueStates() {
  const rows = [...$('fr-values').children], valeurs = readValues();
  const pretes = rows.map((_, i) => i).filter((i) => valeurs[i].parametre.length > 1 && valeurs[i].valeur !== '');
  const appel = ++previewCall;
  rows.forEach((row) => { row.querySelector('.value-state').innerHTML = ''; });
  if (!pretes.length) return;
  try {
    const { etats } = await previewValues(pretes.map((i) => valeurs[i]));
    if (appel === previewCall) pretes.forEach((i, n) => { rows[i].querySelector('.value-state').innerHTML = etatBadge(etats[n]); });
  } catch { /* saisie incomplète : l'erreur s'affiche à l'enregistrement */ }
}
function previewSoon() { clearTimeout(previewTimer); previewTimer = setTimeout(showValueStates, 350); }

async function generateReport() {
  const valeurs = openedResult && openedResult.statut === 'publie' ? openedResult.valeurs : readValues().filter((v) => v.valeur !== '');
  $('fr-err').textContent = valeurs.length ? '' : 'Saisissez au moins une valeur pour rédiger le compte rendu.';
  if (!valeurs.length || ($('fr-report').value.trim() && !await ask('Remplacer le compte rendu actuel ?', 'Remplacer'))) return;
  try { $('fr-report').value = (await previewValues(valeurs)).compteRendu; } catch (err) { $('fr-err').textContent = err.message; }
}

/* Prix saisi : mêmes limites que le serveur */
const PRIX_INVALIDE = 'Le prix doit être compris entre 0,50 DT et 1 000 DT, avec deux décimales au plus.';
const prixValide = (texte) => /^\d+([.,]\d{1,2})?$/.test(texte) && Number(texte.replace(',', '.')) >= 0.5 && Number(texte.replace(',', '.')) <= 1000;

/* Contrôle avant l'envoi ; le serveur refait les mêmes vérifications */
function checkResultForm(d) {
  if (!openedResult && !d.analyseId) return 'Choisissez l’analyse concernée.';
  if (!d.labId) return 'Choisissez un laboratoire.';
  if ('patientId' in d && !d.patientId) return 'Choisissez un patient.';
  if ('patientId' in d && !d.date) return 'Indiquez la date du prélèvement.';
  if (d.titre.length < 3) return 'Le titre doit contenir au moins 3 caractères.';
  if (!d.medecin) return 'Choisissez le médecin responsable, ou ajoutez-le avec « + Médecin ».';
  if (d.compteRendu.length < 5) return 'Le compte rendu doit contenir au moins 5 caractères.';
  if (!prixValide(d.montant)) return PRIX_INVALIDE;
  for (const v of d.valeurs) {
    if (v.parametre.length < 2) return 'Chaque valeur mesurée doit avoir un paramètre.';
    if (v.valeur === '') return `Saisissez la valeur de « ${v.parametre} », ou retirez la ligne.`;
    const faux = ['valeur', 'refMin', 'refMax', 'critiqueMin', 'critiqueMax'].find((k) => v[k] !== '' && !/^-?\d+([.,]\d+)?$/.test(v[k]));
    if (faux) return `« ${v.parametre} » : ${v[faux]} n’est pas un nombre.`;
  }
  return '';
}

/* Analyse choisie : un prélèvement en attente, ou une analyse du menu Analyses (valeur « a12 ») pour un patient à choisir */
function selectedAnalysis() {
  const v = $('fr-source').value;
  if (!v.startsWith('a')) return pendingAnalyses[v];
  const a = allAnalyses.find((x) => x.id === Number(v.slice(1)));
  return a && { nouveau: true, analyseId: a.id, analyse: a.name, date: $('fr-date').value };
}
const optionList = (items, premier) => `<option value="">${premier}</option>` + items.map(([id, nom]) => `<option value="${Number(id)}">${esc(nom)}</option>`).join('');
const autoTitle = (a) => `${a.analyse} du ${dayFr(a.date)}`;

function fillSources() {
  $('fr-lab').dataset.choisi = '';
  const attente = pendingAnalyses.map((a, i) => `<option value="${i}">${esc(`${a.patient} · ${a.analyse} · ${dayFr(a.date)} · ${a.labo}`)}</option>`).join('');
  const catalogue = allAnalyses.filter((a) => a.active !== false).map((a) => `<option value="a${Number(a.id)}">${esc(a.name)}</option>`).join('');
  $('fr-source').innerHTML = `${attente ? `<optgroup label="Prélevées, en attente de résultat">${attente}</optgroup>` : ''}<optgroup label="Menu Analyses, pour un patient à choisir">${catalogue}</optgroup>`;
  $('fr-patient').innerHTML = optionList(allUsers.filter((u) => u.role !== 'admin').map((u) => [u.id, `${u.name} (${u.email})`]), 'Choisir un patient');
  $('fr-date').value = $('fr-date').max = todayIsoLocal();
}

/* Laboratoires actifs du menu Laboratoires, plus celui du rendez-vous (courant), choisi d'avance.
   Ceux qui proposent l'analyse choisie viennent en premier, avec leur prix. */
const analyseDuLabo = (l, analyseId) => (l.analyses || []).find((x) => x.id === analyseId);
function fillLabs(analyseId, courant = '') {
  const actifs = allLabs.filter((l) => l.active !== false || l.id === courant);
  const groupe = (label, labos) => (labos.length ? `<optgroup label="${label}">${labos.map((l) => {
    const a = analyseDuLabo(l, analyseId);
    return `<option value="${Number(l.id)}">${esc(`${l.name} – ${l.city}${a ? ` (${money(a.price)})` : ''}`)}</option>`;
  }).join('')}</optgroup>` : '');
  $('fr-lab').innerHTML = '<option value="">Choisir un laboratoire</option>'
    + groupe('Proposent cette analyse', actifs.filter((l) => analyseDuLabo(l, analyseId))) + groupe('Autres laboratoires', actifs.filter((l) => !analyseDuLabo(l, analyseId)));
  $('fr-lab').value = String(courant);
}

/* Prix du laboratoire choisi, s'il propose cette analyse */
function proposePrice() {
  const labo = allLabs.find((l) => l.id === Number($('fr-lab').value));
  const a = labo && analyseDuLabo(labo, (openedResult || selectedAnalysis()).analyseId);
  if (a) $('fr-amount').value = num(Number(a.price).toFixed(2));
}

function chooseSource() {
  const a = selectedAnalysis();
  $('fr-new').hidden = !a || !a.nouveau;
  if (!a) return;
  /* Entre deux analyses du menu, le laboratoire déjà choisi est gardé */
  fillLabs(a.analyseId, a.nouveau ? Number($('fr-lab').dataset.choisi) || '' : a.labId);
  $('fr-title-input').value = autoTitle(a);
  $('fr-amount').value = a.nouveau ? '' : num(a.prix.toFixed(2));
  if (a.nouveau) proposePrice();
  $('fr-values').replaceChildren();
  ((MODELES.find(([mot]) => mot.test(a.analyse)) || [])[1] || []).forEach(addValueRow);
  previewSoon();
}

async function openResultForm(id = null, preselect = null) {
  openedResult = id ? (await api(`/api/admin/resultats/${id}`)).resultat : null;
  const r = openedResult, publie = !!r && r.statut === 'publie';
  const source = publie && r.correction ? { ...r, ...r.correction } : r;
  $('fr-err').textContent = '';
  $('fr-title').textContent = publie ? 'Corriger un résultat publié' : r ? 'Modifier le résultat' : 'Nouveau résultat';
  $('fr-note').textContent = publie ? 'Le patient garde la version actuelle jusqu’à la publication de la correction. Les valeurs mesurées et le laboratoire ne changent plus ; le prix se change dans Paiements.' : '';
  $('fr-source-wrap').hidden = !!r;
  $('fr-lab').disabled = publie;
  if (r) { $('fr-new').hidden = true; fillLabs(r.analyseId, r.labId); } else fillSources();
  $('fr-title-input').value = r ? source.titre : '';
  $('fr-doctor').value = r ? source.medecin : '';
  $('fr-report').value = r ? source.compteRendu : '';
  $('fr-amount').value = r ? num(r.montant.toFixed(2)) : '';
  $('fr-amount').disabled = publie;
  $('fr-values').replaceChildren();
  if (r) r.valeurs.forEach(addValueRow);
  else {
    const index = preselect ? pendingAnalyses.findIndex((a) => a.rdvId === preselect) : 0;
    if (pendingAnalyses.length) $('fr-source').value = String(Math.max(0, index));
    chooseSource();
  }
  $('fr-values-wrap').hidden = publie;
  previewSoon();
  $('result-detail-modal').hidden = true;
  $('result-modal').hidden = false;
}

$('result-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = openedResult ? {} : selectedAnalysis() || {};
  const d = {
    rdvId: a.rdvId, analyseId: a.analyseId, labId: $('fr-lab').value, ...(a.nouveau ? { patientId: $('fr-patient').value, date: $('fr-date').value } : {}), titre: $('fr-title-input').value.trim(), medecin: $('fr-doctor').value.trim(),
    montant: $('fr-amount').value.trim(), compteRendu: $('fr-report').value.trim(), valeurs: readValues()
  };
  $('fr-err').textContent = checkResultForm(d);
  if ($('fr-err').textContent) return;
  const boutons = [$('fr-save'), $('fr-save-valid')];
  boutons.forEach((b) => { b.disabled = true; });
  try {
    const { resultat } = await send('/api/admin/resultats' + (openedResult ? `/${openedResult.id}` : ''), openedResult ? 'PATCH' : 'POST', d);
    $('result-modal').hidden = true;
    notify('Résultat enregistré.', 'ok');
    if (openedResult) await loadResults(); else await load();
    if (e.submitter && e.submitter.value === 'valider') {
      await loadResults();   /* pour connaître les alertes avant de valider */
      await resultAction(resultat.id, 'valider');
    }
  } catch (err) {
    $('fr-err').textContent = err.message;
  } finally {
    boutons.forEach((b) => { b.disabled = false; });
  }
});

/* ---------- Paiements ---------- */
const PAY_STATUS = { paye: ['Payé', 'confirme'], impaye: ['À encaisser', 'attente'], facturer: ['À facturer', 'role-user'] };
const paymentNote = (x) => (x.etat === 'paye' ? `le ${dateTime(x.payeLe)} (démonstration)` : x.etat === 'facturer' ? 'Après la publication' : x.relanceLe ? `Relancé le ${dateTime(x.relanceLe)}` : 'Jamais relancé');

function renderPayments() {
  const query = $('pq').value.trim().toLowerCase();
  const status = $('pst').value;
  const list = allPayments.filter((x) => (!status || status === x.etat) && (!query || `${x.patient} ${x.email} ${x.titre}`.toLowerCase().includes(query)));
  setBadge('tab-count-payments', allPayments.filter((x) => x.etat === 'impaye').length);
  $('empty-payments').style.display = list.length ? 'none' : 'block';
  $('rows-payments').innerHTML = list.map((x) => `
    <tr>
      <td><b>${esc(x.patient)}</b><small>${esc(x.email)}</small></td>
      <td>${esc(x.titre)}<small>${x.publieLe ? `Publié le ${dateTime(x.publieLe)}` : 'Pas encore publié'}</small></td>
      <td class="nowrap"><b>${esc(money(x.montant))}</b></td>
      <td>${badge(PAY_STATUS[x.etat])}<small>${paymentNote(x)}</small></td>
      <td><div class="acts"><button type="button" class="act" data-pay="${x.id}">Voir</button>
        ${x.etat !== 'impaye' ? '' : `<button type="button" class="act warn" data-remind="${x.id}">Relancer</button>`}</div></td>
    </tr>`).join('');
}

/* Fenêtre « Voir » d'un paiement : tout est en lecture seule, sauf le prix tant que rien n'est payé */
let openedPayment = null;
function openPayment(id) {
  const x = openedPayment = allPayments.find((p) => p.id === id);
  if (!x) return;
  const paye = x.etat === 'paye';
  $('pm-body').innerHTML = `<p><b>${esc(x.titre)}</b> ${badge(PAY_STATUS[x.etat])}</p>
    <p class="res-meta">${esc(x.patient)} · ${esc(x.email)}<br>${x.publieLe ? `Publié le ${dateTime(x.publieLe)}` : 'Pas encore publié'} · ${esc(paymentNote(x))}</p>`;
  $('pm-amount').value = num(x.montant.toFixed(2));
  $('pm-amount').disabled = paye;
  $('pm-save').hidden = paye;
  $('pm-note').textContent = paye ? 'Déjà payé : le prix ne peut plus changer.' : x.etat === 'impaye' ? 'Le patient sera prévenu du nouveau prix.' : 'Le patient verra ce prix à la publication.';
  $('pm-err').textContent = '';
  $('pay-modal').hidden = false;
}
$('pm-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const montant = $('pm-amount').value.trim();
  $('pm-err').textContent = prixValide(montant) ? '' : PRIX_INVALIDE;
  if ($('pm-err').textContent) return;
  $('pm-save').disabled = true;
  try {
    await send(`/api/admin/paiements/${openedPayment.id}`, 'PATCH', { montant });
    $('pay-modal').hidden = true;
    notify('Prix modifié.', 'ok');
    await loadResults();
  } catch (err) {
    $('pm-err').textContent = err.message;
  } finally {
    $('pm-save').disabled = false;
  }
});
['pm-close', 'pm-cancel'].forEach((id) => $(id).addEventListener('click', () => { $('pay-modal').hidden = true; }));

/* Ouvre la liste des dossiers, déjà filtrée */
function openResults(status = '', query = '') {
  $('rq').value = query;
  $('rst').value = status;
  $('rpay').value = '';
  $('rdoc').value = '';
  showResultView('res-list');
  switchTab('results');
  renderResults();
}

/* ---------- Événements ---------- */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-ract]');
  if (b) { resultAction(Number(b.dataset.rid), b.dataset.ract); return; }
  const paiement = e.target.closest('[data-pay]');
  if (paiement) { openPayment(Number(paiement.dataset.pay)); return; }
  const relance = e.target.closest('[data-remind]');
  if (relance) {
    relance.disabled = true;
    try { await send(remindUrl(relance.dataset.remind), 'POST'); await loadResults(); notify('Relance envoyée au patient.', 'ok'); } catch (err) { relance.disabled = false; showError(err); }
    return;
  }
  const voir = e.target.closest('[data-show-results]');
  if (voir) { openResults('', voir.dataset.showResults); return; }
  const etape = e.target.closest('[data-open-results]');
  if (etape) { openResults(etape.dataset.openResults); return; }
  const reglement = e.target.closest('[data-open-payments]');
  if (reglement) { $('pq').value = ''; $('pst').value = reglement.dataset.openPayments; switchTab('payments'); renderPayments(); return; }
  const lot = e.target.closest('[data-bulk]');
  if (lot) {
    const act = lot.dataset.bulk;
    if (!act) { checkedResults.clear(); renderResults(); return; }
    const ids = checkedFor(act);
    runBatch(ids, BULK[act][1], BULK[act][2](ids.length)).catch(showError);
    return;
  }
  const nouveau = e.target.closest('[data-new-result]');
  if (nouveau) openResultForm(null, Number(nouveau.dataset.newResult) || null).catch(showError);
});
$('fr-source').addEventListener('change', chooseSource);
$('fr-lab').addEventListener('change', () => { $('fr-lab').dataset.choisi = $('fr-lab').value; proposePrice(); });
$('fr-date').addEventListener('change', () => {
  const a = selectedAnalysis();
  if ($('fr-title-input').value.startsWith(`${a.analyse} du `)) $('fr-title-input').value = autoTitle(a);
});
$('fr-add').addEventListener('click', () => addValueRow());
$('fr-values').addEventListener('click', (e) => { if (e.target.closest('button')) { e.target.closest('.value-row').remove(); previewSoon(); } });
$('fr-values').addEventListener('input', previewSoon);
$('fr-generate').addEventListener('click', generateReport);
$('rows-results').addEventListener('change', (e) => {
  const id = Number(e.target.dataset.check);
  if (e.target.checked) checkedResults.add(id); else checkedResults.delete(id);
  renderBulk(visibleResults());
});
$('r-all').addEventListener('change', (e) => {
  checkedResults.clear();
  if (e.target.checked) visibleResults().forEach((r) => checkedResults.add(r.id));
  renderResults();
});
$('r-csv').addEventListener('click', () => exportResults());
['rd-close', 'rd-ok'].forEach((id) => $(id).addEventListener('click', () => { $('result-detail-modal').hidden = true; }));
['fr-close', 'fr-cancel'].forEach((id) => $(id).addEventListener('click', () => { $('result-modal').hidden = true; }));
$('rq').addEventListener('input', renderResults);
['rst', 'rpay', 'rdoc'].forEach((id) => $(id).addEventListener('change', renderResults));
$('pq').addEventListener('input', renderPayments);
$('pst').addEventListener('change', renderPayments);
