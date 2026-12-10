'use strict';

/* ============================================================
   LabConnect – Espace patient « Mes résultats »
   Tableau de bord, indice de suivi, alertes intelligentes, filtres,
   chronologie, détail avec jauges et glossaire, comparateur,
   questions au médecin, export CSV, impression, paiement test.
   Données : API existantes (liste, détail, évolution, notifications).
   ============================================================ */

const base = '/api/resultats/patient';
const etat = { rows: [], series: [], filtre: 'tous', vue: 'grille', tri: 'recent', recherche: '', selection: new Set(), courant: null };

/* ---------- Glossaire : explication simple des paramètres ---------- */
const GLOSSAIRE = {
  glycemie: 'Taux de sucre dans le sang. Mesuré à jeun, il aide à dépister le diabète.',
  hemoglobine: 'Protéine des globules rouges qui transporte l’oxygène. Un taux bas peut signaler une anémie.',
  'cholesterol total': 'Graisse transportée dans le sang. En excès, elle augmente le risque cardiovasculaire.',
  ldl: 'Le « mauvais » cholestérol, qui peut se déposer dans les artères.',
  hdl: 'Le « bon » cholestérol, qui aide à nettoyer les artères.',
  triglycerides: 'Graisses provenant surtout de l’alimentation (sucres, alcool).',
  tsh: 'Hormone qui pilote la glande thyroïde.',
  creatinine: 'Déchet éliminé par les reins : reflète leur bon fonctionnement.',
  ferritine: 'Reflet des réserves de fer de l’organisme.',
  plaquettes: 'Cellules qui participent à la coagulation du sang.',
  leucocytes: 'Globules blancs, acteurs de la défense contre les infections.'
};
const cle = (texte) => texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const definition = (parametre) => GLOSSAIRE[cle(parametre)] || null;

/* ---------- Utilitaires ---------- */
function dateFr(iso, options = { day: '2-digit', month: 'long', year: 'numeric' }) {
  if (!iso) return '—';
  const [a, m, j] = iso.slice(0, 10).split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', options).format(new Date(a, m - 1, j));
}
const unite = (u) => (u ? ' ' + u : '');
function icone(classe) {
  const i = element('i', undefined, 'fa ' + classe);
  i.setAttribute('aria-hidden', 'true');
  return i;
}
function avecIcone(tag, classeIcone, texte, className) {
  const node = element(tag, undefined, className);
  node.append(icone(classeIcone), document.createTextNode(' ' + texte));
  return node;
}
function notice(message) {
  $('notice').textContent = message;
  $('notice').hidden = !message;
}

/* Dernier point de chaque paramètre et anomalies par résultat, à partir de l'évolution. */
function analyserSeries() {
  const derniers = etat.series.map((s) => ({ serie: s, point: s.points.at(-1) }));
  const parResultat = new Map();
  for (const s of etat.series) {
    for (const p of s.points) {
      const info = parResultat.get(p.resultatId) || { total: 0, horsNorme: 0, critique: 0 };
      info.total++;
      if (p.etat !== 'normal') info.horsNorme++;
      if (p.etat === 'critique') info.critique++;
      parResultat.set(p.resultatId, info);
    }
  }
  return { derniers, parResultat };
}

/* ============================================================
   Tableau de bord
   ============================================================ */
function anneau(score) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  const r = 50;
  const c = 2 * Math.PI * r;
  const fond = document.createElementNS(ns, 'circle');
  const arc = document.createElementNS(ns, 'circle');
  for (const cercle of [fond, arc]) {
    cercle.setAttribute('cx', '60'); cercle.setAttribute('cy', '60'); cercle.setAttribute('r', String(r));
    cercle.setAttribute('fill', 'none'); cercle.setAttribute('stroke-width', '12');
  }
  fond.setAttribute('class', 'ring-bg');
  arc.setAttribute('class', 'ring-arc ' + (score === null ? '' : score >= 80 ? 'ring-ok' : score >= 50 ? 'ring-warn' : 'ring-crit'));
  arc.setAttribute('stroke-linecap', 'round');
  arc.setAttribute('stroke-dasharray', String(c));
  arc.setAttribute('stroke-dashoffset', String(c * (1 - (score ?? 0) / 100)));
  arc.setAttribute('transform', 'rotate(-90 60 60)');
  const texte = document.createElementNS(ns, 'text');
  texte.setAttribute('x', '60'); texte.setAttribute('y', '66'); texte.setAttribute('text-anchor', 'middle');
  texte.setAttribute('class', 'ring-value');
  texte.textContent = score === null ? '—' : score + '%';
  svg.append(fond, arc, texte);
  return svg;
}

function tableauDeBord() {
  const { derniers } = analyserSeries();
  const normaux = derniers.filter((d) => d.point.etat === 'normal').length;
  const critiques = derniers.filter((d) => d.point.etat === 'critique').length;
  const anormaux = derniers.length - normaux;
  $('kpi-total').textContent = etat.rows.length;
  $('kpi-anormal').textContent = anormaux;
  $('kpi-params').textContent = etat.series.length;
  $('kpi-payer').textContent = etat.rows.filter((r) => r.paiement === 'à payer').length;

  const score = derniers.length ? Math.round((normaux * 100 + (anormaux - critiques) * 40) / derniers.length) : null;
  $('score-ring').replaceChildren(anneau(score));
  $('score-ring').setAttribute('aria-label', score === null ? 'Indice de suivi indisponible' : 'Indice de suivi : ' + score + ' sur 100');
  $('leg-normal').textContent = normaux;
  $('leg-anormal').textContent = anormaux - critiques;
  $('leg-critique').textContent = critiques;
  $('score-text').textContent = score === null ? 'Disponible dès votre premier résultat publié et réglé.'
    : score >= 80 ? 'Très bon suivi : la plupart de vos valeurs sont dans la norme.'
      : score >= 50 ? 'Quelques valeurs méritent l’attention de votre médecin.'
        : 'Plusieurs valeurs sont hors norme : parlez-en à votre médecin.';

  alertes(derniers);
  calendrierSuivi(derniers);
}

