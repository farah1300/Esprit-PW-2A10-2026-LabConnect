/* ============================================================
   LabConnect – Tableau de bord administrateur complet
   ============================================================ */
'use strict';

let allAppointments = [];
let allUsers = [];
let allLabs = [];
let allAnalyses = [];
let currentAdmin = null;
let selectedSlot = '';

const $ = (id) => document.getElementById(id);

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

const statusClasses = {
  'en attente': 'attente',
  'confirmé': 'confirme',
  'refusé': 'refuse',
  'annulé': 'annule'
};

const DAYS = [['mon', 'Lundi'], ['tue', 'Mardi'], ['wed', 'Mercredi'], ['thu', 'Jeudi'], ['fri', 'Vendredi'], ['sat', 'Samedi'], ['sun', 'Dimanche']];

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d) ? esc(iso) : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const money = (n) => n == null ? '—' : Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' DT';

/* === API helper === */
async function api(url, options) {
  const response = await fetch(url, { credentials: 'same-origin', ...(options || {}) });
  if (response.status === 401) {
    location.href = '/admin/login.html';
    throw new Error('401');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Erreur serveur');
  return data;
}

/* === Tabs === */
const PANELS = ['appointments', 'dashboard', 'labs', 'analyses', 'users', 'audit'];
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const isActive = b.dataset.tab === tab;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', String(isActive));
    });
    PANELS.forEach((p) => { $('panel-' + p).style.display = p === tab ? '' : 'none'; });
    if (tab === 'dashboard') loadDashboard();
    if (tab === 'audit') loadAudit();
  });
});

/* === Data loading === */
async function load() {
  try {
    const [me, appointments, users, labsRes, analysesRes, notifsRes] = await Promise.all([
      api('/api/admin/me'),
      api('/api/admin/appointments'),
      api('/api/admin/users'),
      api('/api/admin/labs'),
      api('/api/admin/analyses'),
      api('/api/admin/notifications')
    ]);
    currentAdmin = me.user || null;
    if (currentAdmin) $('admin-identity').textContent = `${currentAdmin.name} (${currentAdmin.email})`;

    allAppointments = appointments;
    allUsers = users;
    allLabs = labsRes.labs || [];
    allAnalyses = analysesRes.analyses || [];

    const banner = $('new-appts-banner');
    if (notifsRes.count > 0) {
      $('new-appts-text').textContent = `${notifsRes.count} nouvelle(s) demande(s) de rendez-vous à consulter.`;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }

    const stLab = $('st-lab');
    const prevLab = stLab.value;
    stLab.innerHTML = '<option value="">Tous les laboratoires</option>' +
      allLabs.map((l) => `<option value="${l.id}">${esc(l.name)}</option>`).join('');
    stLab.value = prevLab;

    renderAppointments();
    renderLabs();
    renderAnalyses();
    renderUsers();
  } catch (error) {
    if (error.message !== '401') console.error(error);
  }
}

