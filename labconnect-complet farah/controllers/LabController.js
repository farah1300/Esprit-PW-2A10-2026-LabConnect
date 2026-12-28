/* ============================================================
   LabConnect – Contrôleur public Laboratoires & Analyses
   ============================================================ */
'use strict';

const LabModel = require('../models/LabModel');
const AnalyseModel = require('../models/AnalyseModel');
const AppointmentModel = require('../models/AppointmentModel');
const { parseDateOnly, localDateStr, isSunday, slotsForLab } = require('../utils/domain');
const { normText } = require('../utils/helpers');

async function listLabs(req, res) {
  const q = normText(req.query.q || '').trim();
  let labs = await LabModel.listLabs({ onlyActive: true });
  if (q) {
    labs = labs.filter((l) =>
      normText([l.name, l.city, l.address, l.description, l.services.join(' ')].join(' ')).includes(q)
    );
  }
  res.json({ ok: true, labs });
}

async function getLab(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  }
  const lab = await LabModel.getLab(id, { onlyActive: true });
  if (!lab) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  res.json({ ok: true, lab });
}

async function getLabSlots(req, res) {
  const id = Number(req.params.id);
  const lab = Number.isInteger(id) && id > 0 ? await LabModel.getLab(id, { onlyActive: true }) : null;
  if (!lab) return res.status(404).json({ ok: false, error: 'Laboratoire introuvable.' });
  const parsed = parseDateOnly(req.query.date);
  if (!parsed) return res.status(400).json({ ok: false, error: 'Date invalide.' });
  if (parsed.str < localDateStr()) {
    return res.json({ ok: true, slots: [], past: true, message: 'Impossible de sélectionner une date passée.' });
  }
  if (isSunday(parsed.str)) {
    return res.json({ ok: true, slots: [], sunday: true, message: 'Non disponible le dimanche' });
  }
  const ignoreId = Number(req.query.ignore || 0) || 0;
  const booked = await AppointmentModel.bookedMap(lab.id, parsed.str, ignoreId);
  const slots = slotsForLab(lab, parsed.str, booked);
  res.json({ ok: true, slots });
}

async function listAnalyses(req, res) {
  const analyses = await AnalyseModel.listAnalyses({ withLabs: true });
  const categories = [...new Set(analyses.map((a) => a.category))].sort((a, b) => a.localeCompare(b, 'fr'));
  res.json({ ok: true, analyses, categories });
}

async function getAnalyse(req, res) {
  const id = Number(req.params.id);
  const analyse = Number.isInteger(id) && id > 0 ? await AnalyseModel.getAnalyse(id) : null;
  if (!analyse) return res.status(404).json({ ok: false, error: 'Analyse introuvable.' });
  res.json({ ok: true, analyse });
}

async function listExams(req, res) {
  const exams = await AnalyseModel.listAnalyses({ withLabs: true });
  res.json({ ok: true, exams });
}

module.exports = {
  listLabs,
  getLab,
  getLabSlots,
  listAnalyses,
  getAnalyse,
  listExams
};
