/* ============================================================
   LabConnect – Administration : circuit de validation (À valider → À publier → Publiés)
   Chargé après admin-resultats.js, dont il réutilise allResults, resultActions, resultFlags, resultAction et runBatch.
   ============================================================ */
'use strict';

const SUITE = { brouillon: ['valide', 'valider'], valide: ['publie', 'publier'] };   /* étape → [étape suivante, action] */
const colonnes = [...document.querySelectorAll('.kanban section')];
let draggedResult = null;

const parPriorite = (a, b) => b.priorite.score - a.priorite.score || a.id - b.id;
const urgence = (r) => (r.priorite.score >= 100 ? 'p-haute' : r.priorite.score >= 40 ? 'p-moyenne' : '');

function circuitCard(r) {
  return `<li class="kcarte ${urgence(r)}" data-kid="${r.id}" ${SUITE[r.etape] ? 'draggable="true"' : ''}>
    <b>${esc(r.titre)}</b><small>${esc(r.patient)} · prélevé le ${dayFr(r.dateAnalyse)}${r.priorite.raisons.length ? `<br>${esc(r.priorite.raisons.join(' · '))}` : ''}</small>
    ${resultFlags(r)}
    ${r.etape === 'publie' ? '' : r.alertes.map((a) => `<span class="refusal-note">⚠ ${esc(a.message)}</span>`).join('')}
    <div class="acts">${resultActions(r, true)}</div></li>`;
}

/* Dossiers validables ensemble : ni alerte, ni valeur critique */
const sansAlerte = () => allResults.filter((r) => r.etape === 'brouillon' && !r.alertes.length && !r.critique).map((r) => r.id);

function renderCircuit() {
  const limite = Date.now() - 30 * 86400000;
  colonnes.forEach((c) => {
    const list = allResults.filter((r) => r.etape === c.dataset.etape && (r.etape !== 'publie' || Date.parse(r.publieLe) >= limite));
    list.sort(c.dataset.etape === 'publie' ? (a, b) => b.publieLe.localeCompare(a.publieLe) : parPriorite);
    c.querySelector('.nav-badge').textContent = list.length;
    c.querySelector('ul').innerHTML = list.map(circuitCard).join('') || '<li class="muted">Aucun dossier.</li>';
  });
  const n = sansAlerte().length;
  $('k-lot').textContent = `Valider les dossiers sans alerte (${n})`;
  $('k-lot').disabled = !n;
}

/* ---------- Glisser-déposer : une seule étape à la fois, avec les mêmes contrôles que les boutons ---------- */
const suivante = () => draggedResult && SUITE[draggedResult.etape][0];
document.querySelector('.kanban').addEventListener('dragstart', (e) => {
  const carte = e.target.closest('[data-kid]');
  draggedResult = carte ? allResults.find((r) => r.id === Number(carte.dataset.kid)) : null;
  if (!draggedResult || !SUITE[draggedResult.etape]) { draggedResult = null; return; }
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', carte.dataset.kid);
  colonnes.forEach((c) => c.classList.toggle('cible', c.dataset.etape === suivante()));
});
document.querySelector('.kanban').addEventListener('dragend', () => {
  draggedResult = null;
  colonnes.forEach((c) => c.classList.remove('cible'));
});
colonnes.forEach((c) => {
  c.addEventListener('dragover', (e) => { if (c.dataset.etape === suivante()) e.preventDefault(); });
  c.addEventListener('drop', (e) => {
    if (c.dataset.etape !== suivante()) return;
    e.preventDefault();
    resultAction(draggedResult.id, SUITE[draggedResult.etape][1]);
  });
});
$('k-lot').addEventListener('click', () => {
  const ids = sansAlerte();
  runBatch(ids, resultUrl('valider'), `Valider ${ids.length} dossier(s) sans alerte ?`).catch(showError);
});
