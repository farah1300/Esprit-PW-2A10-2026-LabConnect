/* LabConnect – règles métier pures (dates, horaires, créneaux, validation) */
'use strict';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const FR = { lun: 'mon', mar: 'tue', mer: 'wed', jeu: 'thu', ven: 'fri', sam: 'sat', dim: 'sun' };
const FR_LABEL = { mon: 'Lun', tue: 'Mar', wed: 'Mer', thu: 'Jeu', fri: 'Ven', sat: 'Sam', sun: 'Dim' };

const pad = (n) => String(n).padStart(2, '0');
const localDateStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTimeStr = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const nowSql = () => new Date().toISOString().slice(0, 19).replace('T', ' ');           /* UTC */
const inSql = (ms) => new Date(Date.now() + ms).toISOString().slice(0, 19).replace('T', ' ');
const toIso = (s) => (s ? String(s).replace(' ', 'T') + (String(s).length <= 19 ? 'Z' : '') : null);

function parseDateOnly(s) {
  const str = String(s || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const d = new Date(str + 'T12:00:00');
  if (isNaN(d) || localDateStr(d) !== str) return null;
  return { str, date: d };
}
/* Vérifie si une date (YYYY-MM-DD ou Date) tombe un dimanche (0 = dimanche) */
function isSunday(s) {
  const parsed = s instanceof Date ? { date: s } : parseDateOnly(s);
  return !!(parsed && parsed.date.getDay() === 0);
}
const isHHMM = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
const fromMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const emptyHours = () => Object.fromEntries(DAYS.map((d) => [d, null]));

/* « Lun-Sam 7h30-17h » -> { mon:{open:'07:30',close:'17:00'}, … }  (module PHP : colonne texte `horaires`) */
function parseHoraires(text) {
  const m = /^\s*(lun|mar|mer|jeu|ven|sam|dim)[a-z]*\s*(?:-\s*(lun|mar|mer|jeu|ven|sam|dim)[a-z]*)?\s+(\d{1,2})\s*h\s*(\d{2})?\s*-\s*(\d{1,2})\s*h\s*(\d{2})?/i.exec(String(text || ''));
  if (!m) return null;
  const from = DAY_ORDER.indexOf(FR[m[1].toLowerCase()]);
  const to = m[2] ? DAY_ORDER.indexOf(FR[m[2].toLowerCase()]) : from;
  if (from < 0 || to < from) return null;
  const open = `${pad(+m[3])}:${m[4] || '00'}`, close = `${pad(+m[5])}:${m[6] || '00'}`;
  if (!isHHMM(open) || !isHHMM(close) || toMin(open) >= toMin(close)) return null;
  const hours = emptyHours();
  for (let i = from; i <= to; i++) hours[DAY_ORDER[i]] = { open, close };
  return hours;
}
/* inverse : texte lisible stocké dans `horaires` (compatibilité module PHP) */
function summarizeHoraires(hours) {
  const f = (t) => t.replace(/^0/, '').replace(':00', 'h').replace(':', 'h');
  const groups = [];
  DAY_ORDER.forEach((d, i) => {
    const h = hours && hours[d]; if (!h) return;
    const txt = `${f(h.open)}-${f(h.close)}`, last = groups[groups.length - 1];
    if (last && last.txt === txt && last.end === i - 1) { last.end = i; last.to = d; } else groups.push({ txt, from: d, to: d, end: i });
  });
  return groups.map((g) => (g.from === g.to ? FR_LABEL[g.from] : `${FR_LABEL[g.from]}-${FR_LABEL[g.to]}`) + ' ' + g.txt).join(', ').slice(0, 120) || null;
}

/* Créneaux d'un laboratoire pour une date. `booked` = { 'HH:MM': nbRéservations } */
function slotsForLab(lab, dateStr, booked = {}) {
  const parsed = parseDateOnly(dateStr);
  if (!parsed) return [];
  /* Tous les dimanches sont systématiquement indisponibles */
  if (parsed.date.getDay() === 0) return [];
  const day = lab.hours && lab.hours[DAYS[parsed.date.getDay()]];
  if (!day || !isHHMM(day.open) || !isHHMM(day.close)) return [];
  const step = Number(lab.slotMinutes) || 30, capacity = Number(lab.capacity) || 1;
  const isToday = parsed.str === localDateStr(), nowMin = toMin(localTimeStr());
  const out = [];
  for (let t = toMin(day.open); t + step <= toMin(day.close); t += step) {
    const time = fromMin(t), taken = booked[time] || 0;
    out.push({ time, available: taken < capacity && !(isToday && t <= nowMin), remaining: Math.max(0, capacity - taken) });
  }
  return out;
}

const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const isPhone = (s) => /^[0-9+\s().-]{6,20}$/.test(s);
const strongPassword = (p) => { const x = String(p || ''); return x.length >= 8 && x.length <= 128 && /[A-Za-z]/.test(x) && /\d/.test(x); };

module.exports = { DAYS, DAY_ORDER, pad, localDateStr, localTimeStr, nowSql, inSql, toIso, parseDateOnly, isSunday, isHHMM, toMin, fromMin, emptyHours, parseHoraires, summarizeHoraires, slotsForLab, isEmail, isPhone, strongPassword };
