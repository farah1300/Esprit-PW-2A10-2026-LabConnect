/* ============================================================
   LabConnect – Contrôleur Panier d'analyses (patient connecté)
   L'identifiant du patient vient toujours de la session (req.user),
   jamais de la requête : personne ne peut toucher au panier d'un autre.
   Le panier se termine par la prise de rendez-vous (AppointmentController).
   ============================================================ */
'use strict';

const PanierModel = require('../models/PanierModel');
const { MAX_ANALYSES } = require('../config/env');

async function sendCart(req, res, extra = {}) {
  const items = await PanierModel.listItems(req.user.id);
  const labs = await PanierModel.compareLabs(items);
  res.json({ ok: true, items, labs, count: items.length, max: MAX_ANALYSES, ...extra });
}

const getCart = (req, res) => sendCart(req, res);

async function addToCart(req, res) {
  const raw = Array.isArray(req.body && req.body.analyseIds) ? req.body.analyseIds.slice(0, 100) : [];
  const ids = [...new Set(raw.map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  const bookable = await PanierModel.bookableIds(ids);
  if (!bookable.length) return res.status(400).json({ ok: false, error: 'Cette analyse n’est pas disponible actuellement.' });

  const inCart = (await PanierModel.listItems(req.user.id)).map((i) => i.id);
  const fresh = bookable.filter((id) => !inCart.includes(id));
  if (!fresh.length) return sendCart(req, res, { added: 0, message: 'Déjà dans votre panier.' });
  if (inCart.length + fresh.length > MAX_ANALYSES) {
    return res.status(400).json({ ok: false, error: `Un rendez-vous comporte ${MAX_ANALYSES} analyses au maximum : retirez-en ou réservez d’abord ce panier.` });
  }
  for (const id of fresh) await PanierModel.addItem(req.user.id, id);
  await sendCart(req, res, { added: fresh.length, message: 'Analyse ajoutée au panier.' });
}

async function removeFromCart(req, res) {
  const id = Number(req.params.id);
  if (Number.isInteger(id) && id > 0) await PanierModel.removeItems(req.user.id, [id]);
  await sendCart(req, res);
}

async function clearCart(req, res) {
  await PanierModel.clear(req.user.id);
  await sendCart(req, res);
}

module.exports = { getCart, addToCart, removeFromCart, clearCart };
