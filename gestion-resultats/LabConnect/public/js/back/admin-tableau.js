'use strict';

/* Tableau de bord du Back Office : indicateurs, file de travail actionnable, activité, graphiques. */
const TB = { rows: [], stats: null, journal: [], file: 'valider' };

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const moisCle = (d) => (d || '').slice(0, 7);

function tendance(actuel, precedent) {
  const span = element('span', undefined, 'trend');
  if (!precedent) { span.textContent = actuel ? 'nouveau' : '—'; span.classList.add('flat'); return span; }
  const v = Math.round(((actuel - precedent) / precedent) * 100);
  span.textContent = (v > 0 ? '▲ +' : v < 0 ? '▼ ' : '= ') + v + ' %';
  span.classList.add(v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
  return span;
}

function indicateurs() {
  const { rows, stats } = TB;
  const now = new Date();
  const ce = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const p = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prec = p.getFullYear() + '-' + String(p.getMonth() + 1).padStart(2, '0');
  const ceMois = rows.filter((r) => moisCle(r.creeLe) === ce).length;
  const moisPrec = rows.filter((r) => moisCle(r.creeLe) === prec).length;
  $('k-mois').textContent = ceMois;
  $('k-mois-note').replaceChildren(document.createTextNode(moisPrec + ' le mois dernier '), tendance(ceMois, moisPrec));

  const brouillons = rows.filter((r) => (r.revisionStatut ?? r.statut) === 'brouillon').length;
  const aPublier = rows.filter((r) => (r.revisionStatut ?? r.statut) === 'valide').length;
  $('k-traiter').textContent = brouillons + aPublier;
  $('k-traiter-note').textContent = brouillons + ' à valider · ' + aPublier + ' à publier';

  const ca = stats.chiffreAffaires;
  $('k-encaisse').textContent = euros(ca.encaisseCentimes);
  $('k-taux').textContent = 'Taux de recouvrement : ' + pct(ca.encaisseCentimes, ca.encaisseCentimes + ca.impayeCentimes) + ' %';
  const impayes = rows.filter((r) => r.statut === 'publie' && r.paiement === 'à payer');
  $('k-impaye').textContent = euros(ca.impayeCentimes);
  $('k-impaye-note').textContent = impayes.length + ' résultat' + (impayes.length > 1 ? 's' : '') + ' publié' + (impayes.length > 1 ? 's' : '') + ' non réglé' + (impayes.length > 1 ? 's' : '');

  const d = stats.delaiMoyen;
  $('k-delai').textContent = d.minutes === null ? '—' : d.minutes < 60 ? Math.round(d.minutes) + ' min' : nombreFr(d.heures) + ' h';
  $('k-delai-note').textContent = d.echantillon ? 'sur ' + d.echantillon + ' résultat(s) validé(s)' : 'aucun résultat validé';
  $('k-anormal').textContent = stats.tauxAnormal.taux === null ? '—' : nombreFr(stats.tauxAnormal.taux) + ' %';
  $('k-anormal-note').textContent = stats.tauxAnormal.anormaux + ' sur ' + stats.tauxAnormal.total + ' résultat(s) avec valeurs';

  const patients = new Set(rows.map((r) => r.patientId));
  const actifs = new Set(rows.filter((r) => moisCle(r.creeLe) >= prec).map((r) => r.patientId));
  $('k-patients').textContent = patients.size;
  $('k-patients-note').textContent = actifs.size + ' actif(s) sur les 2 derniers mois';
  $('k-critiques').textContent = new Set(stats.critiquesEnAttente.map((c) => c.id)).size;
}

/* ---------- File de travail ---------- */
function elementsFile() {
  const { rows, stats } = TB;
  const critiques = new Set(stats.critiquesEnAttente.map((c) => c.id));
  return {
    valider: rows.filter((r) => (r.revisionStatut ?? r.statut) === 'brouillon'),
    publier: rows.filter((r) => (r.revisionStatut ?? r.statut) === 'valide'),
    critiques: rows.filter((r) => critiques.has(r.id)),
    relancer: rows.filter((r) => r.statut === 'publie' && r.paiement === 'à payer')
  };
}

async function agir(btn, travail, message) {
  btn.disabled = true;
  try {
    await travail();
    BO.toast(message);
    await charger();
    BO.compteurs();
  } catch (e) {
    BO.toast(e.message, 'erreur');
    btn.disabled = false;
  }
}

function afficherFile() {
  const files = elementsFile();
  for (const cle of Object.keys(files)) $('c-' + cle).textContent = files[cle].length;
  const liste = files[TB.file];
  const ul = $('queue');
  if (!liste.length) {
    ul.replaceChildren(element('li', 'Rien à traiter ici. Beau travail !', 'empty'));
    return;
  }
  ul.replaceChildren(...liste.slice(0, 8).map((r) => {
    const li = element('li');
    const av = element('span', BO.initiales(r.patient), 'av');
    const main = element('div', undefined, 'q-main');
    main.append(element('strong', r.titre), element('small', r.patient + ' · ' + r.analyse + ' · ' + BO.dateFr(r.dateAnalyse)));
    li.append(av, main, BO.statutBadge(r));
    const actions = element('div', undefined, 'row-actions');
    const ouvrir = element('a', 'Ouvrir', 'btn secondary sm');
    ouvrir.href = routeUrl('/admin/resultats?ouvrir=' + r.id);
    if (TB.file === 'valider') {
      actions.append(button('Valider', (e) => agir(e.currentTarget, () => api(BO.base + '/' + r.id + '/valider', 'POST'), 'Résultat validé.'), 'btn sm'));
    } else if (TB.file === 'publier') {
      const bloque = r.critique && !r.critiqueConfirmee;
      const pub = button('Publier', (e) => {
        if (confirm('Publier « ' + r.titre + ' » dans l’espace de ' + r.patient + ' ?')) agir(e.currentTarget, () => api(BO.base + '/' + r.id + '/publier', 'POST'), 'Résultat publié : le patient est notifié.');
      }, 'btn success sm');
      pub.disabled = bloque;
      if (bloque) pub.title = 'Confirmez d’abord la valeur critique';
      actions.append(pub);
    } else if (TB.file === 'relancer') {
      li.querySelector('.badges')?.remove();
      li.insertBefore(element('span', euros(r.montantCentimes), 'amount'), null);
      actions.append(button('Relancer', (e) => agir(e.currentTarget, () => api(BO.base + '/' + r.id + '/relancer', 'POST'), 'Relance envoyée à ' + r.patient + '.'), 'btn sm'));
    }
    actions.append(ouvrir);
    li.append(actions);
    return li;
  }));
}

document.querySelectorAll('[data-queue]').forEach((tab) => tab.addEventListener('click', () => {
  document.querySelectorAll('[data-queue]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
  TB.file = tab.dataset.queue;
  afficherFile();
}));

/* ---------- Activité & prédictions ---------- */
function activite() {
  $('activity').replaceChildren(...TB.journal.slice(0, 9).map((j) => {
    const li = element('li', undefined, 'a-' + j.action);
    li.append(element('strong', j.libelle), document.createTextNode(' · ' + (j.titre || 'Résultat #' + j.resultatId)),
      element('small', j.acteur + ' · ' + BO.depuis(j.date)));
    return li;
  }));
  if (!TB.journal.length) $('activity').append(element('li', 'Aucune activité.', 'muted'));
  const risques = TB.stats.patientsARisque || [];
  $('risk-card').hidden = !risques.length;
  $('risk').replaceChildren(...risques.slice(0, 6).map((r) => {
    const li = element('li');
    const main = element('div', undefined, 'q-main');
    main.append(element('strong', r.patient + ' · ' + r.parametre), element('small', r.message));
    li.append(element('span', BO.initiales(r.patient), 'av'), main,
      element('span', r.risque === 'alerte' ? 'Alerte' : 'Surveillance', 'badge ' + (r.risque === 'alerte' ? 'critique' : 'attente')));
    const voir = element('a', 'Dossier', 'btn secondary sm');
    voir.href = routeUrl('/admin/patients?ouvrir=' + r.patientId);
    li.append(voir);
    return li;
  }));
}

/* ---------- Graphiques ---------- */
function dessiner() {
  if (!TB.stats) return;
  const s = TB.stats;
  const mois = (m) => { const [a, n] = m.split('-').map(Number); return new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(a, n - 1, 1)); };
  Charts.line($('c-mois'), { labels: s.parMois.map((l) => mois(l.mois)), values: s.parMois.map((l) => l.total), zero: true, height: 220 });
  Charts.donut($('c-statuts'), { items: [
    { label: 'Brouillons', value: s.statuts.brouillon, color: Charts.couleur.alerte },
    { label: 'Validés', value: s.statuts.valide, color: '#6aa7e0' },
    { label: 'Publiés', value: s.statuts.publie, color: Charts.couleur.ok }] });
  const eurosCourt = (c) => Math.round(c / 100).toLocaleString('fr-FR') + ' €';
  Charts.donut($('c-ca'), { format: eurosCourt, items: [
    { label: 'Encaissé', value: s.chiffreAffaires.encaisseCentimes, color: Charts.couleur.ok },
    { label: 'Impayé', value: s.chiffreAffaires.impayeCentimes, color: Charts.couleur.critique }] });
}

/* ---------- Rapport CSV ---------- */
$('export-rapport').addEventListener('click', () => {
  const lignes = [['N°', 'Patient', 'E-mail', 'Analyse', 'Date analyse', 'Titre', 'Médecin', 'Statut', 'Paiement', 'Montant (€)', 'Hors norme', 'Critique']];
  for (const r of TB.rows) {
    lignes.push([r.id, r.patient, r.patientEmail, r.analyse, r.dateAnalyse, r.titre, r.medecin, libelle[r.statut], r.paiement,
      (r.montantCentimes / 100).toFixed(2).replace('.', ','), r.nbHorsNorme || 0, r.critique ? 'oui' : 'non']);
  }
  BO.csv('LabConnect-rapport-' + new Date().toISOString().slice(0, 10) + '.csv', lignes);
  BO.toast('Rapport exporté (' + TB.rows.length + ' résultats).');
});

async function charger() {
  const [rows, stats, journal] = await Promise.all([BO.resultats(true), api(BO.base + '/statistiques'),
    api(BO.base + '/journal?limite=12').catch(() => ({ journal: [] }))]);
  Object.assign(TB, { rows, stats, journal: journal.journal });
  indicateurs();
  afficherFile();
  activite();
  dessiner();
}

BO.session.then((s) => {
  const h = new Date().getHours();
  $('hello').textContent = (h < 18 ? 'Bonjour, ' : 'Bonsoir, ') + s.user.name.split(' ')[0];
  return charger();
}).then(() => {
  const f = elementsFile();
  $('hello-sub').textContent = f.valider.length + f.publier.length
    ? (f.valider.length + f.publier.length) + ' résultat(s) attendent votre action, ' + f.relancer.length + ' paiement(s) restent à encaisser.'
    : 'Tout est à jour. ' + f.relancer.length + ' paiement(s) restent à encaisser.';
}).catch((e) => BO.toast(e.message, 'erreur'));

let minuteur;
window.addEventListener('resize', () => { clearTimeout(minuteur); minuteur = setTimeout(dessiner, 150); });
