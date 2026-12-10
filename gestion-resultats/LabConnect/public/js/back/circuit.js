'use strict';

/* ============================================================
   Back Office – Circuit de validation (Kanban) + contrôle qualité
   - Glisser-déposer : Brouillon → Validé (POST /valider) → Publié (POST /publier).
     Les règles restent appliquées par le serveur (critique non confirmée = publication refusée).
   - Contrôle qualité : GET /api/resultats/admin/qualite (Model/Qualite.php) :
     delta check, plausibilité, cohérence d'unité/référence, score de priorité.
   - Validation par lot des brouillons sans aucune alerte.
   ============================================================ */
const CK = { rows: [], qualite: {}, glisse: null };
const ORDRE = ['brouillon', 'valide', 'publie'];
const colonneDe = (r) => r.revisionStatut ?? r.statut;
const q = (r) => CK.qualite[r.id] || { alertes: [], priorite: 0, raisons: [] };

async function charger() {
  const [rows, qualite] = await Promise.all([BO.resultats(true), api(BO.base + '/qualite')]);
  CK.rows = rows;
  CK.qualite = qualite.resultats || {};
  afficher();
}

/* ---------- Synthèse et liste des alertes ---------- */
function synthese() {
  const ouverts = CK.rows.filter((r) => colonneDe(r) !== 'publie');
  const alertes = CK.rows.flatMap((r) => q(r).alertes.map((a) => ({ ...a, r })));
  const alertesOuvertes = alertes.filter((a) => colonneDe(a.r) !== 'publie');
  $('q-alertes').textContent = alertesOuvertes.length;
  $('q-alertes-note').textContent = alertesOuvertes.filter((a) => a.niveau === 'haute').length + ' haute(s) sur les dossiers ouverts';
  $('q-delta').textContent = alertes.filter((a) => a.type === 'delta').length;
  $('q-critiques').textContent = ouverts.filter((r) => r.critique && !r.critiqueConfirmee).length;
  const prets = CK.rows.filter((r) => colonneDe(r) === 'brouillon' && !q(r).alertes.length && !r.critique);
  $('q-prets').textContent = prets.length;
  $('lot-valider').disabled = !prets.length;

  const tri = alertesOuvertes.sort((a, b) => (a.niveau === 'haute' ? 0 : 1) - (b.niveau === 'haute' ? 0 : 1));
  if (!tri.length) {
    $('qc-liste').replaceChildren(element('li', 'Aucune anomalie détectée sur les dossiers en cours. ✔', 'qc-ok'));
    return;
  }
  $('qc-liste').replaceChildren(...tri.slice(0, 8).map((a) => {
    const li = element('li', undefined, 'qc-item ' + a.niveau);
    const ic = element('i', undefined, 'fa ' + ({ delta: 'fa-exchange', improbable: 'fa-exclamation-triangle', unite: 'fa-balance-scale', reference: 'fa-sliders' }[a.type] || 'fa-flag'));
    ic.setAttribute('aria-hidden', 'true');
    const corps = element('div');
    corps.append(element('strong', a.r.patient + ' · ' + a.r.titre), element('small', a.message));
    const ouvrir = element('a', 'Vérifier', 'btn secondary sm');
    ouvrir.href = routeUrl('/admin/resultats?ouvrir=' + a.r.id);
    li.append(ic, corps, element('span', a.niveau === 'haute' ? 'Haute' : 'Moyenne', 'badge ' + (a.niveau === 'haute' ? 'critique' : 'alerte')), ouvrir);
    return li;
  }));
}

/* ---------- Cartes ---------- */
function carte(r) {
  const col = colonneDe(r);
  const qc = q(r);
  const li = element('li', undefined, 'kcarte');
  li.draggable = col !== 'publie';
  li.dataset.id = r.id;
  li.dataset.colonne = col;
  li.setAttribute('aria-label', r.titre + ', ' + r.patient + ', priorité ' + qc.priorite);

  const prio = element('div', undefined, 'kprio');
  const niveau = qc.priorite >= 100 ? 'haute' : qc.priorite >= 40 ? 'moyenne' : 'basse';
  prio.classList.add(niveau);
  prio.style.setProperty('--p', Math.min(100, qc.priorite / 2) + '%');
  prio.title = 'Priorité ' + qc.priorite + (qc.raisons.length ? ' : ' + qc.raisons.join(', ') : '');

  const tete = element('div', undefined, 'ktete');
  tete.append(element('span', BO.initiales(r.patient), 'av'), (() => {
    const d = element('div');
    d.append(element('strong', r.titre), element('small', r.patient + ' · ' + r.analyse + ' · ' + BO.dateFr(r.dateAnalyse)));
    return d;
  })());
  const badges = BO.statutBadge(r);
  badges.querySelector('.badge')?.remove(); // le statut est déjà donné par la colonne
  if (qc.alertes.length) {
    const b = element('span', qc.alertes.length + ' alerte' + (qc.alertes.length > 1 ? 's' : '') + ' QC', 'badge ' + (qc.alertes.some((a) => a.niveau === 'haute') ? 'critique' : 'alerte'));
    b.title = qc.alertes.map((a) => a.message).join('\n');
    badges.append(b);
  }
  if (niveau === 'haute' && col !== 'publie') badges.prepend(element('span', 'Priorité haute', 'badge kbadge-prio'));
  li.append(prio, tete, badges);
  if (qc.raisons.length && col !== 'publie') li.append(element('p', qc.raisons.join(' · '), 'kraisons'));

  const actions = element('div', undefined, 'kactions');
  const ouvrir = element('a', 'Ouvrir', 'btn secondary sm');
  ouvrir.href = routeUrl('/admin/resultats?ouvrir=' + r.id);
  actions.append(ouvrir);
  if (col === 'brouillon') actions.append(button('Valider →', () => deplacer(r, 'valide', li), 'btn sm'));
  if (col === 'valide') {
    if (r.critique && !r.critiqueConfirmee) actions.append(button('Confirmer la valeur critique', () => confirmerCritique(r, li), 'btn danger sm'));
    actions.append(button('Publier →', () => deplacer(r, 'publie', li), 'btn success sm'));
  }
  li.append(actions);

  li.addEventListener('dragstart', (e) => {
    CK.glisse = r;
    li.classList.add('glisse');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(r.id));
    document.querySelectorAll('.kanban-zone').forEach((z) => z.classList.toggle('cible-ok', z.dataset.cible === ORDRE[ORDRE.indexOf(col) + 1]));
  });
  li.addEventListener('dragend', () => {
    li.classList.remove('glisse');
    document.querySelectorAll('.kanban-zone').forEach((z) => z.classList.remove('cible-ok', 'survol'));
  });
  return li;
}