$('btn-mark-seen').addEventListener('click', async () => {
  await api('/api/admin/notifications/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  $('new-appts-banner').hidden = true;
});

/* === Rendering Appointments === */
function renderAppointments() {
  const query = $('q').value.toLowerCase();
  const status = $('st').value;
  const labId = $('st-lab').value;

  const list = allAppointments.filter((a) => {
    if (status && a.status !== status) return false;
    if (labId && String(a.labId) !== labId) return false;
    if (query) {
      const hay = [a.name, a.email, a.phone, a.labo, a.exam, a.date].join(' ').toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  $('tab-count-appts').textContent = allAppointments.length;
  $('s-all').textContent = allAppointments.length;
  $('s-w').textContent = allAppointments.filter((a) => a.status === 'en attente').length;
  $('s-o').textContent = allAppointments.filter((a) => a.status === 'confirmé').length;
  $('s-r').textContent = allAppointments.filter((a) => a.status === 'refusé').length;
  $('s-k').textContent = allAppointments.filter((a) => a.status === 'annulé').length;

  $('empty').style.display = list.length ? 'none' : 'block';

  $('rows').innerHTML = list.map((a) => {
    const statusClass = statusClasses[a.status] || '';
    const active = a.status === 'en attente' || a.status === 'confirmé';
    return `
      <tr>
        <td>
          <b>${esc(a.name)}</b>
          <small>${esc(a.email)}</small>
          <small>${esc(a.phone)}</small>
          ${a.message ? `<small>“${esc(a.message)}”</small>` : ''}
        </td>
        <td>
          <b>${esc(a.date)}</b> ${a.time ? `· ${esc(a.time)}` : ''}
          <small>${esc(a.labo)}</small>
          ${a.domicile ? '<span class="tag">À domicile</span>' : ''}
          ${a.isNew ? '<span class="tag">Nouveau</span>' : ''}
        </td>
        <td>
          ${esc(a.exam)}
          ${a.total ? `<small>Total : ${esc(money(a.total))}</small>` : ''}
          ${a.ordonnanceUrl ? `<small><a href="${esc(a.ordonnanceUrl)}" target="_blank" rel="noopener">Voir ordonnance</a></small>` : ''}
        </td>
        <td>
          <span class="badge ${statusClass}">${esc(a.status)}</span>
          ${a.status === 'refusé' && a.motifRefus ? `<span class="refusal-note">Motif : ${esc(a.motifRefus)}</span>` : ''}
        </td>
        <td class="acts">
          ${a.status === 'en attente' ? `<button class="act ok" data-id="${a.id}" data-act="confirm">Confirmer</button>` : ''}
          ${a.status === 'en attente' ? `<button class="act warn" data-id="${a.id}" data-act="refuse">Refuser</button>` : ''}
          ${active ? `<button class="act edit" data-id="${a.id}" data-act="reschedule">Horaire</button>` : ''}
          ${active ? `<button class="act edit" data-id="${a.id}" data-act="edit">Modifier</button>` : ''}
          ${active ? `<button class="act ko" data-id="${a.id}" data-act="cancel">Annuler</button>` : ''}
          <button class="act del" data-id="${a.id}" data-act="delete">Supprimer</button>
        </td>
      </tr>`;
  }).join('');
}

/* === Appointment Actions === */
$('rows').addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-act]');
  if (!button) return;
  const id = Number(button.dataset.id);
  const act = button.dataset.act;
  const appt = allAppointments.find((a) => a.id === id);
  if (!appt) return;

  try {
    if (act === 'confirm') {
      await api('/api/admin/appointments/' + id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'confirmé' })
      });
      load();
    } else if (act === 'cancel') {
      if (!confirm('Annuler ce rendez-vous et notifier le patient ?')) return;
      await api('/api/admin/appointments/' + id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'annulé' })
      });
      load();
    } else if (act === 'refuse') {
      openRefuseModal(appt);
    } else if (act === 'reschedule') {
      openRescheduleModal(appt);
    } else if (act === 'edit') {
      openEditApptModal(appt);
    } else if (act === 'delete') {
      if (!confirm(`Supprimer définitivement le rendez-vous #${id} de ${appt.name} ?`)) return;
      await api('/api/admin/appointments/' + id, {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'SUPPRIMER' })
      });
      load();
    }
  } catch (error) {
    if (error.message !== '401') alert(error.message);
  }
});

/* === Refuse Modal === */
function openRefuseModal(appt) {
  $('rf-id').value = appt.id;
  $('rf-info').textContent = `${appt.name} · ${appt.date} ${appt.time} · ${appt.labo}`;
  $('rf-motif').value = '';
  $('rf-err').textContent = '';
  $('refuse-modal').hidden = false;
  $('rf-motif').focus();
}
$('rf-close').addEventListener('click', () => { $('refuse-modal').hidden = true; });
$('rf-cancel').addEventListener('click', () => { $('refuse-modal').hidden = true; });
$('refuse-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('rf-err').textContent = '';
  try {
    await api('/api/admin/appointments/' + $('rf-id').value, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'refusé', motifRefus: $('rf-motif').value.trim() })
    });
    $('refuse-modal').hidden = true;
    load();
  } catch (err) {
    $('rf-err').textContent = err.message;
  }
});

