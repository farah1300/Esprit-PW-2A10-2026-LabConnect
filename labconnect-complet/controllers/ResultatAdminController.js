/* ============================================================
   LabConnect – Contrôleur Résultats & Paiements (administration)
   ============================================================ */
'use strict';

const ResultatModel = require('../models/ResultatModel');
const PaiementModel = require('../models/PaiementModel');
const MedecinModel = require('../models/MedecinModel');
const StatsModel = require('../models/StatsModel');
const AuthModel = require('../models/AuthModel');
const UserModel = require('../models/UserModel');
const { httpError, toId } = require('../utils/helpers');
const V = require('../utils/valeurs');
const { envoyerPdf } = require('./ResultatController');

const journal = (req, action, id, details) => AuthModel.audit(req.user.id, action, `Résultat #${id}${details ? ` : ${details}` : ''}`, req.ip, id);
const repondre = async (res, id, statut = 200) => res.status(statut).json({ ok: true, resultat: await ResultatModel.detail(id) });

async function list(req, res) {
  const [resultats, enAttente, medecins] = await Promise.all([ResultatModel.listAdmin(), ResultatModel.analysesEnAttente(), MedecinModel.lister()]);
  res.json({ ok: true, resultats, enAttente, medecins });
}

async function get(req, res) {
  const id = toId(req.params.id);
  const resultat = await ResultatModel.detail(id);
  const [historique, comparaison] = await Promise.all([AuthModel.listAudit(50, id), StatsModel.statsResultat(id)]);
  res.json({ ok: true, resultat, historique, comparaison });
}

/* Dossier d'un patient : ses coordonnées, ses rendez-vous et l'évolution de ses valeurs publiées */
async function patientFile(req, res) {
  const id = toId(req.params.id);
  const patient = id ? await UserModel.getUserWithAppointments(id) : null;
  if (!patient) throw httpError(404, 'Patient introuvable.');
  const series = ResultatModel.series(await ResultatModel.mesures("WHERE rv.id_utilisateur = ? AND r.statut = 'publie'", [id]));
  res.json({ ok: true, patient, series });
}

/* Pendant la saisie : état de chaque valeur et compte rendu proposé. Rien n'est enregistré. */
async function preview(req, res) {
  const valeurs = V.validerValeurs(req.body && req.body.valeurs);
  res.json({ ok: true, etats: valeurs.map((v) => ({ etat: V.etat(v), niveau: V.niveau(v) })), compteRendu: valeurs.length ? V.compteRendu(valeurs) : '' });
}

async function createDoctor(req, res) {
  const medecin = await MedecinModel.creer(req.body || {});
  await AuthModel.audit(req.user.id, 'doctor_created', medecin.nom, req.ip);
  res.status(201).json({ ok: true, medecin });
}

async function deleteDoctor(req, res) {
  await AuthModel.audit(req.user.id, 'doctor_deleted', await MedecinModel.supprimer(toId(req.params.id)), req.ip);
  res.json({ ok: true });
}

async function create(req, res) {
  const id = await ResultatModel.creer(req.body || {});
  await journal(req, 'result_created', id, String(req.body.titre).trim());
  await repondre(res, id, 201);
}

async function update(req, res) {
  const id = toId(req.params.id);
  const { correction, changements } = await ResultatModel.modifier(id, req.body || {});
  if (changements.length) await journal(req, correction ? 'result_correction' : 'result_updated', id, changements.join(', '));
  await repondre(res, id);
}

async function validate(req, res) {
  const id = toId(req.params.id);
  const { correction } = await ResultatModel.valider(id);
  await journal(req, 'result_validated', id, correction ? 'correction' : '');
  await repondre(res, id);
}

async function confirmCritical(req, res) {
  const id = toId(req.params.id);
  await journal(req, 'result_critical_confirmed', id, await ResultatModel.confirmerCritique(id, req.user.id));
  await repondre(res, id);
}

async function publish(req, res) {
  const id = toId(req.params.id);
  const { correction } = await ResultatModel.publier(id);
  await journal(req, 'result_published', id, correction ? 'correction' : '');
  await repondre(res, id);
}

async function remove(req, res) {
  const id = toId(req.params.id);
  if (!req.body || req.body.confirm !== 'SUPPRIMER') throw httpError(400, 'Confirmation requise (confirm: "SUPPRIMER").');
  const r = await ResultatModel.supprimer(id);
  await journal(req, 'result_deleted', id, `${r.titre} (${r.patient})`);
  res.json({ ok: true });
}

const pdf = (req, res) => envoyerPdf(req, res, null);

async function stats(req, res) {
  res.json({ ok: true, stats: await StatsModel.statsResultats(req.query) });
}

async function listPayments(req, res) {
  const paiements = await PaiementModel.lister();
  res.json({ ok: true, paiements, stats: StatsModel.statsPaiements(paiements) });
}

async function updatePrice(req, res) {
  const id = toId(req.params.id);
  await journal(req, 'result_updated', id, await PaiementModel.changerMontant(id, req.body && req.body.montant));
  res.json({ ok: true });
}

async function remind(req, res) {
  const id = toId(req.params.id);
  await journal(req, 'payment_reminder', id, await PaiementModel.relancer(id));
  res.json({ ok: true });
}

module.exports = { list, get, patientFile, preview, createDoctor, deleteDoctor, create, update, validate, confirmCritical, publish, remove, pdf, stats, listPayments, updatePrice, remind };
