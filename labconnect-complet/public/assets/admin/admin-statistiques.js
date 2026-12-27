/* ============================================================
   LabConnect – Administration : statistiques des résultats et des paiements
   Chargé après admin.js et admin-resultats.js, dont il réutilise $, api, esc, money, num, badge et renderBars.
   ============================================================ */
'use strict';

let resultStats = null;
const COLORS = { attente: '#E8C07A', valide: '#68A8E0', ok: '#6EE7A8', critique: '#F29AA8' };
const percent = (v) => (v === null ? '—' : `${num(v)} %`);
const monthLabel = (m) => new Date(`${m}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
const delayLabel = (min) => (min === null ? '—' : min < 60 ? `${num(Math.round(min))} min` : min < 2880 ? `${num(Math.round(min / 6) / 10)} h` : `${num(Math.round(min / 144) / 10)} j`);

/* ---------- Dossiers / Circuit / Par patient / Statistiques ---------- */
function showResultView(id) {
  $('res-seg').querySelectorAll('button').forEach((b) => {
    $(b.dataset.resView).hidden = b.dataset.resView !== id;
    b.classList.toggle('on', b.dataset.resView === id);
    b.setAttribute('aria-pressed', String(b.dataset.resView === id));
  });
}

/* ---------- Graphiques ---------- */
function renderDonut(id, items, format = String) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) { $(id).innerHTML = '<small class="muted">Aucune donnée.</small>'; return; }
  let debut = 0;
  const parts = items.map((i) => { const a = debut; debut += (i.value / total) * 100; return `${i.color} ${a}% ${debut}%`; });
  $(id).innerHTML = `<div class="donut"><i style="background:conic-gradient(${parts.join(',')})" aria-hidden="true"></i><ul>${items.map((i) =>
    `<li><span style="background:${i.color}"></span>${esc(i.label)} : <b>${esc(format(i.value))}</b> (${Math.round((i.value * 100) / total)} %)</li>`).join('')}</ul></div>`;
}

function renderColumns(id, rows, label, every = 1, format = String) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  $(id).innerHTML = rows.some((r) => r.count) ? `<div class="cols">${rows.map((r, i) =>
    `<div title="${esc(label(r.label))} : ${esc(format(r.count))}"><b>${r.count ? esc(format(r.count)) : ''}</b><i style="height:${(r.count / max) * 75}%"></i><small>${i % every ? '&nbsp;' : esc(label(r.label))}</small></div>`).join('')}</div>`
    : '<small class="muted">Aucune donnée.</small>';
}

/* Valeurs critiques : Statistiques */
function renderCritical(zone, critiques) {
  zone.querySelector('[data-liste="critiques"]').innerHTML = critiques.map((x) => listRow({
    ton: 'rouge', nom: x.patient, titre: x.patient, note: `${x.titre} · ${x.valeurs.join(' · ')}`, etiquette: ['Critique', 'annule'],
    action: `<button type="button" class="act edit" data-rid="${x.id}" data-ract="view">Ouvrir</button>`
  })).join('') || emptyRow('Aucune valeur critique à confirmer.');
}

/* Patients à suivre : Vue d'ensemble (tout) et Statistiques (selon les filtres) */
function renderFollowUp(zone, patients) {
  zone.querySelector('[data-liste="suivre"]').innerHTML = patients.map((x) => listRow({
    ton: x.risque === 'alerte' ? 'rouge' : 'jaune', nom: x.patient, titre: `${x.patient} · ${x.parametre}`, note: x.message, etiquette: x.risque === 'alerte' ? ['Alerte', 'annule'] : ['À surveiller', 'attente'],
    action: `<button type="button" class="act edit" data-dossier="${x.patientId}">Voir le dossier</button>`
  })).join('') || emptyRow('Aucune tendance inquiétante.');
}

/* Comparaison d'un résultat avec les autres (fenêtre de détail) */
function compareTable(rows) {
  const utiles = rows.filter((r) => r.effectif > 1);
  if (!utiles.length) return '';
  return `<h4>Comparaison avec les résultats publiés</h4><div class="table-wrap"><table><thead><tr><th>Paramètre</th><th>Moyenne</th><th>Médiane</th><th>Min – max</th><th>Écart-type</th><th>Rang</th><th>Hors norme</th></tr></thead><tbody>${utiles.map((r) =>
    `<tr><td><b>${esc(r.parametre)}</b><small>${r.effectif} mesures, ${r.patients} patient(s)</small></td><td>${num(r.moyenne)} ${esc(r.unite)}</td><td>${num(r.mediane)}</td><td>${num(r.min)} – ${num(r.max)}</td><td>${num(r.ecartType)}</td><td>${r.centile} / 100</td><td>${percent(r.tauxHorsNorme)}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- Chargement ---------- */
function fillSelect(id, values, all) {
  const choix = $(id).value;
  $(id).innerHTML = `<option value="">${all}</option>` + values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  $(id).value = values.includes(choix) ? choix : '';
}

async function loadResultStats() {
  const f = { du: $('st-du').value, au: $('st-au').value, analyse: $('st-analyse').value, medecin: $('st-medecin').value };
  $('st-err').textContent = f.du && f.au && f.du > f.au ? 'La date de début doit précéder la date de fin.' : '';
  if ($('st-err').textContent) return;
  try {
    const { stats: s } = await api('/api/admin/resultats/stats?' + new URLSearchParams(Object.entries(f).filter(([, v]) => v)));
    resultStats = s;
    fillSelect('st-analyse', s.filtres.analyses, 'Toutes les analyses');
    fillSelect('st-medecin', s.filtres.medecins, 'Tous les médecins');
    const set = (id, v) => { $(id).textContent = v; };
    set('st-total', s.total);
    set('st-delai', delayLabel(s.delaiMinutes));
    set('st-delai-note', `De la saisie à la validation, ${s.valides} résultat(s)`);
    set('st-anormal', percent(s.anormal.taux));
    set('st-anormal-note', `${s.anormal.anormaux} sur ${s.anormal.total} avec des valeurs mesurées`);
    renderDonut('st-statuts', [
      { label: 'Brouillons', value: s.statuts.brouillon, color: COLORS.attente }, { label: 'Validés', value: s.statuts.valide, color: COLORS.valide }, { label: 'Publiés', value: s.statuts.publie, color: COLORS.ok }]);
    renderColumns('st-mois', s.parMois, monthLabel, Math.ceil(s.parMois.length / 6));
    renderDonut('st-valeurs', [
      { label: 'Normales', value: s.valeurs.normal, color: COLORS.ok }, { label: 'Hors norme', value: s.valeurs.anormal, color: COLORS.attente }, { label: 'Critiques', value: s.valeurs.critique, color: COLORS.critique }]);
    renderBars('st-parametres', s.horsNormeParParametre.map((x) => ({ label: `${x.label} (sur ${x.total} mesures)`, count: x.count })));
    renderCritical($('res-stats'), s.critiquesAConfirmer);
    renderFollowUp($('res-stats'), s.patientsASuivre);
    renderBars('st-medecins', s.parMedecin);
  } catch (err) {
    if (err.message !== '401') $('st-err').textContent = err.message;
  }
}

/* ---------- Paiements ---------- */
function renderPaymentStats(s) {
  const set = (id, v) => { $(id).textContent = v; };
  set('p-paid', money(s.paye.montant));
  set('p-paid-note', `${s.paye.nombre} paiement(s)`);
  set('p-due', money(s.impaye.montant));
  set('p-due-note', `${s.impaye.nombre} résultat(s) publié(s) impayé(s)`);
  set('p-next', money(s.facturer.montant));
  set('p-next-note', `${s.facturer.nombre} résultat(s) pas encore publié(s)`);
  set('p-rate', percent(s.recouvrement));
  set('p-avg', `Paiement moyen : ${money(s.panierMoyen)}`);
  renderDonut('p-split', [{ label: 'Encaissé', value: s.paye.montant, color: COLORS.ok }, { label: 'À encaisser', value: s.impaye.montant, color: COLORS.attente }, { label: 'À facturer', value: s.facturer.montant, color: COLORS.valide }], money);
  renderColumns('p-months', s.parMois, monthLabel, 1, (v) => num(v.toFixed(2)));
}

/* Même traitement que les actions groupées de Résultats */
function remindAll() {
  const ids = allPayments.filter((x) => x.etat === 'impaye').map((x) => x.id);
  runBatch(ids, remindUrl, `Envoyer une relance pour ${ids.length} résultat(s) impayé(s) ?`).catch(showError);
}

function exportPayments() {
  downloadCsv('LabConnect-paiements.csv', [['N°', 'Résultat', 'Patient', 'E-mail', 'Montant (DT)', 'État', 'Publié le', 'Payé le', 'Dernière relance'],
    ...allPayments.map((x) => [x.id, x.titre, x.patient, x.email, num(x.montant.toFixed(2)), PAY_STATUS[x.etat][0], ...[x.publieLe, x.payeLe, x.relanceLe].map((d) => (d ? dateTime(d) : ''))])]);
}

/* ---------- Export ---------- */
function downloadCsv(nom, lignes) {
  /* L'apostrophe empêche Excel d'exécuter un texte commençant par = + - @ */
  const cellule = (c) => `"${String(c).replace(/^(?=[=+\-@])/, "'").replace(/"/g, '""')}"`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + lignes.map((l) => l.map(cellule).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportCsv() {
  const s = resultStats;
  if (!s) return;
  const lignes = [['Indicateur', 'Valeur'], ['Résultats au total', s.total], ['Brouillons', s.statuts.brouillon], ['Validés', s.statuts.valide], ['Publiés', s.statuts.publie],
    ['Délai moyen de validation (min)', num(s.delaiMinutes)], ['Hors norme (%)', num(s.anormal.taux)],
    ['Valeurs normales', s.valeurs.normal], ['Valeurs hors norme', s.valeurs.anormal], ['Valeurs critiques', s.valeurs.critique],
    [], ['Mois', 'Résultats'], ...s.parMois.map((r) => [r.label, r.count]), [], ['Paramètre', 'Mesures hors norme', 'Mesures'], ...s.horsNormeParParametre.map((r) => [r.label, r.count, r.total]),
    [], ['Médecin', 'Résultats validés'], ...s.parMedecin.map((r) => [r.label, r.count])];
  downloadCsv('LabConnect-statistiques.csv', lignes);
}

$('res-seg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  showResultView(b.dataset.resView);
  if (b.dataset.resView === 'res-stats') loadResultStats();
});
$('st-form').addEventListener('submit', (e) => { e.preventDefault(); loadResultStats(); });
$('st-reset').addEventListener('click', () => { $('st-form').querySelectorAll('input, select').forEach((c) => { c.value = ''; }); loadResultStats(); });
$('st-csv').addEventListener('click', exportCsv);
$('p-remind-all').addEventListener('click', remindAll);
$('p-csv').addEventListener('click', exportPayments);