/* === Reschedule Modal === */
async function loadRescheduleSlots(labId, date, ignoreId) {
  const box = $('rs-slots');
  const msg = $('rs-slots-msg');
  box.innerHTML = '';
  selectedSlot = '';
  if (!date) return;
  msg.textContent = 'Chargement des créneaux…';
  try {
    const d = await api(`/api/labs/${labId}/slots?date=${encodeURIComponent(date)}&ignore=${ignoreId}`);
    if (!d.slots.length) { msg.textContent = 'Le laboratoire est fermé ce jour-là.'; return; }
    const free = d.slots.filter((s) => s.available);
    msg.textContent = free.length ? `${free.length} créneau(x) libre(s)` : 'Aucun créneau disponible ce jour-là.';
    box.innerHTML = d.slots.map((s) =>
      `<button type="button" class="slot-btn" data-time="${s.time}" ${s.available ? '' : 'disabled'}>${s.time}</button>`
    ).join('');
  } catch (err) {
    msg.textContent = err.message;
  }
}

let rescheduleAppt = null;
function openRescheduleModal(appt) {
  rescheduleAppt = appt;
  $('rs-id').value = appt.id;
  $('rs-info').textContent = `${appt.name} · Actuel : ${appt.date} ${appt.time} (${appt.labo})`;
  $('rs-date').value = appt.date;
  $('rs-err').textContent = '';
  $('reschedule-modal').hidden = false;
  loadRescheduleSlots(appt.labId, appt.date, appt.id);
}
$('rs-date').addEventListener('change', () => {
  if (rescheduleAppt) loadRescheduleSlots(rescheduleAppt.labId, $('rs-date').value, rescheduleAppt.id);
});
$('rs-slots').addEventListener('click', (e) => {
  const b = e.target.closest('.slot-btn');
  if (!b || b.disabled) return;
  selectedSlot = b.dataset.time;
  $('rs-slots').querySelectorAll('.slot-btn').forEach((x) => x.classList.toggle('on', x === b));
});
$('rs-close').addEventListener('click', () => { $('reschedule-modal').hidden = true; });
$('rs-cancel').addEventListener('click', () => { $('reschedule-modal').hidden = true; });
$('reschedule-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('rs-err').textContent = '';
  if (!selectedSlot) { $('rs-err').textContent = 'Veuillez sélectionner un créneau.'; return; }
  try {
    await api('/api/admin/appointments/' + $('rs-id').value, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: $('rs-date').value, time: selectedSlot })
    });
    $('reschedule-modal').hidden = true;
    load();
  } catch (err) {
    $('rs-err').textContent = err.message;
  }
});

/* === Edit Appointment Modal === */
function openEditApptModal(appt) {
  $('ea-id').value = appt.id;
  $('ea-phone').value = appt.phone || '';
  $('ea-msg').value = appt.message || '';
  $('ea-home').checked = !!appt.domicile;
  $('ea-err').textContent = '';

  const lab = allLabs.find((l) => l.id === appt.labId);
  $('ea-home-wrap').style.display = (lab && lab.homeCollection) ? '' : 'none';
  const currentIds = new Set((appt.analyses || []).map((x) => x.id));
  const pool = lab ? lab.analyses : [];
  $('ea-analyses').innerHTML = pool.map((a) =>
    `<label class="an-pick-row"><input type="checkbox" value="${a.id}" ${currentIds.has(a.id) ? 'checked' : ''}><span>${esc(a.name)}</span><span>${esc(money(a.price))}</span></label>`
  ).join('') || '<small>Aucune analyse configurée pour ce labo.</small>';

  $('edit-appt-modal').hidden = false;
}
$('ea-close').addEventListener('click', () => { $('edit-appt-modal').hidden = true; });
$('ea-cancel').addEventListener('click', () => { $('edit-appt-modal').hidden = true; });
$('edit-appt-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('ea-err').textContent = '';
  const ids = Array.from($('ea-analyses').querySelectorAll('input:checked')).map((c) => Number(c.value));
  if (!ids.length) { $('ea-err').textContent = 'Sélectionnez au moins une analyse.'; return; }
  try {
    await api('/api/admin/appointments/' + $('ea-id').value, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        analyseIds: ids,
        phone: $('ea-phone').value.trim(),
        domicile: $('ea-home').checked,
        message: $('ea-msg').value.trim()
      })
    });
    $('edit-appt-modal').hidden = true;
    load();
  } catch (err) {
    $('ea-err').textContent = err.message;
  }
});

