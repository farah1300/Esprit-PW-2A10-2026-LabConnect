/* ============================================================
   LabConnect – Tableau de bord administrateur (Plum Dark UI)
   - Conserve intégralement les API, workflows et validations existants
   - Données 100 % réelles issues de /api/admin/*
   - Animations requestAnimationFrame + prefers-reduced-motion
   - Échappement systématique de toutes les chaînes dynamiques (XSS-safe)
   ============================================================ */
'use strict';

let allAppointments = [];
let allUsers = [];
let allLabs = [];
let allAnalyses = [];
let allNotifications = [];
let latestStats = null;
let currentAdmin = null;
let selectedSlot = '';

let activeTab = 'dashboard';
let chartMetric = 'count'; // 'count' | 'revenue'
let chartLabKey = 'all';   // 'all' | String(lab.id)
let gaugeTimer = null;
let viewTransitionTimer = null;
let viewEnterTimer = null;

const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

const $ = (id) => document.getElementById(id);

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

const safeUrl = (url) => {
  const s = String(url ?? '').trim();
  return (s.startsWith('/') && !s.startsWith('//')) ? s : '';
};

const statusClasses = {
  'en attente': 'attente',
  'confirmé': 'confirme',
  'refusé': 'refuse',
  'annulé': 'annule'
};

const CAL_KIND = {
  'Confirmé': '#6EE7A8',
  'En attente': '#E8C07A',
  'Refusé': '#F29AA8',
  'Annulé': '#C8B8E0',
  'À domicile': '#68A8E0'
};

const DAYS = [
  ['mon', 'Lundi'], ['tue', 'Mardi'], ['wed', 'Mercredi'],
  ['thu', 'Jeudi'], ['fri', 'Vendredi'], ['sat', 'Samedi'], ['sun', 'Dimanche']
];

const formatDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d) ? esc(iso) : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const money = (n) => n == null ? '—' : Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' DT';
const moneyShort = (n) => {
  const v = Number(n) || 0;
  if (v >= 1000) return (v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' k DT';
  return Math.round(v).toLocaleString('fr-FR') + ' DT';
};

function todayIsoLocal() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function isoDateLocal(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function isSundayIso(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
  const d = new Date(dateStr + 'T12:00:00');
  return !isNaN(d) && d.getDay() === 0;
}

function lastNDates(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    out.push(isoDateLocal(d));
  }
  return out;
}

function shortDateLabel(iso) {
  const d = new Date(String(iso) + 'T12:00:00');
  if (isNaN(d)) return String(iso);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }).replace('.', '');
}

function doubleRaf(fn) {
  if (reducedMotion) { fn(); return; }
  requestAnimationFrame(() => requestAnimationFrame(fn));
}

function smoothPath(p) {
  if (!p.length) return '';
  if (p.length === 1) return `M${p[0][0]},${p[0][1]}`;
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 1; i < p.length; i++) {
    const mx = ((p[i - 1][0] + p[i][0]) / 2).toFixed(1);
    d += ` C${mx},${p[i - 1][1].toFixed(1)} ${mx},${p[i][1].toFixed(1)} ${p[i][0].toFixed(1)},${p[i][1].toFixed(1)}`;
  }
  return d;
}

/* === API Helper === */
async function api(url, options) {
  const response = await fetch(url, { credentials: 'same-origin', ...(options || {}) });
  if (response.status === 401) {
    location.href = '/admin/login.html';
    throw new Error('401');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Erreur serveur'), { data });
  return data;
}

/* === Live Clock & Greeting === */
function tick() {
  const d = new Date();
  const h = d.getHours();
  const dateLong = d.toLocaleDateString('fr-FR', { weekday: 'long', month: 'long', day: 'numeric' });
  const timeStr = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if ($('clock')) {
    $('clock').innerHTML = `${esc(dateLong)} &nbsp;<b>${esc(timeStr)}</b>`;
  }
  if ($('date')) {
    $('date').textContent = dateLong.toUpperCase();
  }
  if ($('hello')) {
    const greet = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
    const firstName = currentAdmin && currentAdmin.name
      ? String(currentAdmin.name).trim().split(/\s+/)[0]
      : '';
    $('hello').textContent = firstName ? `${greet}, ${firstName}` : greet;
  }
}
tick();
setInterval(tick, 30000);

/* === Cursor-tracked glow on cards === */
document.addEventListener('pointermove', (e) => {
  if (!e.target || typeof e.target.closest !== 'function') return;
  const c = e.target.closest('.card, .stat, .dash-card');
  if (!c) return;
  const r = c.getBoundingClientRect();
  c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
  c.style.setProperty('--my', (e.clientY - r.top) + 'px');
});

/* === Sidebar Collapse & Mobile Drawer === */
try {
  if (localStorage.getItem('lc_admin_sb_collapsed') === '1' && $('app')) {
    $('app').classList.add('collapsed');
  }
} catch { /* ignore storage errors */ }

if ($('collapse')) {
  $('collapse').addEventListener('click', () => {
    const collapsed = $('app').classList.toggle('collapsed');
    try { localStorage.setItem('lc_admin_sb_collapsed', collapsed ? '1' : '0'); } catch { /* ignore */ }
  });
}

function closeAdminSidebar() {
  if ($('admin-sidebar')) $('admin-sidebar').classList.remove('open');
  if ($('admin-sidebar-backdrop')) $('admin-sidebar-backdrop').classList.remove('show');
}

function openAdminSidebar() {
  if ($('admin-sidebar')) $('admin-sidebar').classList.add('open');
  if ($('admin-sidebar-backdrop')) $('admin-sidebar-backdrop').classList.add('show');
}

if ($('admin-sidebar-open')) $('admin-sidebar-open').addEventListener('click', openAdminSidebar);
if ($('admin-sidebar-close')) $('admin-sidebar-close').addEventListener('click', closeAdminSidebar);
if ($('admin-sidebar-backdrop')) $('admin-sidebar-backdrop').addEventListener('click', closeAdminSidebar);

/* === View Transitions (pop, slide, rise, out) === */
const PANELS = ['dashboard', 'appointments', 'calendar', 'labs', 'analyses', 'users', 'audit', 'results', 'payments'];
const PANEL_TITLES = {
  dashboard: 'Vue d’ensemble',
  appointments: 'Rendez-vous',
  calendar: 'Calendrier',
  labs: 'Laboratoires',
  analyses: 'Analyses',
  users: 'Utilisateurs',
  audit: 'Journal d’audit',
  results: 'Résultats',
  payments: 'Paiements'
};

function switchTab(tab, opts = {}) {
  if (!PANELS.includes(tab)) return;
  closeAdminSidebar();

  document.querySelectorAll('.tab-btn').forEach((b) => {
    const isActive = b.dataset.tab === tab;
    b.classList.toggle('active', isActive);
    b.classList.toggle('on', isActive);
    b.setAttribute('aria-selected', String(isActive));
  });

  if ($('crumb')) $('crumb').textContent = PANEL_TITLES[tab] || 'Admin';

  const cur = document.querySelector('.view.on');
  const nxt = $('panel-' + tab);
  activeTab = tab;

  const afterEnter = () => {
    if (tab === 'dashboard') {
      if (latestStats) renderDashboardVisuals(latestStats);
      else loadDashboard();
    } else if (tab === 'calendar') {
      renderCalendar();
    } else if (tab === 'audit') {
      loadAudit();
    } else if (tab === 'results' || tab === 'payments') {
      loadResults();
    }
    if (typeof opts.onAfter === 'function') opts.onAfter();
  };

  if (!nxt) return;
  if (cur === nxt) {
    afterEnter();
    return;
  }

  window.clearTimeout(viewTransitionTimer);
  window.clearTimeout(viewEnterTimer);

  if (reducedMotion || !cur) {
    PANELS.forEach((p) => {
      const el = $('panel-' + p);
      if (!el) return;
      el.classList.remove('on', 'leaving', 'enter');
    });
    nxt.classList.add('on');
    afterEnter();
    return;
  }

  cur.classList.remove('on', 'enter');
  cur.classList.add('leaving');

  viewTransitionTimer = window.setTimeout(() => {
    cur.classList.remove('leaving');
    nxt.classList.add('on', 'enter');
    afterEnter();
    viewEnterTimer = window.setTimeout(() => {
      nxt.classList.remove('enter');
    }, 1400);
  }, 165);
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.addEventListener('click', (e) => {
  const jump = e.target.closest('[data-jump]');
  if (jump) {
    switchTab(jump.dataset.jump);
  }
});

/* === Global Search (Ctrl+K) === */
function focusGlobalSearch() {
  const inp = $('global-search');
  if (!inp) return;
  inp.focus();
  inp.select();
}

if ($('sb-search-btn')) $('sb-search-btn').addEventListener('click', focusGlobalSearch);

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    focusGlobalSearch();
  }
  if (e.key === 'Escape') {
    if ($('notif-pop') && !$('notif-pop').hidden) {
      $('notif-pop').hidden = true;
      $('notif-btn').setAttribute('aria-expanded', 'false');
    }
    document.querySelectorAll('.modal-backdrop:not([hidden])').forEach((m) => { m.hidden = true; });
  }
});

