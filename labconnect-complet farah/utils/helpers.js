/* ============================================================
   LabConnect – Helpers HTTP & métier partagés
   ============================================================ */
'use strict';

const { DAY_ORDER, localDateStr, isHHMM, toMin, emptyHours } = require('./domain');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const normText = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function appBaseUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

function validateLabHours(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = emptyHours();
  for (const d of DAY_ORDER) {
    const v = raw[d];
    if (!v) { out[d] = null; continue; }
    if (!isHHMM(v.open) || !isHHMM(v.close) || toMin(v.open) >= toMin(v.close)) return null;
    out[d] = { open: v.open, close: v.close };
  }
  return out;
}

function formatApptFr(dateStr, timeStr) {
  const [y, m, d] = String(dateStr || '').split('-');
  return `${d}/${m}/${y}${timeStr ? ` à ${timeStr}` : ''}`;
}

function enrichPatientAppt(a) {
  const today = localDateStr();
  const active = a.status === 'en attente' || a.status === 'confirmé';
  return {
    ...a,
    ordonnanceUrl: a.ordonnance ? `/api/appointments/${a.id}/ordonnance` : null,
    canEdit: active && a.date >= today,
    /* Le patient ne peut annuler que si le rendez-vous est encore "en attente" */
    canCancel: a.status === 'en attente'
  };
}

module.exports = {
  wrap,
  normText,
  appBaseUrl,
  validateLabHours,
  formatApptFr,
  enrichPatientAppt
};
