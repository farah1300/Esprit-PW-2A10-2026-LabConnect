'use strict';

const base = '/api/resultats/admin/statistiques';
let donnees = null;

const champs = [['du', 'f-du'], ['au', 'f-au'], ['analyse', 'f-analyse'], ['medecin', 'f-medecin']];

function remplir(select, lignes, tout) {
  const choix = select.value;
  select.replaceChildren(new Option(tout, ''), ...lignes);
  select.value = choix;
}

function duree(heures, minutes) {
  if (minutes === null) return '—';
  if (minutes < 60) return nombreFr(Math.round(minutes)) + ' min';
  return nombreFr(heures) + ' h';
}

function moisLisible(mois) {
  const [annee, numero] = mois.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(new Date(annee, numero - 1, 1));
}

function dessiner() {
  if (!donnees) return;
  Charts.line($('c-mois'), { labels: donnees.parMois.map((ligne) => moisLisible(ligne.mois)),
    values: donnees.parMois.map((ligne) => ligne.total), zero: true, height: 260 });
  Charts.bars($('c-top'), { labels: donnees.topAnalyses.map((ligne) => ligne.libelle), values: donnees.topAnalyses.map((ligne) => ligne.total) });
  const ca = donnees.chiffreAffaires;
  Charts.donut($('c-ca'), { format: euros, items: [
    { label: 'Encaissé', value: ca.encaisseCentimes, color: Charts.couleur.ok },
    { label: 'Impayé', value: ca.impayeCentimes, color: Charts.couleur.alerte }] });
  Charts.bars($('c-med'), { labels: donnees.chargeMedecins.map((ligne) => ligne.nom), values: donnees.chargeMedecins.map((ligne) => ligne.valides) });
}

function afficher(stats) {
  donnees = stats;
  remplir($('f-analyse'), stats.filtres.analyses.map((libelleAnalyse) => new Option(libelleAnalyse, libelleAnalyse)), 'Tous les types');
  remplir($('f-medecin'), stats.filtres.medecins.map((medecin) => new Option(medecin.nom, medecin.id)), 'Tous les médecins');
  const statuts = stats.statuts;
  $('k-total').textContent = statuts.total;
  $('k-brouillon').textContent = statuts.brouillon;
  $('k-valide').textContent = statuts.valide;
  $('k-publie').textContent = statuts.publie;
  $('k-delai').textContent = duree(stats.delaiMoyen.heures, stats.delaiMoyen.minutes);
  $('k-delai-note').textContent = stats.delaiMoyen.echantillon ? 'Création → validation · ' + stats.delaiMoyen.echantillon + ' résultat(s)' : 'Aucun résultat validé';
  $('k-anormal').textContent = stats.tauxAnormal.taux === null ? '—' : nombreFr(stats.tauxAnormal.taux) + ' %';
  $('k-anormal-note').textContent = stats.tauxAnormal.total ? stats.tauxAnormal.anormaux + ' sur ' + stats.tauxAnormal.total + ' avec valeurs' : 'Aucune valeur mesurée';
  $('k-encaisse').textContent = euros(stats.chiffreAffaires.encaisseCentimes);
  $('k-impaye').textContent = euros(stats.chiffreAffaires.impayeCentimes);
  const totalCa = stats.chiffreAffaires.encaisseCentimes + stats.chiffreAffaires.impayeCentimes;
  $('k-recouvrement').textContent = 'Taux de recouvrement : ' + (totalCa ? Math.round(stats.chiffreAffaires.encaisseCentimes / totalCa * 100) : 0) + ' %';
  const critiques = stats.critiquesEnAttente;
  $('critiques-card').hidden = critiques.length === 0;
  $('critiques').replaceChildren(...critiques.map((ligne) => {
    const li = element('li');
    const main = element('div', undefined, 'q-main');
    main.append(element('strong', ligne.patient + ' · ' + ligne.titre), element('small', ligne.parametre + ' : ' + nombreFr(ligne.valeur) + (ligne.unite ? ' ' + ligne.unite : '')));
    const ouvrir = element('a', 'Ouvrir', 'btn secondary sm');
    ouvrir.href = routeUrl('/admin/resultats?ouvrir=' + ligne.id);
    li.append(element('span', BO.initiales(ligne.patient), 'av'), main, element('span', 'Critique', 'badge critique'), ouvrir);
    return li;
  }));
  const risques = stats.patientsARisque || [];
  $('risque-card').hidden = risques.length === 0;
  $('risque-liste').replaceChildren(...risques.map((ligne) => {
    const item = element('li', undefined, 'risque-' + ligne.risque);
    const main = element('div', undefined, 'q-main');
    main.append(element('strong', ligne.patient + ' · ' + ligne.parametre), element('small', ligne.message));
    item.append(element('span', BO.initiales(ligne.patient), 'av'), main,
      element('span', ligne.risque === 'alerte' ? 'Alerte' : 'Surveillance', 'badge ' + (ligne.risque === 'alerte' ? 'critique' : 'attente')));
    return item;
  }));
  dessiner();
}