function afficher() {
  synthese();
  const limite = Date.now() - 30 * 86400000;
  for (const col of ORDRE) {
    let liste = CK.rows.filter((r) => colonneDe(r) === col);
    if (col === 'publie') liste = liste.filter((r) => !r.publishedAt || new Date(r.publishedAt.replace(' ', 'T')).getTime() >= limite);
    liste.sort((a, b) => q(b).priorite - q(a).priorite || (a.creeLe || '').localeCompare(b.creeLe || ''));
    $('k-' + col).textContent = liste.length;
    const zone = document.querySelector('.kanban-zone[data-cible="' + col + '"]');
    zone.replaceChildren(...(liste.length ? liste.map(carte) : [element('li', col === 'publie' ? 'Aucune publication récente.' : 'Rien à traiter. ✔', 'kvide')]));
  }
}

/* ---------- Actions ---------- */
async function deplacer(r, cible, li) {
  const depuis = colonneDe(r);
  if (ORDRE.indexOf(cible) !== ORDRE.indexOf(depuis) + 1) {
    BO.toast(depuis === 'publie' ? 'Un résultat publié se modifie par une correction (page Résultats).' : 'Le circuit se suit dans l’ordre : brouillon → validé → publié.', 'erreur');
    secouer(li);
    return;
  }
  if (cible === 'publie' && r.critique && !r.critiqueConfirmee) {
    BO.toast('Publication bloquée : confirmez d’abord la valeur critique (bouton rouge de la carte).', 'erreur');
    secouer(li);
    return;
  }
  if (cible === 'publie' && !confirm('Publier « ' + r.titre + ' » dans l’espace de ' + r.patient + ' ? Le patient sera notifié.')) return;
  if (cible === 'valide' && q(r).alertes.some((a) => a.niveau === 'haute')
    && !confirm('Ce dossier a une alerte qualité haute :\n\n' + q(r).alertes.map((a) => '• ' + a.message).join('\n') + '\n\nValider quand même ?')) return;
  li?.classList.add('en-cours');
  try {
    await api(BO.base + '/' + r.id + '/' + (cible === 'valide' ? 'valider' : 'publier'), 'POST');
    BO.toast(cible === 'valide' ? 'Résultat validé.' : 'Résultat publié : le patient est notifié.');
    await charger();
    BO.compteurs();
  } catch (e) {
    li?.classList.remove('en-cours');
    secouer(li);
    BO.toast(e.message, 'erreur');
  }
}

async function confirmerCritique(r, li) {
  if (!confirm('Confirmer la valeur critique de « ' + r.titre + ' » ? (le médecin a été prévenu)')) return;
  try {
    await api(BO.base + '/' + r.id + '/confirmer-critique', 'POST');
    BO.toast('Valeur critique confirmée : la publication est débloquée.');
    await charger();
  } catch (e) {
    secouer(li);
    BO.toast(e.message, 'erreur');
  }
}

function secouer(li) {
  if (!li) return;
  li.classList.remove('secoue');
  void li.offsetWidth;
  li.classList.add('secoue');
}

/* Zones de dépôt */
document.querySelectorAll('.kanban-zone').forEach((zone) => {
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('survol'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('survol'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('survol');
    const r = CK.glisse;
    CK.glisse = null;
    if (!r || zone.dataset.cible === colonneDe(r)) return;
    deplacer(r, zone.dataset.cible, document.querySelector('.kcarte[data-id="' + r.id + '"]'));
  });
});

/* Validation par lot : brouillons sans alerte qualité et sans valeur critique */
$('lot-valider').addEventListener('click', async () => {
  const prets = CK.rows.filter((r) => colonneDe(r) === 'brouillon' && !q(r).alertes.length && !r.critique);
  if (!prets.length || !confirm('Valider ' + prets.length + ' brouillon(s) sans alerte qualité ?')) return;
  $('lot-valider').disabled = true;
  let ok = 0;
  for (const r of prets) {
    try { await api(BO.base + '/' + r.id + '/valider', 'POST'); ok++; } catch (e) { BO.toast(r.titre + ' : ' + e.message, 'erreur'); }
  }
  BO.toast(ok + ' résultat(s) validé(s).');
  await charger();
  BO.compteurs();
});

$('qc-aide').addEventListener('click', () => {
  const ouvert = $('qc-explication').hidden;
  $('qc-explication').hidden = !ouvert;
  $('qc-aide').setAttribute('aria-expanded', String(ouvert));
});

BO.session.then(charger).catch((e) => BO.toast(e.message, 'erreur'));
