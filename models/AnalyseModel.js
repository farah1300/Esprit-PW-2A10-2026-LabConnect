/* ============================================================
   LabConnect – Modèle Analyses (`analyses`, tarifs `laboratoire_analyse`)
   ============================================================ */
'use strict';

const db = require('../config/database');

const ph = (n) => Array(n).fill('?').join(',');
const num = (v) => (v === null || v === undefined ? null : Number(v));

async function listAnalyses({ withLabs = true } = {}) {
  const rows = await db.query('SELECT * FROM analyses WHERE actif = 1 ORDER BY categorie, nom');
  const links = withLabs
    ? await db.query(
        `SELECT la.id_analyse, l.id_laboratoire, l.nom, l.ville, la.prix FROM laboratoire_analyse la
           JOIN laboratoires l ON l.id_laboratoire = la.id_laboratoire WHERE l.actif = 1 ORDER BY la.prix`
      )
    : [];
  return rows.map((a) => {
    const labs = links
      .filter((k) => k.id_analyse === a.id_analyse)
      .map((k) => ({ id: k.id_laboratoire, name: k.nom, city: k.ville, price: Number(k.prix) }));
    return {
      id: a.id_analyse,
      name: a.nom,
      description: a.description || '',
      category: a.categorie,
      fasting: !!a.a_jeun,
      labs,
      labsCount: labs.length,
      minPrice: labs.length ? labs[0].price : null
    };
  });
}

async function getAnalyse(id) {
  return (await listAnalyses()).find((a) => a.id === id) || null;
}

async function analyseAdminRows() {
  const rows = await db.query(
    `SELECT a.*, (SELECT COUNT(*) FROM laboratoire_analyse la WHERE la.id_analyse = a.id_analyse) AS nb_labs,
            (SELECT MIN(prix) FROM laboratoire_analyse la WHERE la.id_analyse = a.id_analyse) AS prix_min
       FROM analyses a ORDER BY a.categorie, a.nom`
  );
  return rows.map((a) => ({
    id: a.id_analyse,
    name: a.nom,
    description: a.description || '',
    category: a.categorie,
    fasting: !!a.a_jeun,
    active: !!a.actif,
    labsCount: a.nb_labs,
    minPrice: num(a.prix_min)
  }));
}

const analyseNameTaken = async (name, exceptId = 0) =>
  (await db.query('SELECT id_analyse FROM analyses WHERE nom = ? AND id_analyse <> ?', [name, exceptId])).length > 0;

const createAnalyse = async (a) =>
  (await db.exec('INSERT INTO analyses (nom, description, categorie, a_jeun) VALUES (?, ?, ?, ?)', [a.name, a.description || null, a.category, a.fasting ? 1 : 0])).insertId;

const updateAnalyse = (id, a) =>
  db.exec('UPDATE analyses SET nom = ?, description = ?, categorie = ?, a_jeun = ?, actif = ? WHERE id_analyse = ?', [a.name, a.description || null, a.category, a.fasting ? 1 : 0, a.active ? 1 : 0, id]);

const getAnalyseRow = async (id) =>
  (await db.query('SELECT * FROM analyses WHERE id_analyse = ?', [id]))[0] || null;

const deleteAnalyse = (id) =>
  db.exec('DELETE FROM analyses WHERE id_analyse = ?', [id]);

async function analyseImpact(id, today) {
  const [l] = await db.query('SELECT COUNT(*) AS c FROM laboratoire_analyse WHERE id_analyse = ?', [id]);
  const [a] = await db.query('SELECT COUNT(*) AS c FROM rendez_vous_analyses WHERE id_analyse = ?', [id]);
  const [u] = await db.query(
    `SELECT COUNT(DISTINCT r.id_rdv) AS c FROM rendez_vous r JOIN rendez_vous_analyses i ON i.id_rdv = r.id_rdv
      WHERE i.id_analyse = ? AND r.statut NOT IN ('annulé', 'refusé') AND r.date_rdv >= ?`,
    [id, today]
  );
  return { labs: l.c, appointments: a.c, upcoming: u.c };
}

async function analysesByIds(ids, x = db) {
  if (!ids.length) return [];
  return x.query(`SELECT id_analyse, nom, actif FROM analyses WHERE id_analyse IN (${ph(ids.length)})`, ids);
}

/* onlyActive : pour une nouvelle réservation. Un rendez-vous existant garde une analyse désactivée depuis. */
async function labPrices(labId, ids, x = db, { onlyActive = false } = {}) {
  if (!ids.length) return [];
  return x.query(
    `SELECT a.id_analyse, a.nom, la.prix FROM laboratoire_analyse la JOIN analyses a ON a.id_analyse = la.id_analyse
      WHERE la.id_laboratoire = ? AND la.id_analyse IN (${ph(ids.length)}) ${onlyActive ? 'AND a.actif = 1' : ''}`,
    [labId, ...ids]
  );
}

module.exports = {
  listAnalyses,
  getAnalyse,
  analyseAdminRows,
  analyseNameTaken,
  createAnalyse,
  updateAnalyse,
  getAnalyseRow,
  deleteAnalyse,
  analyseImpact,
  analysesByIds,
  labPrices
};