if ($('global-search')) {
  $('global-search').addEventListener('input', (e) => {
    const val = e.target.value;
    if (activeTab === 'labs') {
      $('lq').value = val;
      renderLabs();
    } else if (activeTab === 'analyses') {
      $('aq').value = val;
      renderAnalyses();
    } else if (activeTab === 'users') {
      $('uq').value = val;
      renderUsers();
    } else if (activeTab === 'results') {
      $('rq').value = val;
      renderResults();
    } else if (activeTab === 'payments') {
      $('pq').value = val;
      renderPayments();
    } else {
      $('q').value = val;
      if (activeTab !== 'appointments' && val.trim().length > 0) {
        switchTab('appointments');
      }
      renderAppointments();
    }
  });
}

/* === Notifications Popover & Banner === */
function renderNotifications(count, items) {
  allNotifications = Array.isArray(items) ? items : [];
  const banner = $('new-appts-banner');
  const dot = $('notif-dot');
  const listEl = $('notif-pop-list');

  if (count > 0) {
    $('new-appts-text').textContent = `${count} nouvelle(s) demande(s) de rendez-vous à consulter.`;
    if (banner) banner.hidden = false;
    if (dot) dot.hidden = false;
  } else {
    if (banner) banner.hidden = true;
    if (dot) dot.hidden = true;
  }

  if (listEl) {
    if (!allNotifications.length) {
      listEl.innerHTML = '<p class="muted" style="font-size:13px">Aucune nouvelle notification.</p>';
    } else {
      listEl.innerHTML = allNotifications.slice(0, 8).map((n) => `
        <div class="notif-item">
          <b>${esc(n.name || 'Patient')}</b>
          <small>${esc(n.date || '')}${n.time ? ' · ' + esc(n.time) : ''} · ${esc(n.labo || '')}</small>
          ${n.exam ? `<small>${esc(n.exam)}</small>` : ''}
        </div>`).join('');
    }
  }
}

async function markAllNotificationsRead() {
  try {
    await api('/api/admin/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    renderNotifications(0, []);
    if ($('notif-pop')) {
      $('notif-pop').hidden = true;
      $('notif-btn').setAttribute('aria-expanded', 'false');
    }
    if (activeTab === 'dashboard') updateHeroSubtitle();
  } catch (err) {
    if (err.message !== '401') alert(err.message);
  }
}

if ($('btn-mark-seen')) $('btn-mark-seen').addEventListener('click', markAllNotificationsRead);
if ($('btn-mark-seen-pop')) $('btn-mark-seen-pop').addEventListener('click', markAllNotificationsRead);
if ($('btn-view-new-appts')) {
  $('btn-view-new-appts').addEventListener('click', () => {
    $('st').value = 'en attente';
    switchTab('appointments');
    renderAppointments();
  });
}

if ($('notif-btn')) {
  $('notif-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = $('notif-pop');
    const willOpen = pop.hidden;
    pop.hidden = !willOpen;
    $('notif-btn').setAttribute('aria-expanded', String(willOpen));
  });
}

document.addEventListener('click', (e) => {
  const pop = $('notif-pop');
  if (pop && !pop.hidden && !e.target.closest('.notif-wrap')) {
    pop.hidden = true;
    $('notif-btn').setAttribute('aria-expanded', 'false');
  }
});

/* Close modals on backdrop click */
document.querySelectorAll('.modal-backdrop').forEach((bd) => {
  bd.addEventListener('click', (e) => {
    if (e.target === bd) bd.hidden = true;
  });
});

/* === Refresh Button === */
if ($('btn-refresh')) {
  $('btn-refresh').addEventListener('click', async () => {
    const btn = $('btn-refresh');
    btn.classList.add('spinning');
    try {
      await load();
      if (activeTab === 'audit') await loadAudit();
    } finally {
      window.setTimeout(() => btn.classList.remove('spinning'), 350);
    }
  });
}
if ($('btn-refresh-audit')) {
  $('btn-refresh-audit').addEventListener('click', loadAudit);
}

/* === Sidebar Badges Helper === */
function setBadge(id, count) {
  const el = $(id);
  if (!el) return;
  const n = Number(count) || 0;
  el.textContent = String(n);
  el.classList.toggle('zero', n === 0);
}