/* ============================================================
   Calendrier de suivi : prochain contrôle conseillé + export agenda (.ics)
   ============================================================ */
const JOUR = 86400000;
function planSuivi(derniers) {
  const aujourdHui = new Date();
  aujourdHui.setHours(0, 0, 0, 0);
  return derniers.map(({ serie, point }) => {
    const alerte = serie.prevision?.disponible && serie.prevision.risque === 'alerte';
    const [jours, priorite, raison] = point.etat === 'critique' ? [14, 'crit', 'valeur critique']
      : point.etat !== 'normal' ? [90, 'warn', point.niveau === 'faible' ? 'valeur basse' : 'valeur élevée']
        : alerte ? [90, 'warn', 'tendance en alerte'] : [365, 'ok', 'valeur dans la norme'];
    const [a, m, j] = point.date.slice(0, 10).split('-').map(Number);
    const date = new Date(new Date(a, m - 1, j).getTime() + jours * JOUR);
    const dans = Math.round((date - aujourdHui) / JOUR);
    return { serie, point, date, dans, priorite, raison };
  }).sort((x, y) => x.date - y.date);
}

function delaiTexte(dans) {
  if (dans < 0) return 'en retard de ' + (-dans) + ' j';
  if (dans === 0) return 'aujourd’hui';
  if (dans < 60) return 'dans ' + dans + ' j';
  return 'dans ' + Math.round(dans / 30) + ' mois';
}

