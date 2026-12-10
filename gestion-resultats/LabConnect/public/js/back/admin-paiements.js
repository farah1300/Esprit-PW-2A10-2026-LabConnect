'use strict';

/* Back Office – Paiements : encaissements, impayés, relances (le PDF exige un paiement confirmé). */
const PY = { rows: [], filtre: 'tous', q: '' };
const etatPaiement = (r) => (r.paiement === 'payé' ? 'paye' : r.statut === 'publie' ? 'impaye' : 'facturer');

function synthese() {
  const rows = PY.rows;
  const somme = (l) => l.reduce((s, r) => s + r.montantCentimes, 0);
  const payes = rows.filter((r) => etatPaiement(r) === 'paye');
  const impayes = rows.filter((r) => etatPaiement(r) === 'impaye');
  const facturer = rows.filter((r) => etatPaiement(r) === 'facturer');
  $('pay-encaisse').textContent = euros(somme(payes));
  $('pay-encaisse-note').textContent = payes.length + ' règlement(s)';
  $('pay-impaye').textContent = euros(somme(impayes));
  $('pay-impaye-note').textContent = impayes.length + ' résultat(s) publié(s) en attente';
  $('pay-facturer').textContent = euros(somme(facturer));
  $('pay-facturer-note').textContent = facturer.length + ' résultat(s) en préparation';
  const total = somme(payes) + somme(impayes);
  $('pay-taux').textContent = (total ? Math.round(somme(payes) / total * 100) : 0) + ' %';
  $('pay-panier').textContent = 'Panier moyen : ' + euros(payes.length ? Math.round(somme(payes) / payes.length) : 0);
  for (const k of ['paye', 'impaye', 'facturer']) $('pc-' + k).textContent = rows.filter((r) => etatPaiement(r) === k).length;
  $('pc-tous').textContent = rows.length;
}

function dessiner() {
  const parMois = new Map();
  for (const r of PY.rows.filter((x) => x.paiementLe)) {
    const m = r.paiementLe.slice(0, 7);
    parMois.set(m, (parMois.get(m) || 0) + r.montantCentimes);
  }
  const mois = [...parMois.keys()].sort();
  const lib = (m) => { const [a, n] = m.split('-').map(Number); return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(new Date(a, n - 1, 1)); };
  Charts.bars($('c-encaissements'), { labels: mois.map(lib), values: mois.map((m) => parMois.get(m)), format: euros });
}

function afficher() {
  const n = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = n(PY.q);
  const liste = PY.rows.filter((r) => (PY.filtre === 'tous' || etatPaiement(r) === PY.filtre) && (!q || n(r.patient + ' ' + r.titre + ' ' + r.patientEmail).includes(q)))
    .sort((a, b) => (b.paiementLe || b.publishedAt || b.creeLe || '').localeCompare(a.paiementLe || a.publishedAt || a.creeLe || ''));
  $('paiements').replaceChildren(...liste.map((r) => {
    const tr = element('tr');
    const c1 = element('td');
    const m = element('div', undefined, 'cell-main');
    m.append(element('strong', '#' + r.id + ' · ' + r.titre), element('small', r.analyse + ' · ' + BO.dateFr(r.dateAnalyse)));
    c1.append(m);
    const c2 = element('td');
    const p = element('div', undefined, 'person');
    p.append(element('span', BO.initiales(r.patient), 'av'), element('span', r.patient));
    c2.append(p);
    const c3 = element('td');
    c3.append(element('span', euros(r.montantCentimes), 'amount'));
    const c4 = element('td');
    c4.append(BO.paiementBadge(r));
    const act = element('td');
    const g = element('div', undefined, 'row-actions');
    if (etatPaiement(r) === 'impaye') {
      g.append(button('Relancer', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try { await api(BO.base + '/' + r.id + '/relancer', 'POST'); BO.toast('Relance envoyée à ' + r.patient + '.'); }
        catch (err) { BO.toast(err.message, 'erreur'); b.disabled = false; }
      }, 'btn sm'));
    }
    const o = element('a', 'Ouvrir', 'btn secondary sm');
    o.href = routeUrl('/admin/resultats?ouvrir=' + r.id);
    g.append(o);
    act.append(g);
    tr.append(c1, c2, c3, c4, element('td', r.paiementLe ? BO.dateFr(r.paiementLe, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'),
      element('td', r.paiement === 'payé' ? (r.paiementSimule ? 'Démo' : 'Stripe test') : '—'), act);
    return tr;
  }));
  $('pay-empty').hidden = liste.length !== 0;
}

document.querySelectorAll('[data-payf]').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('[data-payf]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
  PY.filtre = t.dataset.payf;
  afficher();
}));
$('pay-q').addEventListener('input', () => {
  const v = $('pay-q').value.trim();
  const err = v.length > 100 ? 'Recherche limitée à 100 caractères.' : '';
  $('pay-q-error').textContent = err;
  $('pay-q').classList.toggle('is-invalid', !!err);
  if (!err) { PY.q = v; afficher(); }
});
$('pay-search').addEventListener('submit', (e) => e.preventDefault());
$('relancer-tous').addEventListener('click', async () => {
  const cibles = PY.rows.filter((r) => etatPaiement(r) === 'impaye');
  if (!cibles.length) { BO.toast('Aucun impayé à relancer.', 'info'); return; }
  if (!confirm('Envoyer une relance pour ' + cibles.length + ' résultat(s) impayé(s) ?')) return;
  $('relancer-tous').disabled = true;
  const bilan = await Promise.allSettled(cibles.map((r) => api(BO.base + '/' + r.id + '/relancer', 'POST')));
  const ok = bilan.filter((b) => b.status === 'fulfilled').length;
  BO.toast(ok + ' relance(s) envoyée(s)' + (bilan.length - ok ? ', ' + (bilan.length - ok) + ' déjà relancée(s) il y a moins de 24 h' : '') + '.', ok ? 'ok' : 'info');
  $('relancer-tous').disabled = false;
});
$('export-paiements').addEventListener('click', () => {
  const lignes = [['N°', 'Titre', 'Patient', 'E-mail', 'Montant (€)', 'État', 'Payé le', 'Mode']];
  for (const r of PY.rows) lignes.push([r.id, r.titre, r.patient, r.patientEmail, (r.montantCentimes / 100).toFixed(2).replace('.', ','),
    { paye: 'Payé', impaye: 'À encaisser', facturer: 'À facturer' }[etatPaiement(r)], r.paiementLe || '', r.paiement === 'payé' ? (r.paiementSimule ? 'Démo' : 'Stripe test') : '']);
  BO.csv('LabConnect-paiements.csv', lignes);
  BO.toast('Paiements exportés.');
});

BO.resultats(true).then((rows) => {
  PY.rows = rows;
  synthese();
  afficher();
  dessiner();
}).catch((e) => BO.toast(e.message, 'erreur'));
let minuteurPy;
window.addEventListener('resize', () => { clearTimeout(minuteurPy); minuteurPy = setTimeout(dessiner, 150); });