/* === Main Data Loader === */
async function load() {
  try {
    const [me, appointments, users, labsRes, analysesRes, notifsRes, statsRes] = await Promise.all([
      api('/api/admin/me'),
      api('/api/admin/appointments'),
      api('/api/admin/users'),
      api('/api/admin/labs'),
      api('/api/admin/analyses'),
      api('/api/admin/notifications'),
      api('/api/admin/stats')
    ]);

    currentAdmin = me.user || null;
    if (currentAdmin) {
      if ($('admin-identity')) $('admin-identity').textContent = `${currentAdmin.name} (${currentAdmin.email})`;
      if ($('admin-name-sb')) $('admin-name-sb').textContent = currentAdmin.name || 'Administrateur';
      if ($('admin-email-sb')) $('admin-email-sb').textContent = currentAdmin.email || '';
      if ($('admin-avatar')) {
        const parts = String(currentAdmin.name || 'A').trim().split(/\s+/);
        $('admin-avatar').textContent = parts.length > 1
          ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
          : parts[0].slice(0, 2).toUpperCase();
        $('admin-avatar').title = `${currentAdmin.name} (${currentAdmin.email})`;
      }
      tick();
    }

    allAppointments = Array.isArray(appointments) ? appointments : [];
    allUsers = Array.isArray(users) ? users : [];
    allLabs = (labsRes && labsRes.labs) || [];
    allAnalyses = (analysesRes && analysesRes.analyses) || [];
    latestStats = statsRes || null;

    if (chartLabKey !== 'all' && !allLabs.some((l) => String(l.id) === chartLabKey)) {
      chartLabKey = 'all';
    }

    renderNotifications(notifsRes.count || 0, notifsRes.items || []);

    const stLab = $('st-lab');
    const prevLab = stLab.value;
    stLab.innerHTML = '<option value="">Tous les laboratoires</option>' +
      allLabs.map((l) => `<option value="${Number(l.id)}">${esc(l.name)}</option>`).join('');
    stLab.value = prevLab;

    const today = todayIsoLocal();
    const todayCount = allAppointments.filter((a) => a.date === today && a.status !== 'annulé' && a.status !== 'refusé').length;
    setBadge('tab-count-cal', todayCount);

    renderAppointments();
    renderLabs();
    renderAnalyses();
    loadChecks().catch(() => {});
    renderUsers();
    loadResults();
    updateHeroSubtitle();

    if (activeTab === 'dashboard' && latestStats) {
      renderDashboardVisuals(latestStats);
    } else if (activeTab === 'calendar') {
      renderCalendar();
    }
  } catch (error) {
    if (error.message !== '401') console.error(error);
  }
}

function updateHeroSubtitle() {
  if (!$('hero-sub')) return;
  const pending = allAppointments.filter((a) => a.status === 'en attente').length;
  const today = todayIsoLocal();
  const todayCnt = allAppointments.filter((a) => a.date === today && a.status !== 'annulé' && a.status !== 'refusé').length;
  const unread = allNotifications.length;
  $('hero-sub').textContent =
    `${pending} en attente, ${todayCnt} rendez-vous aujourd’hui et ${unread} nouvelle(s) demande(s).`;
}

/* ============================================================
   VIEW 1 : OVERVIEW (SPLINE CHART, GAUGE, SPARKLINES, BARS)
   ============================================================ */
function buildSeries14(labKey, metric) {
  const dates = lastNDates(14);
  const byDate = Object.fromEntries(dates.map((d) => [d, 0]));

  const filtered = allAppointments.filter((a) => {
    if (labKey !== 'all' && String(a.labId) !== labKey) return false;
    if (a.status === 'annulé' || a.status === 'refusé') return false;
    return true;
  });

  filtered.forEach((a) => {
    if (byDate[a.date] === undefined) return;
    if (metric === 'revenue') {
      if (a.status === 'confirmé') byDate[a.date] += Number(a.total) || 0;
    } else {
      byDate[a.date] += 1;
    }
  });

  return {
    dates,
    values: dates.map((d) => byDate[d])
  };
}

function renderLabChips() {
  const wrap = $('chips');
  if (!wrap) return;
  const items = [{ key: 'all', label: 'Tous les labos' }]
    .concat(allLabs.slice(0, 6).map((l) => ({ key: String(l.id), label: l.name })));

  wrap.innerHTML = items.map((it) =>
    `<button type="button" class="chip${it.key === chartLabKey ? ' on' : ''}" data-labkey="${esc(it.key)}">${esc(it.label)}</button>`
  ).join('');
}

if ($('chips')) {
  $('chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip[data-labkey]');
    if (!b) return;
    chartLabKey = b.dataset.labkey;
    $('chips').querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
    drawSplineChart();
  });
}

if ($('chart-seg')) {
  $('chart-seg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-metric]');
    if (!b) return;
    chartMetric = b.dataset.metric;
    $('chart-seg').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    drawSplineChart();
  });
}

function drawSplineChart() {
  const svg = $('chart');
  if (!svg) return;

  const { dates, values } = buildSeries14(chartLabKey, chartMetric);
  const total = values.reduce((a, b) => a + b, 0);
  const last7 = values.slice(7).reduce((a, b) => a + b, 0);
  const prev7 = values.slice(0, 7).reduce((a, b) => a + b, 0);
  const pctChange = prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : (last7 > 0 ? 100 : 0);

  const labLabel = chartLabKey === 'all'
    ? 'Tous les laboratoires'
    : (allLabs.find((l) => String(l.id) === chartLabKey)?.name || 'Laboratoire');

  if ($('chart-eyebrow')) {
    $('chart-eyebrow').textContent = chartMetric === 'revenue'
      ? 'REVENUS CONFIRMÉS (14 JOURS)'
      : 'ACTIVITÉ DES 14 DERNIERS JOURS';
  }
  if ($('chart-total')) {
    $('chart-total').textContent = chartMetric === 'revenue'
      ? moneyShort(total)
      : `${Math.round(total).toLocaleString('fr-FR')} RDV`;
  }
  if ($('chart-delta')) {
    $('chart-delta').textContent = `${pctChange >= 0 ? '+' : ''}${pctChange}%`;
    $('chart-delta').className = 'delta' + (pctChange >= 0 ? ' up' : '');
  }
  if ($('chart-sum')) {
    $('chart-sum').textContent = chartMetric === 'revenue'
      ? `${money(total)} confirmés sur 14 jours · ${labLabel}`
      : `${last7} ces 7 derniers jours vs ${prev7} la semaine précédente · ${labLabel}`;
  }

  const X0 = 56, X1 = 688, Y0 = 18, Y1 = 204;
  const maxVal = Math.max(...values, chartMetric === 'revenue' ? 50 : 4);
  const goalVal = chartMetric === 'revenue'
    ? Math.max(Math.round((maxVal * 0.78) / 10) * 10, 20)
    : Math.max(Math.ceil(maxVal * 0.75), 2);
  const scaleMax = Math.max(maxVal, goalVal) * 1.15;

  const px = (i) => X0 + (i * (X1 - X0)) / Math.max(dates.length - 1, 1);
  const py = (v) => Y1 - (v / scaleMax) * (Y1 - Y0);

  const pts = values.map((v, i) => [px(i), py(v)]);
  const line = smoothPath(pts);

  let ticks = '';
  for (let i = 0; i <= 4; i++) {
    const val = (scaleMax / 4) * i;
    const lbl = chartMetric === 'revenue' ? `${Math.round(val)} DT` : `${Math.round(val)}`;
    ticks += `<text x="0" y="${(py(val) + 4).toFixed(1)}">${esc(lbl)}</text>`;
  }

  let xLabels = '';
  dates.forEach((d, i) => {
    if (i % 2 === 0 || i === dates.length - 1) {
      xLabels += `<text x="${px(i).toFixed(1)}" y="230" text-anchor="middle">${esc(shortDateLabel(d))}</text>`;
    }
  });

  const lastPt = pts[pts.length - 1] || [X1, Y1];
  const goalY = py(goalVal).toFixed(1);
  const goalLabel = chartMetric === 'revenue'
    ? `Objectif ${moneyShort(goalVal)}`
    : `Objectif ${goalVal}/j`;

  const dotsHtml = pts.map((p, i) => {
    const valText = chartMetric === 'revenue' ? money(values[i]) : `${values[i]} RDV`;
    return `<circle class="chart-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 5 : 3.5}" fill="#B8D8F8" opacity="${i === pts.length - 1 ? 1 : 0.72}" data-idx="${i}" data-label="${esc(shortDateLabel(dates[i]))}" data-val="${esc(valText)}" tabindex="0"/>`;
  }).join('');

  svg.innerHTML = `
    <defs>
      <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#68A8E0" stop-opacity=".42"/>
        <stop offset="1" stop-color="#441C54" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${ticks}
    ${xLabels}
    <line x1="${X0}" x2="${X1}" y1="${goalY}" y2="${goalY}" stroke="#C8B8E0" stroke-dasharray="4 4" opacity=".68"/>
    <text x="${X1}" y="${(Number(goalY) - 6).toFixed(1)}" text-anchor="end" style="fill:#C8B8E0">${esc(goalLabel)}</text>
    <path d="${line} L${X1},${Y1} L${X0},${Y1}Z" fill="url(#chartAreaGrad)"/>
    <path class="draw" id="chart-line-path" pathLength="1" d="${line}" fill="none" stroke="#68A8E0" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="10" fill="#B8D8F8" opacity=".22"/>
    ${dotsHtml}`;

  // Re-trigger stroke animation cleanly via requestAnimationFrame
  if (!reducedMotion) {
    const pathEl = $('chart-line-path');
    if (pathEl) {
      pathEl.classList.remove('draw');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        pathEl.classList.add('draw');
      }));
    }
  }
}

