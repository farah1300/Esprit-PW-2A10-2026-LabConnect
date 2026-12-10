'use strict';

/* Back Office – Journal d'audit global (filtres validés en JS puis côté serveur). */
let entrees = [];

function valider() {
  const q = $('j-q').value.trim();
  const du = $('j-du').value;
  const au = $('j-au').value;
  let err = '';
  if (q.length > 100) err = 'La recherche est limitée à 100 caractères.';
  else if (/[<>{}]/.test(q)) err = 'Caractères non autorisés : < > { }.';
  else if (du && au && du > au) err = 'La date de début doit précéder la date de fin.';
  $('j-error').textContent = err;
  $('j-q').classList.toggle('is-invalid', err.startsWith('La recherche') || err.startsWith('Caract'));
  $('j-du').classList.toggle('is-invalid', err.startsWith('La date'));
  $('j-au').classList.toggle('is-invalid', err.startsWith('La date'));
  return !err;
}

function afficher() {
  $('j-count').textContent = '(' + entrees.length + ')';
  const parAction = new Map();
  for (const e of entrees) parAction.set(e.libelle, (parAction.get(e.libelle) || 0) + 1);
  $('j-chips').replaceChildren(...[...parAction].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([l, n]) => element('span', l + ' · ' + n, 'badge info')));
  const css = { publication: 'confirme', republication: 'confirme', validation: 'info', validation_correction: 'info', suppression: 'critique',
    relance: 'attente', confirmation_critique: 'alerte', pdf: 'neutre', creation: 'info', modification: 'neutre', correction: 'attente', acces_refuse: 'critique', partage: 'info', partage_revoque: 'attente', partage_consulte: 'neutre' };
  $('journal').replaceChildren(...entrees.map((e) => {
    const tr = element('tr');
    const date = element('td');
    const d = element('div', undefined, 'cell-main');
    d.append(element('strong', BO.dateFr(e.date, { day: '2-digit', month: '2-digit', year: 'numeric' })), element('small', e.date.slice(11, 16) + ' · ' + BO.depuis(e.date)));
    date.append(d);
    const act = element('td');
    act.append(element('span', e.libelle, 'badge ' + (css[e.action] || 'neutre')));
    const res = element('td');
    if (e.titre) {
      const a = element('a', '#' + e.resultatId + ' · ' + e.titre);
      a.href = routeUrl('/admin/resultats?ouvrir=' + e.resultatId);
      res.append(a);
    } else {
      res.append(element('span', '#' + e.resultatId + ' (supprimé)', 'muted'));
    }
    const det = element('td');
    if (e.note) det.append(element('span', e.note, 'journal-note'));
    if (e.changements.length) {
      const dd = element('details', undefined, 'tool-form');
      dd.append(element('summary', e.changements.length + ' changement(s)'));
      for (const c of e.changements) {
        const diff = element('div', undefined, 'journal-diff');
        diff.append(element('b', c.champ + ' : '), element('del', c.avant || '(vide)'), document.createTextNode(' → '), element('ins', c.apres || '(vide)'));
        dd.append(diff);
      }
      det.append(dd);
    }
    if (!e.note && !e.changements.length) det.append(element('span', '—', 'muted'));
    tr.append(date, act, res, element('td', e.patient || '—'), element('td', e.acteur), det);
    return tr;
  }));
  $('j-empty').hidden = entrees.length !== 0;
}

async function charger() {
  const p = new URLSearchParams({ limite: '200' });
  for (const [cle, id] of [['q', 'j-q'], ['action', 'j-action'], ['du', 'j-du'], ['au', 'j-au']]) if ($(id).value.trim()) p.set(cle, $(id).value.trim());
  const data = await api(BO.base + '/journal?' + p.toString());
  if ($('j-action').options.length === 1) {
    $('j-action').append(...Object.entries(data.actions).map(([k, v]) => new Option(v, k)));
  }
  entrees = data.journal;
  afficher();
}

$('j-filters').addEventListener('submit', (e) => {
  e.preventDefault();
  if (valider()) charger().catch((err) => BO.toast(err.message, 'erreur'));
});
$('j-reset').addEventListener('click', () => {
  for (const id of ['j-q', 'j-action', 'j-du', 'j-au']) $(id).value = '';
  valider();
  charger().catch((err) => BO.toast(err.message, 'erreur'));
});
$('j-export').addEventListener('click', () => {
  const lignes = [['Date', 'Action', 'Résultat', 'Titre', 'Patient', 'Acteur', 'Note', 'Changements']];
  for (const e of entrees) lignes.push([e.date, e.libelle, e.resultatId, e.titre || '', e.patient || '', e.acteur, e.note || '',
    e.changements.map((c) => c.champ + ' : ' + c.avant + ' → ' + c.apres).join(' | ')]);
  BO.csv('LabConnect-journal.csv', lignes);
  BO.toast(entrees.length + ' événement(s) exporté(s).');
});

charger().catch((err) => BO.toast(err.message, 'erreur'));
