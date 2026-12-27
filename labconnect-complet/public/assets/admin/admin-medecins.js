/* ============================================================
   LabConnect – Administration : médecins responsables des résultats
   Tout bouton [data-add-doctor] ouvre l'ajout. La liste allDoctors vient de loadResults() (admin-resultats.js).
   ============================================================ */
'use strict';

function renderDoctors() {
  $('empty-doctors').style.display = allDoctors.length ? 'none' : 'block';
  $('rows-doctors').innerHTML = allDoctors.map((m) => `<tr><td><b>${esc(m.nom)}</b></td><td>${esc(m.specialite || '—')}</td><td>${m.resultats}</td>
    <td>${m.id && !m.resultats ? `<button type="button" class="act del" data-del-doctor="${m.id}">Retirer</button>` : '<small class="muted">Lié à des résultats</small>'}</td></tr>`).join('');
}

function openDoctorForm() {
  $('doctor-form').reset();
  $('dc-err').textContent = '';
  $('doctor-modal').hidden = false;
  $('dc-name').focus();
}

$('doctor-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('dc-err').textContent = '';
  $('dc-save').disabled = true;
  try {
    const { medecin } = await send('/api/admin/medecins', 'POST', { nom: $('dc-name').value, specialite: $('dc-spec').value });
    $('doctor-modal').hidden = true;
    await loadResults();
    $('fr-doctor').value = medecin.nom;   /* déjà choisi si un résultat est en cours de saisie */
    notify(`${medecin.nom} ajouté à la liste.`, 'ok');
  } catch (err) {
    $('dc-err').textContent = err.message;
  } finally {
    $('dc-save').disabled = false;
  }
});

async function removeDoctor(id) {
  const m = allDoctors.find((x) => x.id === id);
  if (!m || !await ask(`${m.nom} sera retiré de la liste.`, 'Retirer')) return;
  await send(`/api/admin/medecins/${id}`, 'DELETE');
  await loadResults();
  notify('Médecin retiré.', 'ok');
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-add-doctor]')) openDoctorForm();
  const retirer = e.target.closest('[data-del-doctor]');
  if (retirer) removeDoctor(Number(retirer.dataset.delDoctor)).catch(showError);
  const fermer = e.target.closest('[data-close-modal]');
  if (fermer) $(fermer.dataset.closeModal).hidden = true;
});