/* Interactive tooltip for SVG spline chart */
function bindChartTooltip() {
  const svg = $('chart');
  const tip = $('chart-tip');
  if (!svg || !tip) return;

  const showTip = (el) => {
    if (!el || !el.classList || !el.classList.contains('chart-dot')) return;
    const wrap = svg.parentElement.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    tip.textContent = `${el.dataset.label} · ${el.dataset.val}`;
    tip.style.left = (r.left - wrap.left + r.width / 2) + 'px';
    tip.style.top = (r.top - wrap.top) + 'px';
    tip.hidden = false;
  };
  const hideTip = () => { tip.hidden = true; };

  svg.addEventListener('pointerover', (e) => showTip(e.target));
  svg.addEventListener('focusin', (e) => showTip(e.target));
  svg.addEventListener('pointerout', (e) => { if (e.target.classList && e.target.classList.contains('chart-dot')) hideTip(); });
  svg.addEventListener('focusout', hideTip);
  svg.addEventListener('pointerleave', hideTip);
}
bindChartTooltip();

function animateGauge(targetPct) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(targetPct) || 0)));
  const fill = $('fill');
  const valEl = $('pct');
  const ring = $('sb-ring');

  if (ring) ring.style.setProperty('--ring-pct', pct + '%');
  if (gaugeTimer) { window.clearInterval(gaugeTimer); gaugeTimer = null; }
  if (!fill || !valEl) return;

  if (reducedMotion) {
    fill.setAttribute('stroke-dasharray', `${pct} 100`);
    valEl.textContent = `${pct}%`;
    return;
  }

  fill.setAttribute('stroke-dasharray', '0 100');
  valEl.textContent = '0%';
  doubleRaf(() => {
    fill.setAttribute('stroke-dasharray', `${pct} 100`);
  });

  if (pct === 0) return;
  let n = 0;
  const stepMs = Math.max(10, Math.round(900 / pct));
  gaugeTimer = window.setInterval(() => {
    n++;
    valEl.textContent = `${n}%`;
    if (n >= pct) {
      window.clearInterval(gaugeTimer);
      gaugeTimer = null;
    }
  }, stepMs);
}

function renderSparklineKpis(t) {
  const container = $('kpis');
  if (!container) return;

  const dates8 = lastNDates(8);
  const apptSeries = dates8.map((d) => allAppointments.filter((a) => a.date === d).length);
  const userSeries = dates8.map((d) => allUsers.filter((u) => String(u.createdAt || '').slice(0, 10) <= d).length);
  const cancelSeries = dates8.map((d) => {
    const dayAppts = allAppointments.filter((a) => a.date === d);
    if (!dayAppts.length) return 0;
    const c = dayAppts.filter((a) => a.status === 'annulé').length;
    return Math.round((c / dayAppts.length) * 100);
  });

  const makeSpark = (vals, color) => {
    const max = Math.max(...vals, 1);
    const min = Math.min(...vals, 0);
    const range = Math.max(max - min, 1);
    const pts = vals.map((v, i) => [i * 300 / Math.max(vals.length - 1, 1), 42 - ((v - min) / range) * 34]);
    return `<svg class="spark" viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true">
      <path d="${smoothPath(pts)}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg>`;
  };

  const recentAppts = apptSeries.slice(4).reduce((a, b) => a + b, 0);
  const earlierAppts = apptSeries.slice(0, 4).reduce((a, b) => a + b, 0);
  const apptDelta = earlierAppts > 0 ? Math.round(((recentAppts - earlierAppts) / earlierAppts) * 100) : (recentAppts > 0 ? 100 : 0);

  const cards = [
    {
      t: 'Total rendez-vous',
      v: String(t.appointments ?? allAppointments.length),
      d: `${apptDelta >= 0 ? '+' : ''}${apptDelta}%`,
      ic: 'trend',
      down: apptDelta < 0,
      s: apptSeries
    },
    {
      t: 'Patients inscrits',
      v: String(t.patients ?? allUsers.filter((u) => u.role !== 'admin').length),
      d: `${allUsers.length} comptes`,
      ic: 'users',
      down: false,
      s: userSeries
    },
    {
      t: 'Taux d’annulation',
      v: `${t.cancellationRate ?? 0}%`,
      d: `${t.cancelled ?? 0} annulé(s)`,
      ic: 'dollar',
      down: (t.cancellationRate ?? 0) > 15,
      s: cancelSeries
    }
  ];

  container.innerHTML = cards.map((k) => `
    <article class="card">
      <div class="kpi-h">
        <span class="kpi-i"><svg class="i" style="width:17px;height:17px"><use href="#${k.ic}"/></svg></span>
        <span>${esc(k.t)}</span>
        <span class="delta ${k.down ? '' : 'up'}">${esc(k.d)}</span>
      </div>
      <div class="kpi-v">${esc(k.v)}</div>
      ${makeSpark(k.s, k.down ? '#F29AA8' : '#68A8E0')}
    </article>`).join('');
}

function renderBars(elId, rows) {
  const el = $(elId);
  if (!el) return;
  if (!rows || !rows.length) {
    el.innerHTML = '<small class="muted">Aucune donnée.</small>';
    return;
  }
  const max = Math.max(...rows.map((r) => Number(r.count) || 0), 1);
  el.innerHTML = rows.map((r) => {
    const pct = Math.round(((Number(r.count) || 0) / max) * 100);
    return `
      <div class="bar-row">
        <div class="bar-row-head"><span>${esc(r.label || r.date)}</span><b>${Number(r.count) || 0}</b></div>
        <div class="bar-track"><div class="bar-fill" style="width:${reducedMotion ? pct : 0}%" data-w="${pct}%"></div></div>
      </div>`;
  }).join('');

  if (!reducedMotion) {
    doubleRaf(() => {
      el.querySelectorAll('.bar-fill').forEach((bar) => {
        bar.style.width = bar.dataset.w;
      });
    });
  }
}

