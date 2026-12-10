'use strict';

const base = '/api/resultats/patient/evolution';
const couleurEtat = { normal: Charts.couleur.ok, anormal: Charts.couleur.alerte, critique: Charts.couleur.critique };
const risqueClasse = { aucun: 'prevision-ok', surveillance: 'prevision-surveillance', alerte: 'prevision-alerte' };
const risqueTitre = { aucun: 'Tendance rassurante', surveillance: 'À surveiller', alerte: 'Alerte tendance' };
const fiabiliteTexte = { bonne: 'bonne', moyenne: 'moyenne', faible: 'faible' };
const cartes = [];

function dateFr(iso) {
  const [annee, mois, jour] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' }).format(new Date(annee, mois - 1, jour));
}

function tendance(points) {
  if (points.length < 2) return 'Première mesure';
  const ecart = points.at(-1).valeur - points.at(-2).valeur;
  if (ecart === 0) return 'Stable par rapport à la mesure précédente';
  return (ecart > 0 ? '▲ +' : '▼ −') + nombreFr(Math.abs(ecart)) + ' depuis la mesure précédente';
}

function dateIsoFr(iso) {
  return iso.split('-').reverse().join('/');
}

// Comparaison historique : première mesure, mesure précédente, extrêmes.
function comparaisonHistorique(serie) {
  const points = serie.points;
  if (points.length < 2) return null;
  const derniere = points.at(-1);
  const precedente = points.at(-2);
  const premiere = points[0];
  const valeurs = points.map((point) => point.valeur);
  const u = serie.unite ? ' ' + serie.unite : '';
  const liste = element('ul', undefined, 'comparaison');
  const ligne = (titre, point) => {
    const ecart = derniere.valeur - point.valeur;
    const signe = ecart > 0 ? '+' : ecart < 0 ? '−' : '';
    liste.append(element('li', titre + ' (' + dateFr(point.date) + ') : ' + nombreFr(point.valeur) + u + ' → écart ' + signe + nombreFr(Math.abs(ecart)) + u));
  };
  ligne('Mesure précédente', precedente);
  if (points.length > 2) ligne('Première mesure', premiere);
  liste.append(element('li', 'Minimum ' + nombreFr(Math.min(...valeurs)) + u + ' · maximum ' + nombreFr(Math.max(...valeurs)) + u + ' sur ' + points.length + ' mesures'));
  return liste;
}

// Analyse prédictive : estimation linéaire à 3 mois, avec rappel de ses limites.
function blocPrevision(serie) {
  const prevision = serie.prevision;
  if (!prevision) return null;
  const bloc = element('div', undefined, 'prevision ' + (prevision.disponible ? risqueClasse[prevision.risque] : 'prevision-indispo'));
  if (!prevision.disponible) {
    bloc.append(element('strong', 'Analyse prédictive indisponible'), element('p', prevision.message));
    return bloc;
  }
  bloc.append(element('strong', risqueTitre[prevision.risque]), element('p', prevision.message));
  bloc.append(element('small', 'Estimation statistique (tendance linéaire sur ' + prevision.nbPoints + ' mesures, fiabilité ' + fiabiliteTexte[prevision.fiabilite]
    + '). Elle ne remplace pas l’avis de votre médecin.', 'muted'));
  return bloc;
}

function carte(serie) {
  const section = element('section', undefined, 'result-card serie');
  const dernier = serie.points.at(-1);
  const titre = element('div', undefined, 'card-head');
  titre.append(element('h2', serie.parametre));
  titre.append(badgeEtat(dernier));
  const resume = element('p', 'Dernière valeur : ' + nombreFr(dernier.valeur) + (serie.unite ? ' ' + serie.unite : '')
    + ' · Référence : ' + referenceTexte(serie.refMin, serie.refMax, serie.unite) + ' · ' + tendance(serie.points), 'muted');
  const prevision = blocPrevision(serie);
  const historique = comparaisonHistorique(serie);
  const zone = element('div', undefined, 'chart-box');
  const canvas = element('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Évolution de ' + serie.parametre);
  zone.append(canvas);
  const detail = element('details', undefined, 'tool-form');
  detail.append(element('summary', 'Voir les mesures'));
  const table = element('table');
  const entete = element('tr');
  for (const texte of ['Date', 'Valeur', 'État']) entete.append(element('th', texte));
  const thead = element('thead');
  thead.append(entete);
  table.append(thead);
  const corps = element('tbody');
  for (const point of serie.points) {
    const etat = element('td');
    etat.append(badgeEtat(point));
    const tr = element('tr');
    tr.append(element('td', dateFr(point.date)), element('td', nombreFr(point.valeur) + (serie.unite ? ' ' + serie.unite : '')), etat);
    corps.append(tr);
  }
  table.append(corps);
  const enveloppe = element('div', undefined, 'table-wrap');
  enveloppe.append(table);
  detail.append(enveloppe);
  section.append(titre, resume);
  if (prevision) section.append(prevision);
  section.append(zone);
  if (historique) section.append(historique);
  section.append(detail);
  cartes.push({ canvas, serie });
  return section;
}

function dessiner() {
  for (const { canvas, serie } of cartes) {
    Charts.line(canvas, { labels: serie.points.map((point) => dateFr(point.date)), values: serie.points.map((point) => point.valeur),
      colors: serie.points.map((point) => couleurEtat[point.etat]), band: { min: serie.refMin, max: serie.refMax }, unit: serie.unite, height: 260,
      forecast: serie.prevision?.disponible ? { label: dateFr(serie.prevision.dateHorizon), value: serie.prevision.valeurPrevue } : null });
  }
}

let toutesSeries = [];
let filtreEvo = 'tous';

function afficherSeries() {
  const visibles = toutesSeries.filter(({ serie }) => {
    if (filtreEvo === 'hors') return serie.points.at(-1).etat !== 'normal';
    if (filtreEvo === 'tendance') return serie.prevision?.disponible && serie.prevision.risque !== 'aucun';
    return true;
  });
  cartes.length = 0;
  $('series').replaceChildren(...visibles.map(({ serie }) => carte(serie)));
  if (!visibles.length && toutesSeries.length) $('series').append(element('p', 'Aucun paramètre pour ce filtre.', 'espace-empty'));
  dessiner();
}

async function init() {
  const session = await Espace.session;
  if (!session.authenticated || session.user.role !== 'user') {
    location.href = routeUrl('/resultats/');
    return;
  }
  const { series } = await api(base);
  $('empty').hidden = series.length !== 0;
  $('evo-summary').hidden = series.length === 0;
  $('evo-toolbar').hidden = series.length === 0;
  $('sum-ok').textContent = series.filter((s) => s.points.at(-1).etat === 'normal').length;
  $('sum-hors').textContent = series.filter((s) => s.points.at(-1).etat !== 'normal').length;
  $('sum-alerte').textContent = series.filter((s) => s.prevision?.disponible && s.prevision.risque !== 'aucun').length;
  toutesSeries = series.map((serie) => ({ serie }));
  afficherSeries();
}

document.querySelectorAll('[data-evo]').forEach((chip) => chip.addEventListener('click', () => {
  document.querySelectorAll('[data-evo]').forEach((c) => { c.classList.toggle('active', c === chip); c.setAttribute('aria-pressed', String(c === chip)); });
  filtreEvo = chip.dataset.evo;
  afficherSeries();
}));

let minuteur;
window.addEventListener('resize', () => {
  clearTimeout(minuteur);
  minuteur = setTimeout(dessiner, 150);
});

init().catch((error) => { $('notice').textContent = error.message; $('notice').hidden = false; });