/* === Dashboard === */
function renderBars(elId, rows) {
  const el = $(elId);
  if (!rows || !rows.length) { el.innerHTML = '<small style="color:var(--mut)">Aucune donnée.</small>'; return; }
  const max = Math.max(...rows.map((r) => r.count), 1);
  el.innerHTML = rows.map((r) => `
    <div class="bar-row">
      <div class="bar-row-head"><span>${esc(r.label || r.date)}</span><b>${r.count}</b></div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round((r.count / max) * 100)}%"></div></div>
    </div>`).join('');
}

async function loadDashboard() {
  try {
    const d = await api('/api/admin/stats');
    const t = d.totals;
    $('dash-kpis').innerHTML = `
      <div class="stat"><small>Aujourd’hui</small><div>${t.today}</div></div>
      <div class="stat w"><small>En attente</small><div>${t.pending}</div></div>
      <div class="stat o"><small>Confirmés</small><div>${t.confirmed}</div></div>
      <div class="stat k"><small>Taux d’annulation</small><div>${t.cancellationRate}%</div></div>
      <div class="stat"><small>Patients inscrits</small><div>${t.patients}</div></div>
      <div class="stat"><small>Laboratoires</small><div>${t.labs}</div></div>
      <div class="stat o"><small>Revenus confirmés</small><div>${esc(money(t.revenue))}</div></div>`;
    renderBars('dash-top-exams', d.perExam);
    renderBars('dash-top-labs', d.perLab);
    renderBars('dash-per-day', d.perDay);
  } catch (err) {
    console.error(err);
  }
}

/* === Labs & Slots === */
function renderLabs() {
  const q = $('lq').value.toLowerCase();
  const list = allLabs.filter((l) => !q || [l.name, l.city, l.address].join(' ').toLowerCase().includes(q));
  $('tab-count-labs').textContent = allLabs.length;
  $('empty-labs').style.display = list.length ? 'none' : 'block';
  $('rows-labs').innerHTML = list.map((l) => `
    <tr>
      <td><b>${esc(l.name)}</b><small>${esc(l.city)} · ${esc(l.address)}</small><small>${esc(l.phone)} · ${esc(l.email)}</small></td>
      <td>${esc(l.hoursText || '—')}<small>Créneau : ${l.slotMinutes} min · Capacité : ${l.capacity}</small>${l.homeCollection ? '<span class="tag">Domicile</span>' : ''}</td>
      <td>${l.analyses.length} analyse(s)${l.minPrice != null ? `<small>Dès ${esc(money(l.minPrice))}</small>` : ''}</td>
      <td><span class="badge ${l.active ? 'confirme' : 'annule'}">${l.active ? 'Actif' : 'Inactif'}</span></td>
      <td class="acts">
        <button class="act edit" data-lid="${l.id}" data-lact="edit">Modifier</button>
        <button class="act ${l.active ? 'ko' : 'ok'}" data-lid="${l.id}" data-lact="toggle">${l.active ? 'Désactiver' : 'Activer'}</button>
        <button class="act del" data-lid="${l.id}" data-lact="delete">Supprimer</button>
      </td>
    </tr>`).join('');
}

