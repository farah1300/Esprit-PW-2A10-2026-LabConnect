/* ============================================================
   LabConnect – Contrôleur Résultats (patient et pages publiques)
   ============================================================ */
'use strict';

const ResultatModel = require('../models/ResultatModel');
const PaiementModel = require('../models/PaiementModel');
const PartageModel = require('../models/PartageModel');
const AuthModel = require('../models/AuthModel');
const { checkRateLimit } = require('../middlewares/rateLimit');
const { httpError, toId, appBaseUrl } = require('../utils/helpers');
const { dinars } = require('../utils/valeurs');
const { resultatPdf } = require('../utils/pdf');
const Authenticite = require('../utils/authenticite');
const Qr = require('../utils/qr');

async function list(req, res) {
  res.json({ ok: true, resultats: await ResultatModel.listPourPatient(req.user.id) });
}

async function get(req, res) {
  res.json({ ok: true, resultat: await ResultatModel.detail(toId(req.params.id), req.user.id) });
}

async function evolution(req, res) {
  res.json({ ok: true, series: await ResultatModel.evolution(req.user.id) });
}

/* Le même PDF pour le patient (userId) et pour l'administrateur (userId = null) */
async function envoyerPdf(req, res, userId) {
  const id = toId(req.params.id);
  const r = await ResultatModel.detail(id, userId);
  if (r.statut !== 'publie') throw httpError(409, 'Le PDF est disponible après la publication.');
  if (userId !== null && !r.paye) throw httpError(402, 'Réglez les frais du résultat pour télécharger le PDF.');
  const code = Authenticite.code(await ResultatModel.lire(id), r.valeurs);
  const pdf = resultatPdf(r, { code: Authenticite.formater(code), url: `${appBaseUrl(req)}/verifier.html?id=${id}&code=${code}` });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="LabConnect-resultat-${id}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pdf);
}
const pdf = (req, res) => envoyerPdf(req, res, req.user.id);

async function payer(req, res) {
  const id = toId(req.params.id);
  const p = await PaiementModel.payer(id, req.user.id, req.body && req.body.carte, req.body && req.body.montant);
  if (!p.dejaPaye) await AuthModel.audit(req.user.id, 'result_paid', `Résultat #${id} : ${dinars(p.montant)} (démonstration)`, req.ip, id);
  res.json({ ok: true, ...p });
}

/* ---------- Partage avec un médecin ---------- */
async function partager(req, res) {
  const id = toId(req.params.id);
  const p = await PartageModel.creer(id, req.user.id, req.body || {});
  await AuthModel.audit(req.user.id, 'result_shared', `Résultat #${id} partagé avec ${p.destinataire} (${p.duree})`, req.ip, id);
  /* Le jeton est après # : il n'est envoyé ni dans les journaux du serveur ni dans l'en-tête Referer */
  const url = `${appBaseUrl(req)}/partage.html#${p.jeton}`;
  res.status(201).json({ ok: true, url, destinataire: p.destinataire, expireLe: p.expireLe, qr: Qr.lignes(url) });
}

async function listPartages(req, res) {
  res.json({ ok: true, partages: await PartageModel.lister(req.user.id) });
}

async function revoquerPartage(req, res) {
  const s = await PartageModel.revoquer(toId(req.params.id), req.user.id);
  await AuthModel.audit(req.user.id, 'result_share_revoked', `Lien révoqué (${s.destinataire})`, req.ip, s.resultatId);
  res.json({ ok: true });
}

/* ---------- Pages publiques, limitées à 30 essais par 10 minutes ---------- */
function limiter(req, nom) {
  const rate = checkRateLimit(`${nom}:${req.ip}`, 30);
  if (rate.limited) throw httpError(429, 'Trop de tentatives, réessayez dans 10 min.');
  rate.list.push(rate.now);
}

async function consulterPartage(req, res) {
  limiter(req, 'partage');
  const { resultatId, ...r } = await PartageModel.consulter(req.body && req.body.jeton);
  await AuthModel.audit(null, 'result_share_viewed', `Consultation par le lien de ${r.destinataire}`, req.ip, resultatId);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ ok: true, resultat: r });
}

async function verifier(req, res) {
  limiter(req, 'verifier');
  const id = toId(req.query.id);
  const r = id ? await ResultatModel.lire(id).catch((e) => { if (e.status === 404) return null; throw e; }) : null;
  const code = r && r.statut === 'publie' ? Authenticite.code(r, await ResultatModel.valeursDe(id)) : null;
  if (!code || !Authenticite.verifier(code, req.query.code)) return res.json({ ok: true, valide: false });
  res.json({
    ok: true, valide: true, numero: id, code: Authenticite.formater(code), patient: Authenticite.initiales(r.nom_patient),
    analyse: r.analyse, medecin: r.medecin, labo: r.labo, publieLe: r.publie_le.slice(0, 10)
  });
}

module.exports = { list, get, evolution, envoyerPdf, pdf, payer, partager, listPartages, revoquerPartage, consulterPartage, verifier };
