/* ============================================================
   LabConnect – Administration : résultats et paiements dans la Vue d'ensemble, et liste par patient
   Chargé en dernier. Les données viennent de loadResults() (admin-resultats.js).
   ============================================================ */
'use strict';

/* ---------- Vue d'ensemble ---------- */
function renderSynthese(stats) {
  const urgents = allResults.filter((r) => r.etape !== 'publie').sort(parPriorite).slice(0, 5);
  $('dash-todo').innerHTML = urgents.map((r) => listRow({
    ton: { 'p-haute': 'rouge', 'p-moyenne': 'jaune' }[urgence(r)] || 'bleu', nom: r.patient, titre: r.titre, note: [r.patient, ...r.priorite.raisons].join(' · '),
    etiquette: r.etape === 'valide' ? ['À publier', 'role-user'] : ['À valider', 'attente'],
    action: `<button type="button" class="act edit" data-rid="${r.id}" data-ract="view">Ouvrir</button>`
  })).join('') || emptyRow('Rien à traiter.');

  const activite = [
    ...allPayments.filter((x) => x.publieLe).map((x) => ({ quand: x.publieLe, paye: false, x })),
    ...allPayments.filter((x) => x.payeLe).map((x) => ({ quand: x.payeLe, paye: true, x }))
  ].sort((a, b) => b.quand.localeCompare(a.quand)).slice(0, 6);
  $('dash-activity').innerHTML = activite.map(({ quand, paye, x }) => listRow({
    ton: paye ? 'vert' : 'bleu', nom: x.patient, titre: x.titre, note: `${x.patient} · ${dateTime(quand)}${paye ? ` · ${money(x.montant)}` : ''}`,
    etiquette: paye ? PAY_STATUS.paye : ['Publié', 'role-user']
  })).join('') || emptyRow('Aucune activité.');

  renderFollowUp($('dash-results'), stats.patientsASuivre);
}

/* ---------- Par patient ---------- */
function patientRows() {
  const map = new Map();
  allResults.forEach((r) => {
    const p = map.get(r.patientId) || { id: r.patientId, nom: r.patient, email: r.patientEmail, nb: 0, hors: 0, du: 0, paye: 0, dernier: '' };
    p.nb += 1;
    p.hors += r.horsNorme;
    if (paiementDe(r) === 'impaye') p.du += r.montant;
    if (r.paye) p.paye += r.montant;
    if (r.dateAnalyse > p.dernier) p.dernier = r.dateAnalyse;
    map.set(r.patientId, p);
  });
  return [...map.values()].sort((a, b) => b.dernier.localeCompare(a.dernier));
}

function renderPatients() {
  const query = $('ptq').value.trim().toLowerCase(), filtre = $('ptf').value;
  const list = patientRows().filter((p) => (!filtre || p[filtre] > 0) && (!query || `${p.nom} ${p.email}`.toLowerCase().includes(query)));
  $('empty-patients').style.display = list.length ? 'none' : 'block';
  $('rows-patients').innerHTML = list.map((p) => `<tr><td><b>${esc(p.nom)}</b><small>${esc(p.email)}</small></td><td>${p.nb}</td>
    <td>${p.hors ? badge([`${p.hors} valeur(s)`, 'attente']) : '—'}</td><td class="nowrap">${p.du ? `<b>${esc(money(p.du))}</b>` : '—'}</td><td class="nowrap">${esc(money(p.paye))}</td>
    <td>${dayFr(p.dernier)}</td><td><button type="button" class="act edit" data-dossier="${p.id}">Voir le dossier</button></td></tr>`).join('');
}
$('ptq').addEventListener('input', renderPatients);
$('ptf').addEventListener('change', renderPatients);