function openLabModal(lab = null) {
  $('lm-err').textContent = '';
  $('lm-id').value = lab ? lab.id : '';
  $('lm-title').textContent = lab ? 'Modifier le laboratoire' : 'Ajouter un laboratoire';
  $('lm-name').value = lab ? lab.name : '';
  $('lm-city').value = lab ? lab.city : '';
  $('lm-address').value = lab ? lab.address : '';
  $('lm-phone').value = lab ? lab.phone : '';
  $('lm-email').value = lab ? lab.email : '';
  $('lm-slot').value = lab ? String(lab.slotMinutes) : '30';
  $('lm-cap').value = lab ? String(lab.capacity) : '2';
  $('lm-home').checked = lab ? !!lab.homeCollection : false;
  $('lm-active').checked = lab ? !!lab.active : true;

  const h = (lab && lab.hours) || {};
  $('lm-hours').innerHTML = DAYS.map(([k, lbl]) => {
    const v = h[k] || (lab ? null : (k !== 'sun' ? { open: '08:00', close: '17:00' } : null));
    return `<span>${lbl}</span><input type="time" data-day="${k}" data-kind="open" value="${v ? v.open : ''}"><input type="time" data-day="${k}" data-kind="close" value="${v ? v.close : ''}">`;
  }).join('');

  const priceMap = {};
  if (lab) lab.analyses.forEach((a) => { priceMap[a.id] = a.price; });
  $('lm-analyses').innerHTML = allAnalyses.map((a) => {
    const checked = priceMap[a.id] !== undefined;
    return `<div class="an-pick-row"><input type="checkbox" data-aid="${a.id}" ${checked ? 'checked' : ''}><span>${esc(a.name)}</span><input type="number" step="0.5" min="1" placeholder="Prix DT" data-aprice="${a.id}" value="${checked ? priceMap[a.id] : '15'}"></div>`;
  }).join('');

  $('lab-modal').hidden = false;
}

$('btn-add-lab').addEventListener('click', () => openLabModal(null));
$('lm-close').addEventListener('click', () => { $('lab-modal').hidden = true; });
$('lm-cancel').addEventListener('click', () => { $('lab-modal').hidden = true; });
$('lq').addEventListener('input', renderLabs);

$('lab-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('lm-err').textContent = '';
  const hours = {};
  DAYS.forEach(([k]) => {
    const open = $('lm-hours').querySelector(`[data-day="${k}"][data-kind="open"]`).value;
    const close = $('lm-hours').querySelector(`[data-day="${k}"][data-kind="close"]`).value;
    hours[k] = (open && close) ? { open, close } : null;
  });
  const analyses = [];
  $('lm-analyses').querySelectorAll('input[type="checkbox"]:checked').forEach((cb) => {
    const aid = Number(cb.dataset.aid);
    const price = Number($('lm-analyses').querySelector(`[data-aprice="${aid}"]`).value);
    analyses.push({ id: aid, price });
  });

  const payload = {
    name: $('lm-name').value.trim(),
    city: $('lm-city').value.trim(),
    address: $('lm-address').value.trim(),
    phone: $('lm-phone').value.trim(),
    email: $('lm-email').value.trim(),
    slotMinutes: Number($('lm-slot').value),
    capacity: Number($('lm-cap').value),
    homeCollection: $('lm-home').checked,
    active: $('lm-active').checked,
    hours,
    analyses
  };

  const id = $('lm-id').value;
  try {
    await api('/api/admin/labs' + (id ? '/' + id : ''), {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    $('lab-modal').hidden = true;
    load();
  } catch (err) {
    $('lm-err').textContent = err.message;
  }
});

$('rows-labs').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-lid]');
  if (!b) return;
  const id = Number(b.dataset.lid);
  const lab = allLabs.find((l) => l.id === id);
  if (!lab) return;
  try {
    if (b.dataset.lact === 'edit') openLabModal(lab);
    else if (b.dataset.lact === 'toggle') {
      await api('/api/admin/labs/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !lab.active }) });
      load();
    } else if (b.dataset.lact === 'delete') {
      if (!confirm(`Supprimer le laboratoire « ${lab.name} » ?`)) return;
      await api('/api/admin/labs/' + id, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'SUPPRIMER' }) });
      load();
    }
  } catch (err) {
    alert(err.message);
  }
});