function requete() {
  const params = new URLSearchParams();
  for (const [cle, id] of champs) if ($(id).value) params.set(cle, $(id).value);
  const texte = params.toString();
  return base + (texte ? '?' + texte : '');
}

async function charger() {
  afficher(await api(requete()));
}

/* Contrôle de saisie JS des filtres (pas de validation HTML5) */
function validerFiltres() {
  const du = $('f-du').value;
  const au = $('f-au').value;
  const date = /^\d{4}-\d{2}-\d{2}$/;
  let erreur = '';
  if ((du && !date.test(du)) || (au && !date.test(au))) erreur = 'Dates invalides.';
  else if (du && au && du > au) erreur = 'La date de début doit précéder la date de fin.';
  $('f-error').textContent = erreur;
  $('f-du').classList.toggle('is-invalid', !!erreur);
  $('f-au').classList.toggle('is-invalid', !!erreur);
  return !erreur;
}

$('filters').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!validerFiltres()) return;
  action(event.submitter || $('filters').querySelector('button'), $('notice'), charger);
});

$('export-stats').addEventListener('click', () => {
  if (!donnees) return;
  const d = donnees;
  const lignes = [['Indicateur', 'Valeur'],
    ['Résultats au total', d.statuts.total], ['Brouillons', d.statuts.brouillon], ['Validés', d.statuts.valide], ['Publiés', d.statuts.publie],
    ['Délai moyen de validation (h)', d.delaiMoyen.heures ?? ''], ['Taux anormal (%)', d.tauxAnormal.taux ?? ''],
    ['Encaissé (€)', (d.chiffreAffaires.encaisseCentimes / 100).toFixed(2)], ['Impayé (€)', (d.chiffreAffaires.impayeCentimes / 100).toFixed(2)],
    [], ['Mois', 'Résultats'], ...d.parMois.map((l) => [l.mois, l.total]),
    [], ['Analyse', 'Demandes'], ...d.topAnalyses.map((l) => [l.libelle, l.total]),
    [], ['Médecin', 'Résultats validés'], ...d.chargeMedecins.map((l) => [l.nom, l.valides])];
  BO.csv('LabConnect-statistiques.csv', lignes);
  BO.toast('Statistiques exportées.');
});
$('reset').addEventListener('click', () => {
  for (const [, id] of champs) $(id).value = '';
  validerFiltres();
  action($('reset'), $('notice'), charger);
});
let minuteur;
window.addEventListener('resize', () => {
  clearTimeout(minuteur);
  minuteur = setTimeout(dessiner, 150);
});

charger().catch((error) => {
  if (error.status === 401 || error.status === 403) location.href = routeUrl('/connexion');
  else $('notice').textContent = error.message;
});
