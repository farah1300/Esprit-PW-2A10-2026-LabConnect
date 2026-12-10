'use strict';

const $ = (id) => document.getElementById(id);
const euros = (centimes) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(centimes / 100);
const libelle = { brouillon: 'Brouillon', valide: 'Validé', publie: 'Publié' };

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action, className = 'btn secondary') {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function routeUrl(path) {
  const [route, query] = path.split('?', 2);
  const params = new URLSearchParams(query);
  params.set('route', route);
  return 'index.php?' + params.toString();
}

async function api(path, method = 'GET', body = {}) {
  const options = method === 'GET' ? {} : {
    method, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content }, body: JSON.stringify(body)
  };
  const response = await fetch(routeUrl(path), options);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !path.startsWith('/api/auth') && !location.search.includes('connexion')) {
    // Session expirée (30 min d'inactivité) ou fermée ailleurs : retour à la page de connexion
    location.assign(routeUrl('/connexion') + '&expire=1');
  }
  if (!response.ok) {
    throw Object.assign(new Error(data.error || 'Une erreur est survenue. Réessayez.'), { status: response.status });
  }
  return data;
}

async function action(trigger, error, work) {
  error.textContent = '';
  trigger.disabled = true;
  try {
    await work();
  } catch (failure) {
    error.textContent = failure.message;
  } finally {
    trigger.disabled = false;
  }
}

function details(entries, report) {
  const list = element('dl', undefined, 'meta');
  for (const [label, value] of entries) {
    list.append(element('dt', label), element('dd', value || '—'));
  }
  const body = $('detail-body');
  body.replaceChildren(list);
  if (report) body.append(element('div', report, 'report'));
}

function bindSearch(work) {
  $('search').addEventListener('submit', (event) => {
    event.preventDefault();
    action(event.submitter || $('search').querySelector('button'), $('notice'), async () => {
      const query = $('query').value.trim();
      if (query.length > 150) throw new Error('La recherche est limitée à 150 caractères.');
      await work(query);
    });
  });
}

document.querySelectorAll('[data-close]').forEach((node) => {
  node.addEventListener('click', () => $(node.dataset.close).close());
});

const nombreFr = (valeur) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(valeur);
// Détection d'anomalies : Normal / Élevé / Faible (et critique élevé / critique faible).
function etatBadge(item) {
  if (item.etat === 'critique') return ['Critique ' + (item.niveau === 'faible' ? 'faible' : 'élevé'), 'critique'];
  if (item.etat === 'anormal') return [item.niveau === 'faible' ? 'Faible' : 'Élevé', 'attente'];
  return ['Normal', 'confirme'];
}

function badgeEtat(item) {
  const [texte, classe] = etatBadge(item);
  return element('span', texte, 'badge ' + classe);
}

const flecheSens = { hausse: '▲', baisse: '▼', stable: '=' };

// Comparaison avec la mesure précédente du même paramètre.
function variationNode(precedent, unite) {
  if (!precedent) return element('span', '—', 'muted');
  const signe = precedent.variation > 0 ? '+' : precedent.variation < 0 ? '−' : '';
  let texte = flecheSens[precedent.sens] + ' ' + signe + nombreFr(Math.abs(precedent.variation));
  if (precedent.variationPct != null) texte += ' (' + signe + nombreFr(Math.abs(precedent.variationPct)) + ' %)';
  const noeud = element('span', texte, 'variation ' + precedent.evaluation);
  noeud.title = 'Mesure précédente : ' + nombreFr(precedent.valeur) + (unite ? ' ' + unite : '') + ' le ' + precedent.date.split('-').reverse().join('/');
  return noeud;
}

function referenceTexte(refMin, refMax, unite) {
  const suffixe = unite ? ' ' + unite : '';
  if (refMin != null && refMax != null) return nombreFr(refMin) + ' – ' + nombreFr(refMax) + suffixe;
  if (refMin != null) return '≥ ' + nombreFr(refMin) + suffixe;
  if (refMax != null) return '≤ ' + nombreFr(refMax) + suffixe;
  return '—';
}

// Tableau en lecture seule des valeurs mesurées d'un résultat (admin et patient).
function valuesTable(valeurs) {
  const wrap = element('div', undefined, 'table-wrap values-table');
  const table = element('table');
  const head = element('tr');
  const comparaison = valeurs.some((valeur) => valeur.precedent);
  for (const titre of ['Paramètre', 'Valeur', 'Référence', 'État', ...(comparaison ? ['Précédent', 'Variation'] : [])]) head.append(element('th', titre));
  const thead = element('thead');
  thead.append(head);
  table.append(thead);
  const body = element('tbody');
  for (const valeur of valeurs) {
    const tr = element('tr');
    const etat = element('td');
    etat.append(badgeEtat(valeur));
    tr.append(element('td', valeur.parametre), element('td', nombreFr(valeur.valeur) + (valeur.unite ? ' ' + valeur.unite : '')),
      element('td', referenceTexte(valeur.refMin, valeur.refMax, valeur.unite)), etat);
    if (comparaison) {
      const precedent = element('td', valeur.precedent ? nombreFr(valeur.precedent.valeur) : '—');
      const variation = element('td');
      variation.append(variationNode(valeur.precedent, valeur.unite));
      tr.append(precedent, variation);
    }
    body.append(tr);
  }
  table.append(body);
  wrap.append(table);
  return wrap;
}