/* === Analyses === */
function renderAnalyses() {
  const q = $('aq').value.toLowerCase();
  const list = allAnalyses.filter((a) => !q || [a.name, a.category, a.description].join(' ').toLowerCase().includes(q));
  $('tab-count-analyses').textContent = allAnalyses.length;
  $('empty-analyses').style.display = list.length ? 'none' : 'block';
  $('rows-analyses').innerHTML = list.map((a) => `
    <tr>
      <td><b>${esc(a.name)}</b>${a.description ? `<small>${esc(a.description)}</small>` : ''}</td>
      <td>${esc(a.category)}</td>
      <td>${a.labsCount}</td>
      <td>${esc(money(a.minPrice))}</td>
      <td class="acts">
        <button class="act edit" data-aid="${a.id}" data-aact="edit">Modifier</button>
        <button class="act del" data-aid="${a.id}" data-aact="delete">Supprimer</button>
      </td>
    </tr>`).join('');
}

function openAnalyseModal(a = null) {
  $('am-err').textContent = '';
  $('am-id').value = a ? a.id : '';
  $('am-title').textContent = a ? 'Modifier l’analyse' : 'Ajouter une analyse';
  $('am-name').value = a ? a.name : '';
  $('am-cat').value = a ? a.category : '';
  $('am-desc').value = a ? a.description : '';
  $('analyse-modal').hidden = false;
}
$('btn-add-analyse').addEventListener('click', () => openAnalyseModal(null));
$('am-close').addEventListener('click', () => { $('analyse-modal').hidden = true; });
$('am-cancel').addEventListener('click', () => { $('analyse-modal').hidden = true; });
$('aq').addEventListener('input', renderAnalyses);

$('analyse-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('am-err').textContent = '';
  const id = $('am-id').value;
  try {
    await api('/api/admin/analyses' + (id ? '/' + id : ''), {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: $('am-name').value.trim(), category: $('am-cat').value.trim(), description: $('am-desc').value.trim() })
    });
    $('analyse-modal').hidden = true;
    load();
  } catch (err) {
    $('am-err').textContent = err.message;
  }
});

$('rows-analyses').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-aid]');
  if (!b) return;
  const id = Number(b.dataset.aid);
  const a = allAnalyses.find((x) => x.id === id);
  if (!a) return;
  try {
    if (b.dataset.aact === 'edit') openAnalyseModal(a);
    else if (b.dataset.aact === 'delete') {
      if (!confirm(`Supprimer l’analyse « ${a.name} » ?`)) return;
      await api('/api/admin/analyses/' + id, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'SUPPRIMER' }) });
      load();
    }
  } catch (err) {
    alert(err.message);
  }
});

/* === Users === */
function buildUserRow(user, withReservation) {
  const isSelf = currentAdmin && currentAdmin.id === user.id;
  const roleBadge = user.role === 'admin' ? '<span class="badge role-admin">Admin</span>' : '<span class="badge role-user">Patient</span>';
  const activeBadge = user.active ? '<span class="badge confirme">Actif</span>' : '<span class="badge annule">Désactivé</span>';

  let thirdCell = '';
  if (withReservation) {
    const preview = (user.appointments || []).slice(0, 3).map((a) =>
      `<li>${esc(a.date)} ${esc(a.time)} · ${esc(a.labo)} (${esc(a.exam)}) — <b>${esc(a.status)}</b></li>`
    ).join('');
    const extra = user.reservationsCount > 3 ? `<li>+${user.reservationsCount - 3} autre(s)…</li>` : '';
    thirdCell = `<td><span class="badge confirme">${user.reservationsCount} réservation(s)</span><ul class="res-list">${preview}${extra}</ul></td>`;
  } else {
    thirdCell = `<td><span class="badge attente">Aucune réservation</span><small>Inscrit le ${formatDate(user.createdAt)}</small></td>`;
  }

  return `
    <tr>
      <td><b>${esc(user.name)}</b><small>${esc(user.email)}</small>${user.phone ? `<small>${esc(user.phone)}</small>` : ''}</td>
      <td>${roleBadge} ${activeBadge}</td>
      ${thirdCell}
      <td class="acts">
        <button class="act" data-uid="${user.id}" data-uact="view">Voir</button>
        <button class="act edit" data-uid="${user.id}" data-uact="edit">Modifier</button>
        ${!isSelf ? `<button class="act ${user.active ? 'ko' : 'ok'}" data-uid="${user.id}" data-uact="toggle">${user.active ? 'Désactiver' : 'Activer'}</button>` : ''}
        ${!isSelf ? `<button class="act del" data-uid="${user.id}" data-uact="delete">Supprimer</button>` : ''}
      </td>
    </tr>`;
}

