'use strict';

/* Back Office – Patients : dossiers agrégés (résultats, anomalies, reste dû) + fiche latérale. */
const PT = { patients: [], rows: [], risques: [], filtre: 'tous', q: '', tri: 'name', sens: 1 };

function agreger(refs, rows, risques) {
  return refs.patients.map((p) => {
    const res = rows.filter((r) => r.patientId === p.id);
    const impayes = res.filter((r) => r.statut === 'publie' && r.paiement === 'à payer');
    return {
      ...p, res, nb: res.length, publies: res.filter((r) => r.statut === 'publie').length,
      horsNorme: res.reduce((s, r) => s + (r.nbHorsNorme || 0), 0), critiques: res.filter((r) => r.critique).length,
      du: impayes.reduce((s, r) => s + r.montantCentimes, 0), nbImpayes: impayes.length,
      encaisse: res.filter((r) => r.paiement === 'payé').reduce((s, r) => s + r.montantCentimes, 0),
      dernier: res.map((r) => r.dateAnalyse).sort().at(-1) || '', risques: risques.filter((x) => x.patientId === p.id)
    };
  });
}

function visibles() {
  const n = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = n(PT.q);
  return PT.patients.filter((p) => {
    if (q && !n(p.name + ' ' + p.email).includes(q)) return false;
    if (PT.filtre === 'impayes') return p.du > 0;
    if (PT.filtre === 'risque') return p.risques.length > 0;
    if (PT.filtre === 'anormaux') return p.horsNorme > 0;
    if (PT.filtre === 'sans') return p.nb === 0;
    return true;
  }).sort((a, b) => {
    const x = a[PT.tri]; const y = b[PT.tri];
    return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * PT.sens;
  });
}

function afficher() {
  const liste = visibles();
  $('patients').replaceChildren(...liste.map((p) => {
    const tr = element('tr');
    const td = element('td');
    const person = element('div', undefined, 'person');
    const cell = element('div', undefined, 'cell-main');
    cell.append(element('strong', p.name), element('small', p.email));
    person.append(element('span', BO.initiales(p.name), 'av'), cell);
    td.append(person);
    const hn = element('td');
    hn.append(p.critiques ? element('span', p.critiques + ' critique(s)', 'badge critique') : p.horsNorme ? element('span', p.horsNorme + ' valeur(s)', 'badge alerte') : element('span', 'Normal', 'badge confirme'));
    if (p.risques.length) hn.append(document.createTextNode(' '), element('span', 'À surveiller', 'badge attente'));
    const du = element('td');
    du.append(p.du ? element('span', euros(p.du), 'amount') : element('span', '—', 'muted'));
    const act = element('td');
    const g = element('div', undefined, 'row-actions');
    g.append(button('Fiche', () => ouvrir(p.id), 'btn secondary sm'));
    act.append(g);
    tr.append(td, element('td', p.nb + ' (' + p.publies + ' publié' + (p.publies > 1 ? 's' : '') + ')'), hn, du, element('td', euros(p.encaisse)), element('td', p.dernier ? BO.dateFr(p.dernier) : '—'), act);
    return tr;
  }));
  $('p-empty').hidden = liste.length !== 0;
  document.querySelectorAll('th[data-psort]').forEach((th) => {
    th.classList.toggle('sort-asc', th.dataset.psort === PT.tri && PT.sens === 1);
    th.classList.toggle('sort-desc', th.dataset.psort === PT.tri && PT.sens === -1);
  });
}

