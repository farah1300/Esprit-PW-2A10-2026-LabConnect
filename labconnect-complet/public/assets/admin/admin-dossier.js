/* ============================================================
   LabConnect – Administration : dossier complet d'un patient
   Ouvert par tout bouton [data-dossier="id du patient"]. Résultats et paiements viennent de allResults
   (admin-resultats.js) ; coordonnées, rendez-vous et évolution viennent du serveur.
   ============================================================ */
'use strict';

let dossierId = null;
const resultatsDuPatient = () => allResults.filter((r) => r.patientId === dossierId).sort((a, b) => b.dateAnalyse.localeCompare(a.dateAnalyse) || b.id - a.id);
const impayesDuPatient = () => resultatsDuPatient().filter((r) => paiementDe(r) === 'impaye');

function dossierTable(titres, lignes, vide) {
  return lignes.length ? `<div class="table-wrap"><table><thead><tr>${titres.map((t) => `<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${lignes.join('')}</tbody></table></div>` : `<p class="muted">${vide}</p>`;
}

function renderDossier({ patient: p, series }) {
  const resultats = resultatsDuPatient();
  const total = (etat) => money(resultats.filter((r) => paiementDe(r) === etat).reduce((s, r) => s + r.montant, 0));
  const tuile = (nom, valeur) => `<div><small>${nom}</small>${esc(valeur)}</div>`;
  $('do-title').textContent = `Dossier de ${p.name}`;
  $('do-body').innerHTML = `
    <p class="res-meta">${esc(p.email)}${p.phone ? ` · ${esc(p.phone)}` : ''} · inscrit le ${new Date(p.createdAt).toLocaleDateString('fr-FR')} ${badge(p.active ? ['Compte actif', 'confirme'] : ['Compte désactivé', 'annule'])}</p>
    <div class="do-stats">${tuile('Résultats', resultats.length)}${tuile('Publiés', resultats.filter((r) => r.statut === 'publie').length)}${tuile('Avec hors norme', resultats.filter((r) => r.horsNorme).length)}
      ${tuile('Payé', total('paye'))}${tuile('À payer', total('impaye'))}${tuile('À facturer', total('facturer'))}</div>
    <h4>Dernières valeurs</h4>
    ${dossierTable(['Paramètre', 'Dernière valeur', 'Référence', 'État', 'Tendance'], series.map((s) => {
      const d = s.points[s.points.length - 1], t = s.prevision;
      return `<tr><td><b>${esc(s.parametre)}</b><small>${s.points.length} mesure(s)</small></td><td class="nowrap">${num(d.valeur)} ${esc(s.unite)}<small>${dayFr(d.date)}</small></td><td class="nowrap">${reference(s)}</td><td>${etatBadge(d)}</td>
        <td>${t.risque === 'aucun' ? '' : badge(t.risque === 'alerte' ? ['Alerte', 'annule'] : ['À surveiller', 'attente'])}<small>${esc(t.message)}</small></td></tr>`;
    }), 'Aucune valeur publiée.')}
    <h4>Résultats et paiements</h4>
    ${dossierTable(['Résultat', 'Étape', 'Paiement', 'Actions'], resultats.map((r) => `<tr><td><b>${esc(r.titre)}</b><small>Prélevé le ${dayFr(r.dateAnalyse)} · ${esc(r.labo)}</small><small>${esc(r.medecin)}</small></td>
      <td>${badge(RESULT_STATUS[r.statut])} ${resultFlags(r)}</td><td class="nowrap"><b>${esc(money(r.montant))}</b><small>${PAY_STATUS[paiementDe(r)][0]}${r.payeLe ? ` le ${dateTime(r.payeLe)}` : ''}</small></td>
      <td><div class="acts">${resultActions(r, true)}${r.statut === 'publie' ? `<a class="act edit" href="/api/admin/resultats/${r.id}/pdf" target="_blank" rel="noopener">PDF</a>` : ''}</div></td></tr>`), 'Aucun résultat.')}
    <h4>Rendez-vous</h4>
    ${dossierTable(['Date', 'Laboratoire', 'Analyses', 'Statut'], p.appointments.sort((a, b) => b.date.localeCompare(a.date)).map((a) => `<tr><td class="nowrap">${dayFr(a.date)}<small>${esc(a.time || '')}</small></td><td>${esc(a.labo)}</td><td>${esc(a.exam)}</td><td>${badge([a.status, statusClasses[a.status] || ''])}</td></tr>`), 'Aucun rendez-vous.')}`;
  $('do-remind').hidden = !impayesDuPatient().length;
}

async function openDossier(id) {
  dossierId = id;
  const d = await api(`/api/admin/resultats/dossier/${id}`);
  if (dossierId !== id) return;   /* fermé, ou un autre dossier ouvert entre-temps */
  renderDossier(d);
  $('dossier-modal').hidden = false;
}

/* Après une action (valider, publier, relancer…) le dossier ouvert se met à jour */
function refreshDossier() {
  if (dossierId && !$('dossier-modal').hidden) openDossier(dossierId).catch(showError);
}
function closeDossier() { dossierId = null; $('dossier-modal').hidden = true; }

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-dossier]');
  if (b) openDossier(Number(b.dataset.dossier)).catch(showError);
});
['do-close', 'do-ok'].forEach((id) => $(id).addEventListener('click', closeDossier));
$('do-csv').addEventListener('click', () => exportResults(resultatsDuPatient(), `LabConnect-dossier-${dossierId}.csv`));
$('do-remind').addEventListener('click', () => {
  const ids = impayesDuPatient().map((r) => r.id);
  runBatch(ids, remindUrl, `Envoyer une relance à ce patient pour ${ids.length} résultat(s) impayé(s) ?`).catch(showError);
});