function renderUsers() {
  const query = $('uq').value.toLowerCase();
  const roleFilter = $('urole').value;
  const statusFilter = $('ustatus').value;
  const resFilter = $('ures').value;

  const filtered = allUsers.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (statusFilter === 'active' && !u.active) return false;
    if (statusFilter === 'inactive' && u.active) return false;
    if (query && ![u.name, u.email, u.phone].join(' ').toLowerCase().includes(query)) return false;
    return true;
  });

  const withResAll = allUsers.filter((u) => u.hasReservation);
  const withoutResAll = allUsers.filter((u) => !u.hasReservation);

  $('tab-count-users').textContent = allUsers.length;
  $('u-all').textContent = allUsers.length;
  $('u-with').textContent = withResAll.length;
  $('u-without').textContent = withoutResAll.length;
  $('u-admins').textContent = allUsers.filter((u) => u.role === 'admin').length;

  const withRes = filtered.filter((u) => u.hasReservation);
  const withoutRes = filtered.filter((u) => !u.hasReservation);

  $('badge-with-count').textContent = withRes.length;
  $('badge-without-count').textContent = withoutRes.length;

  $('section-with-res').style.display = resFilter === 'without' ? 'none' : '';
  $('section-without-res').style.display = resFilter === 'with' ? 'none' : '';

  $('empty-users-with').style.display = withRes.length ? 'none' : 'block';
  $('empty-users-without').style.display = withoutRes.length ? 'none' : 'block';

  $('rows-users-with').innerHTML = withRes.map((u) => buildUserRow(u, true)).join('');
  $('rows-users-without').innerHTML = withoutRes.map((u) => buildUserRow(u, false)).join('');
}

function openUserModal(user = null) {
  $('um-err').textContent = '';
  if (user) {
    $('user-modal-title').textContent = 'Modifier l’utilisateur';
    $('um-id').value = user.id;
    $('um-name').value = user.name || '';
    $('um-email').value = user.email || '';
    $('um-phone').value = user.phone || '';
    $('um-role').value = user.role || 'user';
    $('um-active').value = user.active ? 'true' : 'false';
    $('um-password').value = '';
    $('um-password').required = false;
    $('um-password-label').textContent = 'Nouveau mot de passe (laisser vide pour ne pas modifier)';
  } else {
    $('user-modal-title').textContent = 'Ajouter un utilisateur';
    $('um-id').value = '';
    $('user-form').reset();
    $('um-role').value = 'user';
    $('um-active').value = 'true';
    $('um-password').required = true;
    $('um-password-label').textContent = 'Mot de passe (8 caractères min., lettres + chiffres)';
  }
  $('user-modal').hidden = false;
}

$('btn-add-user').addEventListener('click', () => openUserModal(null));
$('um-close').addEventListener('click', () => { $('user-modal').hidden = true; });
$('um-cancel').addEventListener('click', () => { $('user-modal').hidden = true; });