function renderDashboardVisuals(d) {
  const t = d.totals || {};
  renderLabChips();
  drawSplineChart();

  const activeTotal = (Number(t.confirmed) || 0) + (Number(t.pending) || 0);
  const confirmPct = activeTotal > 0 ? Math.round(((Number(t.confirmed) || 0) / activeTotal) * 100) : 0;

  if ($('gauge-sub')) {
    $('gauge-sub').textContent = `${t.confirmed || 0} confirmé(s) sur ${activeTotal} demande(s) active(s)`;
  }
  if ($('gauge-pill')) {
    const pill = $('gauge-pill');
    if (confirmPct >= 70) {
      pill.textContent = `${confirmPct - 70}% au-dessus de l’objectif (70%)`;
      pill.className = 'ahead';
    } else if (activeTotal === 0) {
      pill.textContent = 'Aucune demande active';
      pill.className = 'ahead';
    } else {
      pill.textContent = `${t.pending || 0} demande(s) en attente de validation`;
      pill.className = 'ahead warn';
    }
  }
  if ($('g-pending')) $('g-pending').textContent = String(t.pending || 0);
  if ($('g-confirmed')) $('g-confirmed').textContent = String(t.confirmed || 0);
  if ($('g-cancelled')) $('g-cancelled').textContent = String(t.cancelled || 0);

  animateGauge(confirmPct);
  renderSparklineKpis(t);

  if ($('dash-kpis')) {
    $('dash-kpis').innerHTML = `
      <div class="stat"><small>Aujourd’hui</small><div>${Number(t.today) || 0}</div></div>
      <div class="stat"><small>Laboratoires</small><div>${Number(t.labs) || 0}</div></div>
      <div class="stat"><small>Analyses</small><div>${Number(t.analyses) || 0}</div></div>
      <div class="stat o"><small>Revenus confirmés</small><div>${esc(moneyShort(t.revenue))}</div></div>
      <div class="stat k"><small>Refusés</small><div>${Number(t.refused) || 0}</div></div>`;
  }

  renderBars('dash-top-exams', d.perExam);
  renderBars('dash-top-labs', d.perLab);
  renderBars('dash-cities', d.perCity);
}

async function loadDashboard() {
  try {
    const d = await api('/api/admin/stats');
    latestStats = d;
    renderDashboardVisuals(d);
  } catch (err) {
    if (err.message !== '401') console.error(err);
  }
}

/* Points à corriger (module Laboratoires) */
async function loadChecks() {
  const { checks: c } = await api('/api/admin/checks');
  const lines = [
    ['Laboratoires actifs sans analyse réservable', c.emptyLabs],
    ['Laboratoires inactifs', c.inactiveLabs],
    ['Laboratoires absents de la carte (sans position)', c.unlocatedLabs],
    ['Analyses qu’aucun laboratoire actif ne propose', c.orphanAnalyses]
  ].filter((l) => l[1].length);
  $('dash-checks').innerHTML = lines.length
    ? lines.map(([label, names]) => `<p><b>${esc(label)} :</b> ${esc(names.join(', '))}</p>`).join('')
    : '<p class="muted">Rien à signaler.</p>';
}

/* ============================================================
   VIEW 2 : CALENDRIER (DONNÉES RÉELLES)
   ============================================================ */
const nowDate = new Date();
let calYear = nowDate.getFullYear();
let calMonth = nowDate.getMonth();
let calMode = 'month'; // 'month' | 'week'
let selectedCalIso = isoDateLocal(nowDate);

function apptKind(a) {
  if (a.status === 'confirmé') return 'Confirmé';
  if (a.status === 'refusé') return 'Refusé';
  if (a.status === 'annulé') return 'Annulé';
  if (a.domicile) return 'À domicile';
  return 'En attente';
}

function initCalendarLegend() {
  if (!$('legend')) return;
  $('legend').innerHTML = Object.entries(CAL_KIND)
    .map(([label, color]) => `<span class="cal-tag" style="--c:${color}"><i></i>${esc(label)}</span>`)
    .join('');
}
initCalendarLegend();