function ouvrir(id) {
  const p = PT.patients.find((x) => x.id === id);
  if (!p) { BO.toast('Patient introuvable.', 'erreur'); return; }
  $('pd-title').textContent = p.name;
  $('pd-email').textContent = p.email;
  $('pd-av').textContent = BO.initiales(p.name);
  const body = $('pd-body');
  const meta = element('div', undefined, 'meta-grid');
  for (const [k, v] of [['Résultats', p.nb], ['Publiés', p.publies], ['Hors norme', p.horsNorme], ['Critiques', p.critiques], ['Encaissé', euros(p.encaisse)], ['Reste dû', euros(p.du)]]) {
    const it = element('div', undefined, 'meta-item');
    it.append(element('b', k), document.createTextNode(String(v)));
    meta.append(it);
  }
  body.replaceChildren(meta);
  for (const r of p.risques) {
    body.append(element('p', (r.risque === 'alerte' ? '⚠ ' : '') + r.parametre + ' : ' + r.message, r.risque === 'alerte' ? 'critical-banner' : 'feedback'));
  }
  body.append(element('h3', 'Résultats du patient'));
  const ul = element('ul', undefined, 'queue');
  for (const r of p.res.slice().sort((a, b) => (b.dateAnalyse || '').localeCompare(a.dateAnalyse || ''))) {
    const li = element('li');
    const main = element('div', undefined, 'q-main');
    main.append(element('strong', r.titre), element('small', r.analyse + ' · ' + BO.dateFr(r.dateAnalyse) + ' · ' + euros(r.montantCentimes)));
    const a = element('a', 'Ouvrir', 'btn secondary sm');
    a.href = routeUrl('/admin/resultats?ouvrir=' + r.id);
    li.append(main, BO.statutBadge(r), BO.paiementBadge(r), a);
    ul.append(li);
  }
  if (!p.res.length) ul.append(element('li', 'Aucun résultat pour ce patient.', 'empty'));
  body.append(ul);
  const actions = element('div', undefined, 'row-actions');
  const tous = element('a', 'Voir dans Résultats', 'btn secondary');
  tous.href = routeUrl('/admin/resultats?q=' + encodeURIComponent(p.email));
  actions.append(tous);
  const impayes = p.res.filter((r) => r.statut === 'publie' && r.paiement === 'à payer');
  if (impayes.length) {
    const relance = button('Relancer ' + impayes.length + ' impayé(s)', async () => {
      relance.disabled = true;
      const bilan = await Promise.allSettled(impayes.map((r) => api(BO.base + '/' + r.id + '/relancer', 'POST')));
      const ok = bilan.filter((b) => b.status === 'fulfilled').length;
      BO.toast(ok ? ok + ' relance(s) envoyée(s) à ' + p.name + '.' : (bilan[0].reason?.message || 'Relance impossible.'), ok ? 'ok' : 'erreur');
    }, 'btn');
    actions.append(relance);
  }
  body.append(actions);
  if (!$('patient-drawer').open) $('patient-drawer').showModal();
}

document.querySelectorAll('[data-pf]').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('[data-pf]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
  PT.filtre = t.dataset.pf;
  afficher();
}));
document.querySelectorAll('th[data-psort]').forEach((th) => th.addEventListener('click', () => {
  PT.sens = PT.tri === th.dataset.psort ? -PT.sens : 1;
  PT.tri = th.dataset.psort;
  afficher();
}));
$('p-q').addEventListener('input', () => {
  const v = $('p-q').value.trim();
  const err = v.length > 100 ? 'Recherche limitée à 100 caractères.' : '';
  $('p-q-error').textContent = err;
  $('p-q').classList.toggle('is-invalid', !!err);
  if (err) return;
  PT.q = v;
  afficher();
});
$('p-search').addEventListener('submit', (e) => e.preventDefault());
$('export-patients').addEventListener('click', () => {
  const lignes = [['Patient', 'E-mail', 'Résultats', 'Publiés', 'Hors norme', 'Critiques', 'Encaissé (€)', 'Reste dû (€)', 'Dernière analyse', 'À surveiller']];
  for (const p of visibles()) lignes.push([p.name, p.email, p.nb, p.publies, p.horsNorme, p.critiques, (p.encaisse / 100).toFixed(2), (p.du / 100).toFixed(2), p.dernier, p.risques.map((r) => r.parametre).join(', ')]);
  BO.csv('LabConnect-patients.csv', lignes);
  BO.toast('Liste des patients exportée.');
});

Promise.all([api(BO.base + '/references'), BO.resultats(true), api(BO.base + '/statistiques')]).then(([refs, rows, stats]) => {
  PT.patients = agreger(refs, rows, stats.patientsARisque || []);
  $('p-total').textContent = PT.patients.length;
  $('p-moyenne').textContent = PT.patients.length ? nombreFr(Math.round(rows.length / PT.patients.length * 10) / 10) : '0';
  const avecDu = PT.patients.filter((p) => p.du > 0);
  $('p-impayes').textContent = avecDu.length;
  $('p-impayes-note').textContent = euros(avecDu.reduce((s, p) => s + p.du, 0)) + ' à encaisser';
  $('p-risque').textContent = PT.patients.filter((p) => p.risques.length).length;
  afficher();
  const id = Number(new URLSearchParams(location.search).get('ouvrir'));
  if (Number.isInteger(id) && id > 0) ouvrir(id);
}).catch((e) => BO.toast(e.message, 'erreur'));