$('user-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('um-err').textContent = '';
  const id = $('um-id').value;
  const payload = {
    name: $('um-name').value.trim(),
    email: $('um-email').value.trim(),
    phone: $('um-phone').value.trim(),
    role: $('um-role').value,
    active: $('um-active').value === 'true'
  };
  const pwd = $('um-password').value;
  if (!id || pwd) payload.password = pwd;

  try {
    await api('/api/admin/users' + (id ? '/' + id : ''), {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    $('user-modal').hidden = true;
    load();
  } catch (error) {
    if (error.message !== '401') $('um-err').textContent = error.message;
  }
});

function openDetailModal(user) {
  const appointmentsHtml = (user.appointments && user.appointments.length)
    ? `<ul class="res-list">${user.appointments.map((a) =>
        `<li><b>${esc(a.date)} ${esc(a.time || '')}</b> — ${esc(a.labo)} (${esc(a.exam)}) · <span class="badge ${statusClasses[a.status] || ''}">${esc(a.status)}</span></li>`
      ).join('')}</ul>`
    : '<p>Aucune réservation enregistrée pour ce compte.</p>';

  $('ud-body').innerHTML = `
    <p><b>Nom complet :</b> ${esc(user.name)}</p>
    <p><b>E-mail :</b> ${esc(user.email)}</p>
    <p><b>Téléphone :</b> ${esc(user.phone || 'Non renseigné')}</p>
    <p><b>Rôle :</b> ${user.role === 'admin' ? 'Administrateur' : 'Patient'}</p>
    <p><b>Statut :</b> ${user.active ? 'Actif' : 'Désactivé'}</p>
    <p><b>Date d’inscription :</b> ${formatDate(user.createdAt)}</p>
    <p><b>Dernière connexion :</b> ${formatDate(user.lastLogin)}</p>
    <h4>Réservations (${user.reservationsCount})</h4>
    ${appointmentsHtml}
  `;
  $('user-detail-modal').hidden = false;
}
$('ud-close').addEventListener('click', () => { $('user-detail-modal').hidden = true; });
$('ud-ok').addEventListener('click', () => { $('user-detail-modal').hidden = true; });

async function handleUserTableClick(event) {
  const button = event.target.closest('button[data-uid]');
  if (!button) return;
  const id = Number(button.dataset.uid);
  const action = button.dataset.uact;
  const user = allUsers.find((u) => u.id === id);
  if (!user) return;
  try {
    if (action === 'view') openDetailModal(user);
    else if (action === 'edit') openUserModal(user);
    else if (action === 'toggle') {
      await api('/api/admin/users/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !user.active }) });
      load();
    } else if (action === 'delete') {
      if (!confirm(`Supprimer définitivement le compte de ${user.name} (${user.email}) ?`)) return;
      await api('/api/admin/users/' + id, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'SUPPRIMER' }) });
      load();
    }
  } catch (error) {
    if (error.message !== '401') alert(error.message);
  }
}

$('rows-users-with').addEventListener('click', handleUserTableClick);
$('rows-users-without').addEventListener('click', handleUserTableClick);

/* === Audit Log === */
async function loadAudit() {
  try {
    const d = await api('/api/admin/audit?limit=150');
    const items = d.items || [];
    $('empty-audit').style.display = items.length ? 'none' : 'block';
    $('rows-audit').innerHTML = items.map((i) => `
      <tr>
        <td>${esc(new Date(i.createdAt).toLocaleString('fr-FR'))}</td>
        <td><b>${esc(i.action)}</b></td>
        <td>${esc(i.user || '—')}</td>
        <td>${esc(i.details || '—')}</td>
        <td><small>${esc(i.ip || '')}</small></td>
      </tr>`).join('');
  } catch (err) {
    console.error(err);
  }
}

/* === Filters & Logout === */
$('q').addEventListener('input', renderAppointments);
$('st').addEventListener('change', renderAppointments);
$('st-lab').addEventListener('change', renderAppointments);
$('uq').addEventListener('input', renderUsers);
$('urole').addEventListener('change', renderUsers);
$('ustatus').addEventListener('change', renderUsers);
$('ures').addEventListener('change', renderUsers);

$('out').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
  location.href = '/connexion.html';
});

load();