function renderCalendar() {
  const daysEl = $('days');
  if (!daysEl) return;

  const todayIso = isoDateLocal(new Date());
  const byDate = {};
  allAppointments.forEach((a) => {
    const key = String(a.date || '').slice(0, 10);
    if (!key) return;
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(a);
  });

  Object.values(byDate).forEach((arr) => {
    arr.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
  });

  const cells = [];
  let titleText = '';
  let periodCount = 0;

  if (calMode === 'week') {
    const base = new Date(selectedCalIso + 'T12:00:00');
    const mon = new Date(base);
    mon.setDate(base.getDate() - ((base.getDay() + 6) % 7));
    for (let i = 0; i < 7; i++) {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      cells.push({ date: d, inMonth: true });
    }
    const sun = cells[6].date;
    titleText = `${mon.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${sun.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    daysEl.classList.add('week-mode');
  } else {
    const first = new Date(calYear, calMonth, 1);
    const off = (first.getDay() + 6) % 7;
    const dim = new Date(calYear, calMonth + 1, 0).getDate();
    const total = Math.ceil((off + dim) / 7) * 7;
    for (let i = 0; i < total; i++) {
      const d = new Date(calYear, calMonth, 1 - off + i);
      cells.push({ date: d, inMonth: d.getMonth() === calMonth });
    }
    titleText = first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    daysEl.classList.remove('week-mode');
  }

  const maxShow = calMode === 'week' ? 8 : 3;
  daysEl.innerHTML = cells.map((cell, i) => {
    const iso = isoDateLocal(cell.date);
    const evs = byDate[iso] || [];
    if (cell.inMonth) periodCount += evs.length;
    const cls = [
      'day',
      cell.inMonth ? '' : 'out',
      iso === todayIso ? 'today' : '',
      iso === selectedCalIso ? 'selected' : ''
    ].filter(Boolean).join(' ');

    const evHtml = evs.slice(0, maxShow).map((a) => {
      const color = CAL_KIND[apptKind(a)];
      return `<button type="button" class="ev" style="--c:${color};--i:${i}" data-ev-date="${esc(iso)}" data-ev-name="${esc(a.name)}" title="${esc((a.time || '') + ' ' + a.name + ' · ' + a.labo)}"><em>${esc(a.time || '')}</em>${esc(a.name)}</button>`;
    }).join('');
    const moreHtml = evs.length > maxShow ? `<div class="more">+${evs.length - maxShow} autre(s)</div>` : '';

    return `<div class="${cls}" style="--i:${i}" data-iso="${esc(iso)}"><span class="n">${cell.date.getDate()}</span>${evHtml}${moreHtml}</div>`;
  }).join('');

  if ($('mt')) $('mt').textContent = titleText;
  if ($('calsub')) {
    $('calsub').textContent = calMode === 'week'
      ? `${periodCount} rendez-vous cette semaine`
      : `${periodCount} rendez-vous ce mois-ci`;
  }

  renderCalendarSide(byDate, todayIso);
}

function renderCalendarSide(byDate, todayIso) {
  const selDate = new Date(selectedCalIso + 'T12:00:00');
  if ($('cal-side-title')) {
    $('cal-side-title').textContent = selectedCalIso === todayIso ? 'Aujourd’hui' : 'Jour sélectionné';
  }
  if ($('todayDate')) {
    $('todayDate').textContent = isNaN(selDate)
      ? selectedCalIso
      : selDate.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  const list = byDate[selectedCalIso] || [];
  if ($('todayList')) {
    $('todayList').innerHTML = list.length
      ? list.map((a) => {
          const kind = apptKind(a);
          const color = CAL_KIND[kind];
          return `
            <button type="button" class="row" style="--c:${color}" data-ev-date="${esc(selectedCalIso)}" data-ev-name="${esc(a.name)}">
              <span class="dot"></span>
              <div style="min-width:0">
                <b>${esc(a.name)}</b>
                <small>${esc(a.time || '—')} · ${esc(a.labo)} · ${esc(a.status)}</small>
              </div>
            </button>`;
        }).join('')
      : '<p class="muted" style="font-size:13.5px">Aucun rendez-vous prévu ce jour-là.</p>';
  }

  // Weekly breakdown around selectedCalIso (or current week)
  const ref = isNaN(selDate) ? new Date() : new Date(selDate);
  const mon = new Date(ref);
  mon.setDate(ref.getDate() - ((ref.getDay() + 6) % 7));
  const counts = Object.fromEntries(Object.keys(CAL_KIND).map((k) => [k, 0]));
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon);
    d.setDate(mon.getDate() + i);
    (byDate[isoDateLocal(d)] || []).forEach((a) => { counts[apptKind(a)]++; });
  }
  const maxC = Math.max(...Object.values(counts), 1);
  if ($('bars')) {
    $('bars').innerHTML = Object.entries(counts).map(([k, n]) => {
      const pct = Math.round((n / maxC) * 100);
      return `<div class="bar-item" style="--c:${CAL_KIND[k]}"><span>${esc(k)}</span><div><i style="width:${reducedMotion ? pct : 0}%" data-w="${pct}%"></i></div><b>${n}</b></div>`;
    }).join('');
    if (!reducedMotion) {
      doubleRaf(() => {
        $('bars').querySelectorAll('i').forEach((el) => { el.style.width = el.dataset.w; });
      });
    }
  }
}

if ($('days')) {
  $('days').addEventListener('click', (e) => {
    const evBtn = e.target.closest('[data-ev-name]');
    if (evBtn) {
      e.stopPropagation();
      $('q').value = evBtn.dataset.evName || '';
      if ($('global-search')) $('global-search').value = evBtn.dataset.evName || '';
      switchTab('appointments');
      renderAppointments();
      return;
    }
    const dayEl = e.target.closest('.day[data-iso]');
    if (dayEl) {
      selectedCalIso = dayEl.dataset.iso;
      const d = new Date(selectedCalIso + 'T12:00:00');
      if (!isNaN(d) && (d.getMonth() !== calMonth || d.getFullYear() !== calYear)) {
        calMonth = d.getMonth();
        calYear = d.getFullYear();
      }
      renderCalendar();
    }
  });
}

if ($('todayList')) {
  $('todayList').addEventListener('click', (e) => {
    const row = e.target.closest('[data-ev-name]');
    if (!row) return;
    $('q').value = row.dataset.evName || '';
    if ($('global-search')) $('global-search').value = row.dataset.evName || '';
    switchTab('appointments');
    renderAppointments();
  });
}

if ($('prev')) {
  $('prev').addEventListener('click', () => {
    if (calMode === 'week') {
      const d = new Date(selectedCalIso + 'T12:00:00');
      d.setDate(d.getDate() - 7);
      selectedCalIso = isoDateLocal(d);
      calYear = d.getFullYear();
      calMonth = d.getMonth();
    } else {
      calMonth--;
      if (calMonth < 0) { calMonth = 11; calYear--; }
    }
    renderCalendar();
  });
}

if ($('next')) {
  $('next').addEventListener('click', () => {
    if (calMode === 'week') {
      const d = new Date(selectedCalIso + 'T12:00:00');
      d.setDate(d.getDate() + 7);
      selectedCalIso = isoDateLocal(d);
      calYear = d.getFullYear();
      calMonth = d.getMonth();
    } else {
      calMonth++;
      if (calMonth > 11) { calMonth = 0; calYear++; }
    }
    renderCalendar();
  });
}

if ($('todayBtn')) {
  $('todayBtn').addEventListener('click', () => {
    const t = new Date();
    calYear = t.getFullYear();
    calMonth = t.getMonth();
    selectedCalIso = isoDateLocal(t);
    renderCalendar();
  });
}

if ($('cal-mode')) {
  $('cal-mode').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b) return;
    calMode = b.dataset.mode;
    $('cal-mode').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    renderCalendar();
  });
}

/* ============================================================
   VIEW 3 : RENDEZ-VOUS
   ============================================================ */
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

  setBadge('tab-count-appts', allAppointments.length);
  $('s-all').textContent = allAppointments.length;
  $('s-w').textContent = allAppointments.filter((a) => a.status === 'en attente').length;
  $('s-o').textContent = allAppointments.filter((a) => a.status === 'confirmé').length;
  $('s-r').textContent = allAppointments.filter((a) => a.status === 'refusé').length;
  $('s-k').textContent = allAppointments.filter((a) => a.status === 'annulé').length;

  $('empty').style.display = list.length ? 'none' : 'block';

  $('rows').innerHTML = list.map((a) => {
    const statusClass = statusClasses[a.status] || '';
    /* Un rendez-vous qui a des résultats est figé */
    const active = (a.status === 'en attente' || a.status === 'confirmé') && !a.resultsCount;
    const resultReady = a.status === 'confirmé' && a.userId && a.date <= todayIsoLocal() && a.resultsCount < a.analyses.length;
    const ordHref = safeUrl(a.ordonnanceUrl);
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
          ${a.resultsCount ? `<span class="tag">${Number(a.resultsCount)} résultat(s)</span>` : ''}
        </td>
        <td>
          ${esc(a.exam)}
          ${a.total ? `<small>Total : ${esc(money(a.total))}</small>` : ''}
          ${ordHref ? `<small><a href="${esc(ordHref)}" target="_blank" rel="noopener">Voir ordonnance</a></small>` : ''}
        </td>
        <td>
          <span class="badge ${statusClass}">${esc(a.status)}</span>
          ${a.status === 'refusé' && a.motifRefus ? `<span class="refusal-note">Motif : ${esc(a.motifRefus)}</span>` : ''}
        </td>
        <td class="acts">
          ${a.status === 'en attente' ? `<button class="act ok" data-id="${Number(a.id)}" data-act="confirm">Confirmer</button>` : ''}
          ${a.status === 'en attente' ? `<button class="act warn" data-id="${Number(a.id)}" data-act="refuse">Refuser</button>` : ''}
          ${active ? `<button class="act edit" data-id="${Number(a.id)}" data-act="reschedule">Horaire</button>` : ''}
          ${active ? `<button class="act edit" data-id="${Number(a.id)}" data-act="edit">Modifier</button>` : ''}
          ${active ? `<button class="act ko" data-id="${Number(a.id)}" data-act="cancel">Annuler</button>` : ''}
          ${resultReady ? `<button class="act ok" data-new-result="${Number(a.id)}">Saisir un résultat</button>` : ''}
          ${a.resultsCount ? `<button class="act" data-show-results="${esc(a.email)}">Voir les résultats</button>` : `<button class="act del" data-id="${Number(a.id)}" data-act="delete">Supprimer</button>`}
        </td>
      </tr>`;
  }).join('');
}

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
  const sunAlert = $('rs-sunday-alert');
  box.innerHTML = '';
  selectedSlot = '';
  if (sunAlert) sunAlert.hidden = true;
  if (!date) return;
  if (date < todayIsoLocal()) {
    msg.textContent = 'Impossible de sélectionner une date passée.';
    return;
  }
  if (isSundayIso(date)) {
    msg.textContent = 'Non disponible le dimanche';
    if (sunAlert) sunAlert.hidden = false;
    return;
  }
  msg.textContent = 'Chargement des créneaux…';
  try {
    const d = await api(`/api/labs/${Number(labId)}/slots?date=${encodeURIComponent(date)}&ignore=${Number(ignoreId)}`);
    if (d.sunday) {
      msg.textContent = 'Non disponible le dimanche';
      if (sunAlert) sunAlert.hidden = false;
      return;
    }
    if (!d.slots.length) { msg.textContent = 'Le laboratoire est fermé ce jour-là.'; return; }
    const free = d.slots.filter((s) => s.available);
    msg.textContent = free.length ? `${free.length} créneau(x) libre(s)` : 'Aucun créneau disponible ce jour-là.';
    box.innerHTML = d.slots.map((s) =>
      `<button type="button" class="slot-btn" data-time="${esc(s.time)}" ${s.available ? '' : 'disabled'}>${esc(s.time)}</button>`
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
  $('rs-date').min = todayIsoLocal();
  $('rs-date').value = appt.date >= todayIsoLocal() ? appt.date : todayIsoLocal();
  $('rs-err').textContent = '';
  $('reschedule-modal').hidden = false;
  loadRescheduleSlots(appt.labId, $('rs-date').value, appt.id);
}
$('rs-date').addEventListener('change', () => {
  $('rs-err').textContent = '';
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
    `<label class="an-pick-row"><input type="checkbox" value="${Number(a.id)}" ${currentIds.has(a.id) ? 'checked' : ''}><span>${esc(a.name)}</span><span>${esc(money(a.price))}</span></label>`
  ).join('') || '<small class="muted">Aucune analyse configurée pour ce labo.</small>';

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

/* ============================================================
   VIEW 4 : LABORATOIRES & CRÉNEAUX
   ============================================================ */
function renderLabs() {
  const q = $('lq').value.toLowerCase();
  const list = allLabs.filter((l) => !q || [l.name, l.city, l.address].join(' ').toLowerCase().includes(q));
  setBadge('tab-count-labs', allLabs.length);
  $('empty-labs').style.display = list.length ? 'none' : 'block';
  $('rows-labs').innerHTML = list.map((l) => `
    <tr>
      <td><b>${esc(l.name)}</b><small>${esc(l.city)} · ${esc(l.address)}</small><small>${esc(l.phone)} · ${esc(l.email)}</small></td>
      <td>${esc(l.hoursText || '—')}<small>Créneau : ${Number(l.slotMinutes)} min · Capacité : ${Number(l.capacity)}</small>${l.homeCollection ? '<span class="tag">Domicile</span>' : ''}</td>
      <td>${(l.analyses || []).length} analyse(s)${l.minPrice != null ? `<small>Dès ${esc(money(l.minPrice))}</small>` : ''}</td>
      <td><span class="badge ${l.active ? 'confirme' : 'annule'}">${l.active ? 'Actif' : 'Inactif'}</span></td>
      <td class="acts">
        <button class="act edit" data-lid="${Number(l.id)}" data-lact="edit">Modifier</button>
        <button class="act ${l.active ? 'ko' : 'ok'}" data-lid="${Number(l.id)}" data-lact="toggle">${l.active ? 'Désactiver' : 'Activer'}</button>
        <button class="act del" data-lid="${Number(l.id)}" data-lact="delete">Supprimer</button>
      </td>
    </tr>`).join('');
}

function openLabModal(lab = null) {
  $('lm-err').textContent = '';
  $('lm-id').value = lab ? lab.id : '';
  $('lm-version').value = lab ? lab.version : '';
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
    return `<span>${esc(lbl)}</span><input type="time" data-day="${esc(k)}" data-kind="open" value="${v ? esc(v.open) : ''}"><input type="time" data-day="${esc(k)}" data-kind="close" value="${v ? esc(v.close) : ''}">`;
  }).join('');

  const priceMap = {};
  if (lab) lab.analyses.forEach((a) => { priceMap[a.id] = a.price; });
  $('lm-analyses').innerHTML = allAnalyses.map((a) => {
    const checked = priceMap[a.id] !== undefined;
    return `<div class="an-pick-row"><input type="checkbox" data-aid="${Number(a.id)}" ${checked ? 'checked' : ''}><span>${esc(a.name)}${a.active ? '' : ' (inactive)'}</span><input type="number" step="0.5" min="1" placeholder="Prix DT" data-aprice="${Number(a.id)}" value="${checked ? esc(priceMap[a.id]) : '15'}"></div>`;
  }).join('');

  $('lm-history').innerHTML = '';
  if (lab) loadPriceHistory(lab.id).catch(() => {});
  $('lab-modal').hidden = false;
}