function fichierIcs(plans) {
  const f = (d) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const echapper = (t) => t.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  const maintenant = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LabConnect//Calendrier de suivi//FR', 'CALSCALE:GREGORIAN'];
  for (const p of plans) {
    const fin = new Date(p.date.getTime() + JOUR);
    lignes.push('BEGIN:VEVENT', 'UID:labconnect-' + cle(p.serie.parametre).replace(/[^a-z0-9]/g, '') + '-' + f(p.date) + '@labconnect.tn',
      'DTSTAMP:' + maintenant, 'DTSTART;VALUE=DATE:' + f(p.date), 'DTEND;VALUE=DATE:' + f(fin),
      'SUMMARY:' + echapper('Contrôle ' + p.serie.parametre + ' – LabConnect'),
      'DESCRIPTION:' + echapper('Dernière valeur : ' + nombreFr(p.point.valeur) + unite(p.serie.unite) + ' (' + p.raison + '). Prenez rendez-vous sur LabConnect.'),
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + echapper('Rappel : contrôle ' + p.serie.parametre), 'END:VALARM', 'END:VEVENT');
  }
  lignes.push('END:VCALENDAR');
  const lien = element('a');
  lien.href = URL.createObjectURL(new Blob([lignes.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  lien.download = plans.length === 1 ? 'controle-' + cle(plans[0].serie.parametre).replace(/[^a-z0-9]+/g, '-') + '.ics' : 'labconnect-calendrier-suivi.ics';
  document.body.append(lien);
  lien.click();
  setTimeout(() => { URL.revokeObjectURL(lien.href); lien.remove(); }, 500);
}

function calendrierSuivi(derniers) {
  const plans = planSuivi(derniers);
  $('plan-ics').hidden = plans.length === 0;
  $('plan-ics').onclick = () => fichierIcs(plans);
  if (!plans.length) {
    $('plan-list').replaceChildren(element('li', 'Votre calendrier apparaîtra après votre premier résultat publié et réglé.', 'muted-line'));
    return;
  }
  $('plan-list').replaceChildren(...plans.map((p) => {
    const li = element('li', undefined, 'plan-item ' + p.priorite + (p.dans < 0 ? ' retard' : ''));
    const date = element('div', undefined, 'plan-date');
    date.append(element('strong', String(p.date.getDate()).padStart(2, '0')),
      element('span', new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' }).format(p.date)));
    const corps = element('div', undefined, 'plan-body');
    const titre = element('strong', p.serie.parametre + ' ');
    titre.append(element('span', delaiTexte(p.dans), 'mini-chip ' + (p.dans < 0 ? 'crit' : p.priorite === 'ok' ? 'ok' : 'warn')));
    corps.append(titre, element('small', 'Dernière mesure : ' + nombreFr(p.point.valeur) + unite(p.serie.unite) + ' le '
      + dateFr(p.point.date, { day: '2-digit', month: 'short', year: 'numeric' }) + ' · ' + p.raison));
    const agenda = button('', () => fichierIcs([p]), 'link-btn plan-add');
    agenda.append(icone('fa-calendar-plus-o'), document.createTextNode(' Agenda'));
    agenda.setAttribute('aria-label', 'Ajouter le contrôle ' + p.serie.parametre + ' à mon agenda');
    li.append(date, corps, agenda);
    return li;
  }));
}

function alertes(derniers) {
  const items = [];
  for (const { serie, point } of derniers) {
    const ref = referenceTexte(serie.refMin, serie.refMax, serie.unite);
    if (point.etat === 'critique') {
      items.push({ niveau: 3, classe: 'crit', icone: 'fa-exclamation-circle', titre: serie.parametre + ' : valeur critique',
        texte: nombreFr(point.valeur) + unite(serie.unite) + ' le ' + dateFr(point.date, { day: '2-digit', month: 'short' }) + ' (référence ' + ref + '). Contactez rapidement votre médecin.', id: point.resultatId });
    } else if (point.etat === 'anormal') {
      items.push({ niveau: 2, classe: 'warn', icone: 'fa-exclamation-triangle', titre: serie.parametre + ' : ' + (point.niveau === 'faible' ? 'faible' : 'élevé'),
        texte: nombreFr(point.valeur) + unite(serie.unite) + ' pour une référence de ' + ref + '.', id: point.resultatId });
    }
    const p = serie.prevision;
    if (p?.disponible && p.risque !== 'aucun') {
      items.push({ niveau: p.risque === 'alerte' ? 2 : 1, classe: p.risque === 'alerte' ? 'warn' : 'info', icone: 'fa-line-chart',
        titre: 'Tendance ' + serie.parametre + (p.risque === 'alerte' ? ' : alerte' : ' : à surveiller'), texte: p.message, lien: routeUrl('/resultats/evolution') });
    }
  }
  for (const row of etat.rows.filter((r) => r.paiement === 'à payer')) {
    items.push({ niveau: 1, classe: 'pay', icone: 'fa-credit-card', titre: row.titre + ' : paiement en attente',
      texte: euros(row.montantCentimes) + ' à régler pour afficher les valeurs et télécharger le PDF.', id: row.id });
  }
  items.sort((a, b) => b.niveau - a.niveau);
  const liste = $('alert-list');
  if (!items.length) {
    const ok = element('li', undefined, 'alert-item ok');
    ok.append(avecIcone('span', 'fa-check-circle', '', 'alert-icon'), (() => {
      const d = element('div'); d.append(element('strong', 'Tout est en ordre'), element('p', 'Aucune valeur hors norme ni tendance inquiétante.')); return d;
    })());
    liste.replaceChildren(ok);
    return;
  }
  liste.replaceChildren(...items.slice(0, 6).map((item) => {
    const li = element('li', undefined, 'alert-item ' + item.classe);
    const pastille = element('span', undefined, 'alert-icon');
    pastille.append(icone(item.icone));
    const corps = element('div');
    corps.append(element('strong', item.titre), element('p', item.texte));
    li.append(pastille, corps);
    if (item.id) {
      li.append(button('Voir', () => action(li.lastChild, $('detail-error'), () => afficherDetail(item.id)), 'link-btn'));
    } else if (item.lien) {
      const a = element('a', 'Voir', 'link-btn'); a.href = item.lien; li.append(a);
    }
    return li;
  }));
}

/* ============================================================
   Liste : filtres, recherche, tri, cartes / chronologie
   ============================================================ */
function rowsVisibles() {
  const { parResultat } = analyserSeries();
  const q = cle(etat.recherche);
  let rows = etat.rows.filter((r) => {
    if (q && !cle([r.titre, r.analyse, r.medecin || ''].join(' ')).includes(q)) return false;
    if (etat.filtre === 'payer') return r.paiement === 'à payer';
    if (etat.filtre === 'disponibles') return r.paiement !== 'à payer';
    if (etat.filtre === 'anormaux') return (parResultat.get(r.id)?.horsNorme || 0) > 0;
    return true;
  });
  const date = (r) => r.dateAnalyse || r.publishedAt || '';
  rows = rows.slice().sort((a, b) => etat.tri === 'titre' ? a.titre.localeCompare(b.titre, 'fr')
    : etat.tri === 'ancien' ? date(a).localeCompare(date(b)) : date(b).localeCompare(date(a)));
  return { rows, parResultat };
}

function chipsResultat(row, info) {
  const zone = element('div', undefined, 'mini-chips');
  if (row.paiement === 'à payer') zone.append(avecIcone('span', 'fa-lock', 'À payer · ' + euros(row.montantCentimes), 'mini-chip pay'));
  else zone.append(avecIcone('span', 'fa-file-pdf-o', 'PDF disponible', 'mini-chip ok'));
  if (info?.critique) zone.append(avecIcone('span', 'fa-exclamation-circle', info.critique + ' critique' + (info.critique > 1 ? 's' : ''), 'mini-chip crit'));
  else if (info?.horsNorme) zone.append(avecIcone('span', 'fa-exclamation-triangle', info.horsNorme + ' hors norme', 'mini-chip warn'));
  else if (info) zone.append(avecIcone('span', 'fa-check', 'Valeurs normales', 'mini-chip ok-soft'));
  return zone;
}

function carteResultat(row, info) {
  const card = element('article', undefined, 'result-tile');
  const d = (row.dateAnalyse || row.publishedAt || '').slice(0, 10);
  const bloc = element('div', undefined, 'date-block');
  bloc.append(element('strong', d ? d.slice(8, 10) : '—'), element('span', d ? dateFr(d, { month: 'short' }).replace('.', '') : ''), element('small', d.slice(0, 4)));
  const corps = element('div', undefined, 'tile-body');
  corps.append(element('h3', row.titre), element('p', row.analyse, 'tile-sub'));
  if (row.medecin) corps.append(avecIcone('p', 'fa-user-md', row.medecin + (row.medecinSpecialite ? ' · ' + row.medecinSpecialite : ''), 'tile-doc'));
  corps.append(chipsResultat(row, info));
  const actions = element('div', undefined, 'tile-actions');
  const voir = button('Consulter', () => action(voir, $('detail-error'), () => afficherDetail(row.id)), 'btn auth-btn-sm');
  const comparer = element('label', undefined, 'compare-check');
  const box = element('input');
  box.type = 'checkbox';
  box.checked = etat.selection.has(row.id);
  box.disabled = row.paiement === 'à payer';
  box.setAttribute('aria-label', 'Sélectionner « ' + row.titre + ' » pour comparer');
  box.addEventListener('change', () => basculerSelection(row.id, box));
  comparer.append(box, document.createTextNode(' Comparer'));
  if (box.disabled) comparer.title = 'Disponible après paiement';
  actions.append(voir, comparer);
  card.append(bloc, corps, actions);
  return card;
}

function afficherListe() {
  const { rows, parResultat } = rowsVisibles();
  const zone = $('results');
  zone.className = etat.vue === 'chrono' ? 'timeline' : 'result-grid';
  if (etat.vue === 'chrono') {
    const groupes = new Map();
    for (const r of rows) {
      const mois = (r.dateAnalyse || r.publishedAt || '').slice(0, 7);
      if (!groupes.has(mois)) groupes.set(mois, []);
      groupes.get(mois).push(r);
    }
    zone.replaceChildren(...[...groupes].map(([mois, liste]) => {
      const g = element('section', undefined, 'timeline-group');
      g.append(element('h3', mois ? dateFr(mois + '-01', { month: 'long', year: 'numeric' }) : 'Sans date', 'timeline-month'));
      for (const r of liste) g.append(carteResultat(r, parResultat.get(r.id)));
      return g;
    }));
  } else {
    zone.replaceChildren(...rows.map((r) => carteResultat(r, parResultat.get(r.id))));
  }
  $('empty').hidden = rows.length !== 0;
  $('result-count').textContent = rows.length + ' compte' + (rows.length > 1 ? 's' : '') + ' rendu' + (rows.length > 1 ? 's' : '')
    + (rows.length !== etat.rows.length ? ' sur ' + etat.rows.length : '');
}

/* Recherche : contrôle de saisie JS (longueur, caractères) puis filtrage instantané. */
function validerRecherche(valeur) {
  if (valeur.length > 150) return 'La recherche est limitée à 150 caractères.';
  if (/[<>{}]/.test(valeur)) return 'Caractères non autorisés : < > { }.';
  return '';
}
let minuteurRecherche;
$('query').addEventListener('input', () => {
  clearTimeout(minuteurRecherche);
  minuteurRecherche = setTimeout(() => {
    const valeur = $('query').value.trim();
    const erreur = validerRecherche(valeur);
    $('query-error').textContent = erreur;
    $('query').classList.toggle('is-invalid', !!erreur);
    if (erreur) return;
    etat.recherche = valeur;
    afficherListe();
  }, 200);
});
$('search').addEventListener('submit', (event) => event.preventDefault());
document.querySelectorAll('[data-filter]').forEach((chip) => chip.addEventListener('click', () => {
  document.querySelectorAll('[data-filter]').forEach((c) => { c.classList.toggle('active', c === chip); c.setAttribute('aria-pressed', String(c === chip)); });
  etat.filtre = chip.dataset.filter;
  afficherListe();
}));
document.querySelectorAll('[data-view]').forEach((btn) => btn.addEventListener('click', () => {
  document.querySelectorAll('[data-view]').forEach((b) => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
  etat.vue = btn.dataset.view;
  afficherListe();
}));
$('sort').addEventListener('change', () => { etat.tri = $('sort').value; afficherListe(); });

/* ============================================================
   Détail d'un résultat
   ============================================================ */
function jauge(v) {
  const bas = v.critiqueMin ?? (v.refMin != null ? v.refMin - (v.refMax - v.refMin) * 0.6 : 0);
  const haut = v.critiqueMax ?? (v.refMax != null ? v.refMax + ((v.refMax - (v.refMin ?? 0)) || 1) * 0.6 : v.valeur * 1.5);
  const min = Math.min(bas, v.valeur, v.refMin ?? bas);
  const max = Math.max(haut, v.valeur, v.refMax ?? haut);
  const pct = (x) => Math.max(0, Math.min(100, ((x - min) / ((max - min) || 1)) * 100));
  const piste = element('div', undefined, 'range-track');
  piste.setAttribute('aria-hidden', 'true');
  const zone = element('span', undefined, 'range-zone');
  zone.style.left = pct(v.refMin ?? min) + '%';
  zone.style.width = (pct(v.refMax ?? max) - pct(v.refMin ?? min)) + '%';
  const marque = element('span', undefined, 'range-marker ' + v.etat + ' ' + v.niveau);
  marque.style.left = pct(v.valeur) + '%';
  piste.append(zone, marque);
  if (v.precedent) {
    const ancien = element('span', undefined, 'range-previous');
    ancien.style.left = pct(v.precedent.valeur) + '%';
    ancien.title = 'Mesure précédente';
    piste.append(ancien);
  }
  return piste;
}

function sparkline(parametre) {
  const serie = etat.series.find((s) => cle(s.parametre) === cle(parametre));
  if (!serie || serie.points.length < 2) return null;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 30');
  svg.setAttribute('class', 'spark');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Historique de ' + parametre + ' sur ' + serie.points.length + ' mesures');
  const vals = serie.points.map((p) => p.valeur);
  const lo = Math.min(...vals, serie.refMin ?? Infinity);
  const hi = Math.max(...vals, serie.refMax ?? -Infinity);
  const y = (v) => 27 - ((v - lo) / ((hi - lo) || 1)) * 24;
  if (serie.refMin != null && serie.refMax != null) {
    const bande = document.createElementNS(ns, 'rect');
    bande.setAttribute('x', '0'); bande.setAttribute('width', '100');
    bande.setAttribute('y', String(y(serie.refMax))); bande.setAttribute('height', String(Math.max(1, y(serie.refMin) - y(serie.refMax))));
    bande.setAttribute('class', 'spark-band');
    svg.append(bande);
  }
  const pts = serie.points.map((p, i) => [(i / (serie.points.length - 1)) * 96 + 2, y(p.valeur)]);
  const ligne = document.createElementNS(ns, 'polyline');
  ligne.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  ligne.setAttribute('class', 'spark-line');
  svg.append(ligne);
  const dernier = document.createElementNS(ns, 'circle');
  dernier.setAttribute('cx', String(pts.at(-1)[0])); dernier.setAttribute('cy', String(pts.at(-1)[1])); dernier.setAttribute('r', '2.6');
  dernier.setAttribute('class', 'spark-dot ' + serie.points.at(-1).etat);
  svg.append(dernier);
  return svg;
}

function ligneValeur(v) {
  const li = element('li', undefined, 'value-row ' + v.etat);
  const tete = element('div', undefined, 'value-head');
  const nom = element('div', undefined, 'value-name');
  nom.append(element('strong', v.parametre));
  const def = definition(v.parametre);
  if (def) {
    const info = element('details', undefined, 'glossary');
    const sum = element('summary');
    sum.append(icone('fa-info-circle'), document.createTextNode(' C’est quoi ?'));
    info.append(sum, element('p', def));
    nom.append(info);
  }
  const mesure = element('div', undefined, 'value-figure');
  mesure.append(element('span', nombreFr(v.valeur), 'value-number'), element('span', v.unite || '', 'value-unit'), badgeEtat(v));
  tete.append(nom, mesure);
  const pied = element('div', undefined, 'value-foot');
  pied.append(element('span', 'Référence : ' + referenceTexte(v.refMin, v.refMax, v.unite), 'muted-line'));
  if (v.precedent) {
    const comp = element('span', undefined, 'value-compare');
    comp.append(document.createTextNode('Avant : ' + nombreFr(v.precedent.valeur) + unite(v.unite) + ' '), variationNode(v.precedent, v.unite));
    if (v.precedent.evaluation !== 'stable') comp.append(element('em', v.precedent.evaluation === 'amelioration' ? ' amélioration' : ' dégradation', 'eval ' + v.precedent.evaluation));
    pied.append(comp);
  }
  const spark = sparkline(v.parametre);
  li.append(tete, jauge(v), pied);
  if (spark) li.append(spark);
  return li;
}

function questionsMedecin(row) {
  const questions = [];
  for (const v of row.valeurs || []) {
    if (v.etat === 'critique') questions.push('Ma valeur de ' + v.parametre + ' (' + nombreFr(v.valeur) + unite(v.unite) + ') est critique : que dois-je faire dès maintenant ?');
    else if (v.etat === 'anormal') questions.push('Mon taux de ' + v.parametre + ' est ' + (v.niveau === 'faible' ? 'bas' : 'élevé') + ' (' + nombreFr(v.valeur) + unite(v.unite) + ') : faut-il un traitement ou un contrôle ?');
    if (v.precedent?.evaluation === 'degradation') questions.push(v.parametre + ' s’éloigne de la norme depuis le ' + dateFr(v.precedent.date, { day: '2-digit', month: 'short', year: 'numeric' }) + ' : qu’est-ce qui peut l’expliquer ?');
  }
  questions.push('Dans combien de temps dois-je refaire ce bilan ?');
  questions.push('Mon alimentation ou mon activité physique doivent-elles changer ?');
  return [...new Set(questions)];
}

function exporterCsv(row) {
  const lignes = [['Paramètre', 'Valeur', 'Unité', 'Référence min', 'Référence max', 'État', 'Valeur précédente', 'Variation']];
  for (const v of row.valeurs || []) {
    lignes.push([v.parametre, nombreFr(v.valeur), v.unite || '', v.refMin != null ? nombreFr(v.refMin) : '', v.refMax != null ? nombreFr(v.refMax) : '',
      etatBadge(v)[0], v.precedent ? nombreFr(v.precedent.valeur) : '', v.precedent ? nombreFr(v.precedent.variation) : '']);
  }
  const csv = '﻿' + lignes.map((l) => l.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const lien = element('a');
  lien.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  lien.download = 'LabConnect-resultat-' + row.id + '.csv';
  document.body.append(lien);
  lien.click();
  setTimeout(() => { URL.revokeObjectURL(lien.href); lien.remove(); }, 1000);
}

function imprimer() {
  document.body.classList.add('impression');
  window.print();
  setTimeout(() => document.body.classList.remove('impression'), 500);
}

/* Onglets accessibles (flèches gauche/droite) */
const onglets = ['valeurs', 'rapport', 'questions', 'partage'];
function choisirOnglet(nom) {
  for (const o of onglets) {
    const actif = o === nom;
    $('tab-' + o).setAttribute('aria-selected', String(actif));
    $('tab-' + o).tabIndex = actif ? 0 : -1;
    $('panel-' + o).hidden = !actif;
  }
  if (nom === 'partage' && etat.rafraichirPartages) etat.rafraichirPartages(); // compteur de consultations à jour
}
onglets.forEach((o, i) => {
  $('tab-' + o).addEventListener('click', () => choisirOnglet(o));
  $('tab-' + o).addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const suivant = onglets[(i + (event.key === 'ArrowRight' ? 1 : onglets.length - 1)) % onglets.length];
    choisirOnglet(suivant);
    $('tab-' + suivant).focus();
  });
});

/* ============================================================
   Partage sécurisé avec un médecin (lien temporaire + QR code)
   ============================================================ */
const dateHeure = (iso) => new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso.replace(' ', 'T')));
const DUREES_PARTAGE = [[24, '24 heures'], [72, '3 jours'], [168, '7 jours']];

function qrSvg(lignes) {
  const ns = 'http://www.w3.org/2000/svg';
  const n = lignes.length;
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`);
  svg.setAttribute('class', 'share-qr');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'QR code du lien de partage');
  const fond = document.createElementNS(ns, 'rect');
  fond.setAttribute('x', '-2'); fond.setAttribute('y', '-2'); fond.setAttribute('width', String(n + 4)); fond.setAttribute('height', String(n + 4)); fond.setAttribute('fill', '#fff');
  let d = '';
  lignes.forEach((ligne, y) => { [...ligne].forEach((m, x) => { if (m === '1') d += `M${x} ${y}h1v1h-1z`; }); });
  const chemin = document.createElementNS(ns, 'path');
  chemin.setAttribute('d', d);
  chemin.setAttribute('fill', '#361540');
  svg.append(fond, chemin);
  return svg;
}

function tempsRestant(iso) {
  const ms = new Date(iso.replace(' ', 'T')) - new Date();
  if (ms <= 0) return 'expiré';
  const h = Math.floor(ms / 3600000);
  return h >= 24 ? 'expire dans ' + Math.floor(h / 24) + ' j ' + (h % 24) + ' h' : 'expire dans ' + h + ' h ' + Math.floor((ms % 3600000) / 60000) + ' min';
}

async function listePartages(row, cible) {
  const { partages } = await api(base + '/partages');
  const miens = partages.filter((p) => p.resultatId === row.id);
  if (!miens.length) {
    cible.replaceChildren(element('p', 'Aucun lien créé pour ce résultat.', 'muted-line'));
    return;
  }
  const etats = { actif: ['Actif', 'ok'], expire: ['Expiré', 'neutral'], revoque: ['Révoqué', 'pay'] };
  cible.replaceChildren(...miens.map((p) => {
    const li = element('li', undefined, 'share-item ' + p.etat);
    const corps = element('div');
    const [txt, cls] = etats[p.etat];
    const titre = element('strong', p.destinataire + ' ');
    titre.append(element('span', txt, 'mini-chip ' + cls));
    corps.append(titre, element('small', 'Créé le ' + dateFr(p.creeLe, { day: '2-digit', month: 'short' }) + ' · '
      + (p.etat === 'actif' ? tempsRestant(p.expireLe) : 'jusqu’au ' + dateFr(p.expireLe, { day: '2-digit', month: 'short' }))
      + ' · ' + p.consultations + ' consultation' + (p.consultations > 1 ? 's' : '')));
    li.append(avecIcone('span', 'fa-user-md', '', 'share-avatar'), corps);
    if (p.etat === 'actif') {
      const revoquer = button('Révoquer', () => action(revoquer, $('detail-error'), async () => {
        if (!confirmerRevocation(revoquer)) return;
        await api(base + '/partages/' + p.id + '/revoquer', 'POST');
        await listePartages(row, cible);
      }), 'link-btn share-revoke');
      li.append(revoquer);
    }
    return li;
  }));
}

/* Confirmation en deux clics (pas de boîte de dialogue bloquante) */
function confirmerRevocation(bouton) {
  if (bouton.dataset.confirme === '1') return true;
  bouton.dataset.confirme = '1';
  bouton.textContent = 'Confirmer ?';
  setTimeout(() => { bouton.dataset.confirme = ''; bouton.textContent = 'Révoquer'; }, 3000);
  return false;
}

function panneauPartage(row) {
  const panneau = $('panel-partage');
  panneau.replaceChildren();
  etat.rafraichirPartages = null;
  if (row.paiement === 'à payer') {
    const verrou = element('div', undefined, 'locked');
    verrou.append(icone('fa-lock'), element('strong', 'Partage disponible après paiement'),
      element('p', 'Une fois le résultat réglé, vous pourrez l’envoyer à votre médecin par un lien sécurisé et temporaire.'));
    panneau.append(verrou);
    return;
  }
  const intro = element('p', 'Envoyez ce résultat à votre médecin traitant : il le consulte sans compte, en lecture seule, pendant la durée choisie. Vous pouvez révoquer le lien à tout moment.', 'muted-line');
  const form = element('form', undefined, 'share-form');
  form.noValidate = true;
  const champNom = element('div', undefined, 'form-group');
  const labelNom = element('label', 'Médecin destinataire');
  labelNom.htmlFor = 'share-nom';
  const nom = element('input', undefined, 'form-control');
  Object.assign(nom, { id: 'share-nom', type: 'text', placeholder: 'Ex : Dr Sami Ben Ali', autocomplete: 'off' });
  const erreurNom = element('p', '', 'field-error');
  erreurNom.id = 'share-nom-error';
  nom.setAttribute('aria-describedby', 'share-nom-error');
  champNom.append(labelNom, nom, erreurNom);
  const champDuree = element('div', undefined, 'form-group');
  const labelDuree = element('label', 'Durée de validité');
  labelDuree.htmlFor = 'share-duree';
  const duree = element('select', undefined, 'form-control');
  duree.id = 'share-duree';
  duree.append(...DUREES_PARTAGE.map(([h, t]) => new Option(t, String(h), h === 72, h === 72)));
  champDuree.append(labelDuree, duree);
  const generer = element('button', undefined, 'btn auth-btn-sm');
  generer.type = 'submit';
  generer.append(icone('fa-link'), document.createTextNode(' Générer le lien'));
  form.append(champNom, champDuree, generer);

  const resultat = element('div', undefined, 'share-result');
  resultat.hidden = true;
  const liste = element('ul', undefined, 'share-list');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const valeur = nom.value.trim();
    const message = /^[\p{L}.' -]{2,100}$/u.test(valeur) ? '' : 'Indiquez le nom du médecin (2 à 100 lettres).';
    erreurNom.textContent = message;
    nom.classList.toggle('is-invalid', message !== '');
    if (message) return;
    action(generer, $('detail-error'), async () => {
      const lien = await api(base + '/' + row.id + '/partager', 'POST', { destinataire: valeur, duree: Number(duree.value) });
      const texte = element('div', undefined, 'share-link');
      const champ = element('input', undefined, 'form-control');
      Object.assign(champ, { value: lien.url, readOnly: true });
      champ.setAttribute('aria-label', 'Lien de partage');
      const copier = button('Copier', async () => {
        try { await navigator.clipboard.writeText(lien.url); copier.textContent = 'Copié !'; } catch { champ.select(); copier.textContent = 'Ctrl + C'; }
        setTimeout(() => { copier.textContent = 'Copier'; }, 1800);
      }, 'btn auth-btn-sm');
      texte.append(champ, copier);
      const infos = element('div');
      infos.append(element('strong', 'Lien prêt pour ' + lien.destinataire),
        element('p', 'Valable jusqu’au ' + dateHeure(lien.expireLe) + '. Il ne sera plus affiché : copiez-le maintenant ou faites scanner le QR code.', 'muted-line'), texte);
      const courriel = element('a', undefined, 'link-btn');
      courriel.href = 'mailto:?subject=' + encodeURIComponent('Résultat d’analyse – ' + row.titre)
        + '&body=' + encodeURIComponent('Bonjour Docteur,\n\nVoici le lien sécurisé vers mon résultat « ' + row.titre + ' » :\n' + lien.url + '\n\nCordialement.');
      courriel.append(icone('fa-envelope-o'), document.createTextNode(' Envoyer par e-mail'));
      infos.append(courriel);
      resultat.replaceChildren(...(lien.qr.length ? [qrSvg(lien.qr)] : []), infos);
      resultat.hidden = false;
      nom.value = '';
      await listePartages(row, liste);
    });
  });
  const titreListe = element('h3', 'Liens créés pour ce résultat', 'share-title');
  panneau.append(intro, form, resultat, titreListe, liste);
  etat.rafraichirPartages = () => listePartages(row, liste).catch(() => {});
  listePartages(row, liste).catch((e) => liste.replaceChildren(element('p', e.message, 'form-error-line')));
}

async function afficherDetail(id) {
  const row = await api(base + '/' + id);
  etat.courant = row;
  $('detail-error').textContent = '';
  $('detail-title').textContent = row.titre;
  $('detail-kicker').textContent = row.analyse + ' · ' + dateFr(row.dateAnalyse);
  const chips = $('detail-chips');
  chips.replaceChildren();
  if (row.medecin) chips.append(avecIcone('span', 'fa-user-md', row.medecin, 'mini-chip neutral'));
  chips.append(avecIcone('span', 'fa-calendar-check-o', 'Publié le ' + dateFr(row.publishedAt, { day: '2-digit', month: 'short', year: 'numeric' }), 'mini-chip neutral'));
  chips.append(row.paiement === 'à payer' ? avecIcone('span', 'fa-lock', 'À payer · ' + euros(row.montantCentimes), 'mini-chip pay')
    : avecIcone('span', 'fa-check', row.paiement === 'gratuit' ? 'Gratuit' : 'Payé', 'mini-chip ok'));

  /* Valeurs */
  const valeurs = $('panel-valeurs');
  valeurs.replaceChildren();
  if (row.valeurs?.length) {
    const hors = row.valeurs.filter((v) => v.etat !== 'normal').length;
    const resume = element('p', undefined, 'values-summary ' + (hors ? 'warn' : 'ok'));
    resume.append(icone(hors ? 'fa-exclamation-triangle' : 'fa-check-circle'),
      document.createTextNode(' ' + (hors ? hors + ' valeur' + (hors > 1 ? 's' : '') + ' sur ' + row.valeurs.length + ' hors de la référence.' : 'Toutes vos valeurs sont dans la référence.')));
    const liste = element('ul', undefined, 'value-list');
    liste.append(...row.valeurs.map(ligneValeur));
    valeurs.append(resume, liste);
  } else if (row.paiement === 'à payer') {
    const verrou = element('div', undefined, 'locked');
    verrou.append(icone('fa-lock'), element('strong', 'Valeurs disponibles après paiement'),
      element('p', 'Réglez ' + euros(row.montantCentimes) + ' en mode test pour afficher vos valeurs, leur interprétation et le PDF.'));
    valeurs.append(verrou);
  } else {
    valeurs.append(element('p', 'Ce compte rendu ne contient pas de valeurs chiffrées.', 'muted-line'));
  }

  /* Compte rendu */
  const rapport = $('panel-rapport');
  rapport.replaceChildren();
  if (row.compteRendu) {
    rapport.append(element('div', row.compteRendu, 'report-text'));
    const signe = element('p', undefined, 'report-sign');
    signe.append(icone('fa-pencil'), document.createTextNode(' Validé par ' + (row.medecin || 'le biologiste') + (row.valideLe ? ' le ' + dateFr(row.valideLe) : '')));
    rapport.append(signe);
  } else {
    rapport.append(element('p', 'Le compte rendu est visible après le règlement des frais.', 'muted-line'));
  }

  /* Questions au médecin */
  const questions = $('panel-questions');
  const qs = questionsMedecin(row);
  const ol = element('ol', undefined, 'question-list');
  ol.append(...qs.map((q) => element('li', q)));
  const copier = button('Copier les questions', async () => {
    try {
      await navigator.clipboard.writeText(qs.map((q, i) => (i + 1) + '. ' + q).join('\n'));
      copier.textContent = 'Copié !';
    } catch {
      copier.textContent = 'Copie impossible';
    }
    setTimeout(() => { copier.textContent = 'Copier les questions'; }, 1800);
  }, 'btn auth-btn-sm auth-btn-outline');
  questions.replaceChildren(element('p', 'Préparez votre consultation : ces questions sont générées à partir de vos valeurs.', 'muted-line'), ol, copier);

  /* Partage sécurisé avec un médecin */
  panneauPartage(row);

  /* Actions */
  const actions = $('detail-actions');
  actions.replaceChildren();
  if (row.paiement !== 'à payer') {
    const pdf = element('a', undefined, 'btn auth-btn-sm');
    pdf.append(icone('fa-download'), document.createTextNode(' Télécharger le PDF sécurisé'));
    pdf.href = routeUrl(base + '/' + id + '/pdf');
    actions.append(pdf);
  } else if (row.montantCentimes <= 0) {
    actions.append(element('p', 'Les frais de ce résultat ne sont pas encore définis : contactez le laboratoire.', 'form-error-line'));
  } else if (row.paiementDisponible) {
    const payer = button('Payer ' + euros(row.montantCentimes) + ' (test)', () => action(payer, $('detail-error'), async () => {
      const resultat = await api(base + '/' + id + '/payer', 'POST');
      if (resultat.paid) {
        await recharger();
        await afficherDetail(id);
      } else if (resultat.simulation) {
        location.assign(routeUrl('/resultats/paiement?id=' + id));
      } else {
        location.assign(resultat.url);
      }
    }), 'btn auth-btn-sm');
    actions.append(payer);
    if (row.paiementEnCours) {
      const verifier = button('Vérifier le paiement', () => action(verifier, $('detail-error'), async () => {
        const p = await api(base + '/' + id + '/synchroniser', 'POST');
        if (p.paiement !== 'payé') throw new Error('Paiement en attente de confirmation.');
        await recharger();
        await afficherDetail(id);
      }), 'btn auth-btn-sm auth-btn-outline');
      actions.append(verifier);
    }
  }
  if (row.valeurs?.length) {
    const evo = element('a', undefined, 'btn auth-btn-sm auth-btn-outline');
    evo.append(icone('fa-line-chart'), document.createTextNode(' Évolution'));
    evo.href = routeUrl('/resultats/evolution');
    actions.append(evo,
      button('Exporter CSV', () => exporterCsv(row), 'btn auth-btn-sm auth-btn-outline'),
      button('Imprimer', imprimer, 'btn auth-btn-sm auth-btn-outline'));
  }
  choisirOnglet('valeurs');
  if (!$('detail').open) $('detail').showModal();
}

/* ============================================================
   Comparateur de deux comptes rendus
   ============================================================ */
function basculerSelection(id, box) {
  if (box.checked) {
    if (etat.selection.size >= 2) {
      box.checked = false;
      notice('Vous pouvez comparer deux comptes rendus à la fois.');
      return;
    }
    etat.selection.add(id);
  } else {
    etat.selection.delete(id);
  }
  majBarreComparaison();
}

function majBarreComparaison() {
  const n = etat.selection.size;
  $('compare-bar').hidden = n === 0;
  $('compare-label').textContent = n + ' sélectionné' + (n > 1 ? 's' : '') + (n < 2 ? ' · choisissez-en ' + (2 - n) + ' de plus' : '');
  $('compare-go').disabled = n !== 2;
}

$('compare-clear').addEventListener('click', () => {
  etat.selection.clear();
  majBarreComparaison();
  afficherListe();
});

$('compare-go').addEventListener('click', () => action($('compare-go'), $('detail-error'), async () => {
  const [a, b] = (await Promise.all([...etat.selection].map((id) => api(base + '/' + id))))
    .sort((x, y) => (x.dateAnalyse || '').localeCompare(y.dateAnalyse || ''));
  const params = new Map();
  for (const [index, r] of [a, b].entries()) {
    for (const v of r.valeurs || []) {
      const k = cle(v.parametre);
      if (!params.has(k)) params.set(k, { nom: v.parametre, unite: v.unite, ref: v, valeurs: [null, null] });
      params.get(k).valeurs[index] = v;
    }
  }
  const table = element('table', undefined, 'table compare-table');
  const thead = element('thead');
  const tr = element('tr');
  tr.append(element('th', 'Paramètre'), element('th', a.titre + ' (' + dateFr(a.dateAnalyse, { day: '2-digit', month: 'short', year: '2-digit' }) + ')'),
    element('th', b.titre + ' (' + dateFr(b.dateAnalyse, { day: '2-digit', month: 'short', year: '2-digit' }) + ')'), element('th', 'Écart'), element('th', 'Bilan'));
  for (const th of tr.children) th.scope = 'col';
  thead.append(tr);
  const tbody = element('tbody');
  for (const p of params.values()) {
    const [va, vb] = p.valeurs;
    const ligne = element('tr');
    const cell = (v) => {
      const td = element('td');
      if (!v) { td.textContent = '—'; return td; }
      td.append(document.createTextNode(nombreFr(v.valeur) + unite(v.unite) + ' '), badgeEtat(v));
      return td;
    };
    let ecart = '—';
    let bilan = element('span', 'Non comparable', 'muted-line');
    if (va && vb) {
      const d = vb.valeur - va.valeur;
      ecart = (d > 0 ? '▲ +' : d < 0 ? '▼ −' : '= ') + nombreFr(Math.abs(d)) + unite(p.unite) + (va.valeur ? ' (' + (d >= 0 ? '+' : '−') + nombreFr(Math.round(Math.abs(d / va.valeur * 100) * 10) / 10) + ' %)' : '');
      const dist = (v) => (v.refMin != null && v.valeur < v.refMin ? v.refMin - v.valeur : v.refMax != null && v.valeur > v.refMax ? v.valeur - v.refMax : 0);
      const da = dist(va); const db = dist(vb);
      bilan = db < da - 1e-9 ? element('em', 'Amélioration', 'eval amelioration') : db > da + 1e-9 ? element('em', 'Dégradation', 'eval degradation') : element('em', 'Stable', 'eval stable');
    }
    const tdBilan = element('td');
    tdBilan.append(bilan);
    ligne.append(element('th', p.nom), cell(va), cell(vb), element('td', ecart), tdBilan);
    ligne.firstChild.scope = 'row';
    tbody.append(ligne);
  }
  table.append(thead, tbody);
  const wrap = element('div', undefined, 'table-responsive');
  wrap.append(table);
  $('compare-body').replaceChildren(params.size ? wrap : element('p', 'Ces comptes rendus n’ont aucune valeur chiffrée commune.', 'muted-line'));
  $('compare').showModal();
}));

/* ============================================================
   Chargement
   ============================================================ */
async function recharger(verifierPaiement = false) {
  let rows = await api(base + '?q=');
  if (verifierPaiement) {
    const enCours = rows.filter((r) => r.paiementEnCours);
    const verifs = await Promise.allSettled(enCours.map((r) => api(base + '/' + r.id + '/synchroniser', 'POST')));
    if (verifs.some((v) => v.status === 'fulfilled' && v.value.paiement === 'payé')) {
      notice('Paiement de test confirmé.');
      rows = await api(base + '?q=');
    } else if (enCours.length) {
      notice('Le paiement de test est en attente de confirmation.');
    }
  }
  etat.rows = rows;
  etat.series = (await api(base + '/evolution').catch(() => ({ series: [] }))).series || [];
  tableauDeBord();
  afficherListe();
}

async function init() {
  const session = await Espace.session;
  if (!session.authenticated) {
    $('auth').hidden = false;
    return;
  }
  if (session.user.role === 'admin') {
    $('admin-gate').hidden = false;
    return;
  }
  const prenom = session.user.name.split(' ')[0];
  const heure = new Date().getHours();
  $('hero-title').textContent = (heure < 18 ? 'Bonjour, ' : 'Bonsoir, ') + prenom;
  $('hero-date').textContent = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  $('hero-actions').hidden = false;
  $('dashboard').hidden = false;

  const params = new URLSearchParams(location.search);
  const retour = params.get('retour') === 'paiement';
  const ouvrir = Number(params.get('ouvrir'));
  if (retour || ouvrir) history.replaceState(null, '', routeUrl('/resultats/'));
  await recharger(retour);
  if (Number.isInteger(ouvrir) && ouvrir > 0) await afficherDetail(ouvrir).catch((e) => notice(e.message));
}

init().catch((error) => notice(error.message));
