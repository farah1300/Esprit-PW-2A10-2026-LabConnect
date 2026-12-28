/* ============================================================
   LabConnect – Modèle Panier (`panier_analyses`)
   Un patient = un panier. La clé primaire (utilisateur, analyse)
   interdit d'y mettre deux fois la même analyse.
   ============================================================ */
'use strict';

const db = require('../config/database');
const { nowSql } = require('../utils/domain');

const ph = (n) => Array(n).fill('?').join(',');

async function listItems(userId, x = db) {
  const rows = await x.query(
    `SELECT a.id_analyse, a.nom, a.categorie, a.a_jeun, a.actif
       FROM panier_analyses p JOIN analyses a ON a.id_analyse = p.id_analyse
      WHERE p.id_utilisateur = ? ORDER BY a.nom`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id_analyse,
    name: r.nom,
    category: r.categorie,
    fasting: !!r.a_jeun,
    available: !!r.actif
  }));
}

/* Parmi `ids`, les analyses réservables : actives et proposées par au moins un laboratoire actif */
async function bookableIds(ids, x = db) {
  if (!ids.length) return [];
  const rows = await x.query(
    `SELECT DISTINCT a.id_analyse FROM analyses a
       JOIN laboratoire_analyse la ON la.id_analyse = a.id_analyse
       JOIN laboratoires l ON l.id_laboratoire = la.id_laboratoire AND l.actif = 1
      WHERE a.actif = 1 AND a.id_analyse IN (${ph(ids.length)})`,
    ids
  );
  return rows.map((r) => r.id_analyse);
}

async function addItem(userId, analyseId, x = db) {
  try {
    await x.exec('INSERT INTO panier_analyses (id_utilisateur, id_analyse, ajoute_le) VALUES (?, ?, ?)', [userId, analyseId, nowSql()]);
  } catch (e) {
    if (!db.isDuplicate(e)) throw e;   /* déjà ajoutée au même instant dans un autre onglet */
  }
}

async function removeItems(userId, analyseIds, x = db) {
  if (!analyseIds.length) return;
  await x.exec(`DELETE FROM panier_analyses WHERE id_utilisateur = ? AND id_analyse IN (${ph(analyseIds.length)})`, [userId, ...analyseIds]);
}

const clear = (userId) => db.exec('DELETE FROM panier_analyses WHERE id_utilisateur = ?', [userId]);

/* Laboratoires actifs proposant au moins une analyse du panier, avec total et analyses manquantes.
   Complets d'abord (du moins cher au plus cher), puis ceux qui en proposent le plus. */
async function compareLabs(items) {
  if (!items.length) return [];
  const rows = await db.query(
    `SELECT l.id_laboratoire, l.nom, l.ville, la.id_analyse, la.prix
       FROM laboratoire_analyse la
       JOIN laboratoires l ON l.id_laboratoire = la.id_laboratoire AND l.actif = 1
       JOIN analyses a ON a.id_analyse = la.id_analyse AND a.actif = 1
      WHERE la.id_analyse IN (${ph(items.length)})`,
    items.map((i) => i.id)
  );
  const labs = {};
  rows.forEach((r) => {
    const l = (labs[r.id_laboratoire] = labs[r.id_laboratoire] || { id: r.id_laboratoire, name: r.nom, city: r.ville, total: 0, offered: [] });
    l.total = Math.round((l.total + Number(r.prix)) * 100) / 100;
    l.offered.push(r.id_analyse);
  });
  const list = Object.values(labs).map((l) => ({
    ...l,
    complete: l.offered.length === items.length,
    missing: items.filter((i) => !l.offered.includes(i.id)).map((i) => i.name)
  }));
  list.sort((a, b) => (b.offered.length - a.offered.length) || (a.total - b.total) || a.name.localeCompare(b.name, 'fr'));
  const best = list.find((l) => l.complete);
  return list.map((l) => ({ ...l, cheapest: !!best && l.complete && l.total === best.total }));
}

module.exports = { listItems, bookableIds, addItem, removeItems, clear, compareLabs };