async function loadPriceHistory(labId) {
  const { items } = await api('/api/admin/labs/' + labId + '/price-history');
  if ($('lm-id').value !== String(labId) || !items.length) return;
  $('lm-history').innerHTML = '<label>Derniers changements de tarif</label>' + items.map((h) =>
    `<p class="muted">${esc(new Date(h.date).toLocaleDateString('fr-FR'))} · ${esc(h.analyse)} : ${h.oldPrice == null ? 'ajoutée à' : esc(money(h.oldPrice)) + ' →'} ${h.newPrice == null ? 'retirée' : esc(money(h.newPrice))}</p>`).join('');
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
  if (id) payload.version = Number($('lm-version').value);
  const send = () => api('/api/admin/labs' + (id ? '/' + id : ''), {
    method: id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  try {
    try {
      await send();
    } catch (err) {
      if (!err.data || err.data.needsConfirm !== 'variation' || !confirm(err.message + '\n\nConfirmer ces tarifs ?')) throw err;
      payload.confirmVariation = true;
      await send();
    }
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
      const d = await api('/api/admin/labs/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !lab.active }) });
      if (d.upcoming) alert(`Laboratoire désactivé. Attention : ${d.upcoming} rendez-vous à venir à traiter dans « Rendez-vous ».`);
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

/* ============================================================
   VIEW 5 : ANALYSES
   ============================================================ */
function renderAnalyses() {
  const q = $('aq').value.toLowerCase();
  const list = allAnalyses.filter((a) => !q || [a.name, a.category, a.description].join(' ').toLowerCase().includes(q));
  setBadge('tab-count-analyses', allAnalyses.length);
  $('empty-analyses').style.display = list.length ? 'none' : 'block';
  $('rows-analyses').innerHTML = list.map((a) => `
    <tr>
      <td><b>${esc(a.name)}</b>${a.fasting ? ' <span class="tag">À jeun</span>' : ''}${a.active ? '' : ' <span class="badge annule">Inactive</span>'}${a.description ? `<small>${esc(a.description)}</small>` : ''}</td>
      <td>${esc(a.category)}</td>
      <td>${Number(a.labsCount) || 0}</td>
      <td>${esc(money(a.minPrice))}</td>
      <td class="acts">
        <button class="act edit" data-aid="${Number(a.id)}" data-aact="edit">Modifier</button>
        <button class="act ${a.active ? 'ko' : 'ok'}" data-aid="${Number(a.id)}" data-aact="toggle">${a.active ? 'Désactiver' : 'Activer'}</button>
        <button class="act del" data-aid="${Number(a.id)}" data-aact="delete">Supprimer</button>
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
  $('am-fasting').checked = a ? !!a.fasting : false;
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
      body: JSON.stringify({ name: $('am-name').value.trim(), category: $('am-cat').value.trim(), description: $('am-desc').value.trim(), fasting: $('am-fasting').checked })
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
    else if (b.dataset.aact === 'toggle') {
      await api('/api/admin/analyses/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !a.active }) });
      load();
    }
    else if (b.dataset.aact === 'delete') {
      if (!confirm(`Supprimer l’analyse « ${a.name} » ?`)) return;
      await api('/api/admin/analyses/' + id, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'SUPPRIMER' }) });
      load();
    }
  } catch (err) {
    alert(err.message);
  }
});

/* ============================================================
   VIEW 6 : UTILISATEURS
   ============================================================ */
function buildUserRow(user, withReservation) {
  const isSelf = currentAdmin && currentAdmin.id === user.id;
  const roleBadge = user.role === 'admin' ? '<span class="badge role-admin">Admin</span>' : '<span class="badge role-user">Patient</span>';
  const activeBadge = user.active ? '<span class="badge confirme">Actif</span>' : '<span class="badge annule">Désactivé</span>';

  let thirdCell = '';
  if (withReservation) {
    const preview = (user.appointments || []).slice(0, 3).map((a) =>
      `<li>${esc(a.date)} ${esc(a.time)} · ${esc(a.labo)} (${esc(a.exam)}) — <b>${esc(a.status)}</b></li>`
    ).join('');
    const extra = user.reservationsCount > 3 ? `<li>+${Number(user.reservationsCount) - 3} autre(s)…</li>` : '';
    thirdCell = `<td><span class="badge confirme">${Number(user.reservationsCount) || 0} réservation(s)</span><ul class="res-list">${preview}${extra}</ul></td>`;
  } else {
    thirdCell = `<td><span class="badge attente">Aucune réservation</span><small>Inscrit le ${formatDate(user.createdAt)}</small></td>`;
  }

  return `
    <tr>
      <td><b>${esc(user.name)}</b><small>${esc(user.email)}</small>${user.phone ? `<small>${esc(user.phone)}</small>` : ''}</td>
      <td>${roleBadge} ${activeBadge}</td>
      ${thirdCell}
      <td class="acts">
        <button class="act" data-uid="${Number(user.id)}" data-uact="view">Voir</button>
        <button class="act edit" data-uid="${Number(user.id)}" data-uact="edit">Modifier</button>
        ${!isSelf ? `<button class="act ${user.active ? 'ko' : 'ok'}" data-uid="${Number(user.id)}" data-uact="toggle">${user.active ? 'Désactiver' : 'Activer'}</button>` : ''}
        ${!isSelf ? `<button class="act del" data-uid="${Number(user.id)}" data-uact="delete">Supprimer</button>` : ''}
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

  setBadge('tab-count-users', allUsers.length);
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
    : '<p class="muted">Aucune réservation enregistrée pour ce compte.</p>';

  $('ud-body').innerHTML = `
    <p><b>Nom complet :</b> ${esc(user.name)}</p>
    <p><b>E-mail :</b> ${esc(user.email)}</p>
    <p><b>Téléphone :</b> ${esc(user.phone || 'Non renseigné')}</p>
    <p><b>Rôle :</b> ${user.role === 'admin' ? 'Administrateur' : 'Patient'}</p>
    <p><b>Statut :</b> ${user.active ? 'Actif' : 'Désactivé'}</p>
    <p><b>Date d’inscription :</b> ${formatDate(user.createdAt)}</p>
    <p><b>Dernière connexion :</b> ${formatDate(user.lastLogin)}</p>
    <h4>Réservations (${Number(user.reservationsCount) || 0})</h4>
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

/* ============================================================
   VIEW 7 : JOURNAL D'AUDIT
   ============================================================ */
/* Libellés lisibles des actions du journal */
const AUDIT_LABELS = {
  login_success: 'Connexion', login_failed: 'Échec de connexion', account_locked: 'Compte verrouillé', register: 'Inscription',
  password_reset_requested: 'Réinitialisation demandée', password_reset_completed: 'Mot de passe réinitialisé', user_deleted: 'Compte supprimé',
  appointment_created: 'Rendez-vous créé', appointment_cancelled: 'Rendez-vous annulé', appointment_deleted: 'Rendez-vous supprimé',
  lab_created: 'Laboratoire créé', lab_updated: 'Laboratoire modifié', lab_activated: 'Laboratoire activé', lab_deactivated: 'Laboratoire désactivé', lab_deleted: 'Laboratoire supprimé',
  analyse_created: 'Analyse créée', analyse_updated: 'Analyse modifiée', analyse_activated: 'Analyse activée', analyse_deactivated: 'Analyse désactivée', analyse_deleted: 'Analyse supprimée',
  result_created: 'Résultat créé', result_updated: 'Résultat modifié', result_validated: 'Résultat validé', result_critical_confirmed: 'Valeur critique confirmée',
  result_published: 'Résultat publié', result_correction: 'Correction préparée', result_deleted: 'Résultat supprimé', result_paid: 'Résultat payé',
  result_shared: 'Résultat partagé', result_share_viewed: 'Partage consulté', result_share_revoked: 'Partage révoqué', payment_reminder: 'Relance de paiement',
  doctor_created: 'Médecin ajouté', doctor_deleted: 'Médecin retiré'
};
const auditLabel = (action) => AUDIT_LABELS[action] || action;

async function loadAudit() {
  try {
    const d = await api('/api/admin/audit?limit=150');
    const items = d.items || [];
    $('empty-audit').style.display = items.length ? 'none' : 'block';
    $('rows-audit').innerHTML = items.map((i) => `
      <tr>
        <td>${esc(new Date(i.createdAt).toLocaleString('fr-FR'))}</td>
        <td><b>${esc(auditLabel(i.action))}</b></td>
        <td>${esc(i.user || '—')}</td>
        <td>${esc(i.details || '—')}</td>
        <td><small>${esc(i.ip || '')}</small></td>
      </tr>`).join('');
  } catch (err) {
    if (err.message !== '401') console.error(err);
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
  if (window.LCTransition) window.LCTransition.navigate('/connexion.html');
  else location.href = '/connexion.html';
});

load();
