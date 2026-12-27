/* ============================================================
   LabConnect – Modèle Laboratoires (`laboratoires`, `laboratoire_analyse`)
   ============================================================ */
'use strict';

const db = require('../config/database');
const { emptyHours, summarizeHoraires, nowSql, toIso } = require('../utils/domain');

const ph = (n) => Array(n).fill('?').join(',');
const num = (v) => (v === null || v === undefined ? null : Number(v));
const parseJson = (s, fb) => { try { return JSON.parse(s); } catch { return fb; } };

function toLab(r, analyses) {
  return {
    id: r.id_laboratoire,
    name: r.nom,
    city: r.ville,
    address: r.adresse,
    phone: r.telephone,
    email: r.email,
    description: r.description || '',
    image: r.image || '',
    lat: num(r.latitude),
    lng: num(r.longitude),
    hours: parseJson(r.horaires_json, emptyHours()),
    hoursText: r.horaires || '',
    slotMinutes: Number(r.creneau_minutes) || 30,
    capacity: Number(r.capacite) || 1,
    homeCollection: !!r.domicile,
    active: !!r.actif,
    version: Number(r.version) || 1,
    analyses: analyses || [],
    services: (analyses || []).map((a) => a.name),
    minPrice: analyses && analyses.length ? Math.min(...analyses.map((a) => a.price)) : null
  };
}

/* onlyActive : les pages patient ne montrent pas les analyses désactivées */
async function analysesByLab(labIds, x = db, onlyActive = false) {
  const map = {};
  labIds.forEach((i) => { map[i] = []; });
  if (!labIds.length) return map;
  const rows = await x.query(
    `SELECT la.id_laboratoire, a.id_analyse, a.nom, a.categorie, a.description, a.a_jeun, la.prix
       FROM laboratoire_analyse la JOIN analyses a ON a.id_analyse = la.id_analyse
      WHERE la.id_laboratoire IN (${ph(labIds.length)}) ${onlyActive ? 'AND a.actif = 1' : ''} ORDER BY a.categorie, a.nom`,
    labIds
  );
  rows.forEach((r) => map[r.id_laboratoire].push({
    id: r.id_analyse,
    name: r.nom,
    category: r.categorie,
    description: r.description || '',
    fasting: !!r.a_jeun,
    price: Number(r.prix)
  }));
  return map;
}

async function listLabs({ onlyActive = false } = {}, x = db) {
  const rows = await x.query(`SELECT * FROM laboratoires ${onlyActive ? 'WHERE actif = 1' : ''} ORDER BY ville, nom`);
  const map = await analysesByLab(rows.map((r) => r.id_laboratoire), x, onlyActive);
  return rows.map((r) => toLab(r, map[r.id_laboratoire]));
}

async function getLab(id, { onlyActive = false, lock = false } = {}, x = db) {
  const rows = await x.query(
    `SELECT * FROM laboratoires WHERE id_laboratoire = ? ${onlyActive ? 'AND actif = 1' : ''}${lock ? db.forUpdate : ''}`,
    [id]
  );
  if (!rows.length) return null;
  const map = await analysesByLab([rows[0].id_laboratoire], x, onlyActive);
  return toLab(rows[0], map[rows[0].id_laboratoire]);
}

/* N'écrit que ce qui change et garde une trace de chaque ajout, changement ou retrait de tarif */
async function setLabAnalyses(labId, items, x, userId = null) {
  const before = {};
  (await x.query('SELECT id_analyse, prix FROM laboratoire_analyse WHERE id_laboratoire = ?', [labId]))
    .forEach((r) => { before[r.id_analyse] = Number(r.prix); });
  const trace = (analyseId, oldPrice, newPrice) => x.exec(
    'INSERT INTO historique_prix (id_laboratoire, id_analyse, ancien_prix, nouveau_prix, id_utilisateur, cree_le) VALUES (?, ?, ?, ?, ?, ?)',
    [labId, analyseId, oldPrice, newPrice, userId, nowSql()]
  );
  for (const it of items) {
    const old = before[it.id];
    delete before[it.id];
    if (old === it.price) continue;
    if (old === undefined) {
      await x.exec('INSERT INTO laboratoire_analyse (id_laboratoire, id_analyse, prix) VALUES (?, ?, ?)', [labId, it.id, it.price]);
    } else {
      await x.exec('UPDATE laboratoire_analyse SET prix = ? WHERE id_laboratoire = ? AND id_analyse = ?', [it.price, labId, it.id]);
    }
    await trace(it.id, old === undefined ? null : old, it.price);
  }
  for (const [analyseId, old] of Object.entries(before)) {   /* ce qui reste n'est plus proposé */
    await x.exec('DELETE FROM laboratoire_analyse WHERE id_laboratoire = ? AND id_analyse = ?', [labId, Number(analyseId)]);
    await trace(Number(analyseId), old, null);
  }
}

async function priceHistory(labId, limit = 10) {
  const rows = await db.query(
    `SELECT h.ancien_prix, h.nouveau_prix, h.cree_le, a.nom FROM historique_prix h
       JOIN analyses a ON a.id_analyse = h.id_analyse WHERE h.id_laboratoire = ? ORDER BY h.id_historique DESC LIMIT ${Number(limit)}`,
    [labId]
  );
  return rows.map((r) => ({ analyse: r.nom, oldPrice: num(r.ancien_prix), newPrice: num(r.nouveau_prix), date: toIso(r.cree_le) }));
}

/* Points à corriger, affichés sur le tableau de bord admin */
async function checks() {
  const names = async (sql) => (await db.query(sql)).map((r) => r.nom);
  return {
    emptyLabs: await names(
      `SELECT l.nom FROM laboratoires l WHERE l.actif = 1 AND NOT EXISTS (
         SELECT 1 FROM laboratoire_analyse la JOIN analyses a ON a.id_analyse = la.id_analyse AND a.actif = 1
          WHERE la.id_laboratoire = l.id_laboratoire) ORDER BY l.nom`),
    inactiveLabs: await names('SELECT nom FROM laboratoires WHERE actif = 0 ORDER BY nom'),
    unlocatedLabs: await names('SELECT nom FROM laboratoires WHERE actif = 1 AND (latitude IS NULL OR longitude IS NULL) ORDER BY nom'),
    orphanAnalyses: await names(
      `SELECT a.nom FROM analyses a WHERE a.actif = 1 AND NOT EXISTS (
         SELECT 1 FROM laboratoire_analyse la JOIN laboratoires l ON l.id_laboratoire = la.id_laboratoire AND l.actif = 1
          WHERE la.id_analyse = a.id_analyse) ORDER BY a.nom`)
  };
}

function labParams(l) {
  return [
    l.name, l.address, l.city, l.phone, l.email, summarizeHoraires(l.hours), l.description || null,
    l.lat, l.lng, l.image || null, JSON.stringify(l.hours), l.slotMinutes, l.capacity,
    l.homeCollection ? 1 : 0, l.active ? 1 : 0
  ];
}

async function createLab(l, userId = null) {
  return db.tx(async (x) => {
    const r = await x.exec(
      `INSERT INTO laboratoires (nom, adresse, ville, telephone, email, horaires, description, latitude, longitude, image, horaires_json, creneau_minutes, capacite, domicile, actif)
       VALUES (${ph(15)})`,
      labParams(l)
    );
    await setLabAnalyses(r.insertId, l.analyses, x, userId);
    return r.insertId;
  });
}

/* `version` = version lue avant la modification. Renvoie false si quelqu'un a enregistré entre-temps :
   rien n'est écrit, pour ne pas effacer son travail (verrouillage optimiste). */
async function updateLab(id, l, { version, userId = null }) {
  return db.tx(async (x) => {
    const r = await x.exec(
      `UPDATE laboratoires SET nom=?, adresse=?, ville=?, telephone=?, email=?, horaires=?, description=?, latitude=?, longitude=?, image=?,
         horaires_json=?, creneau_minutes=?, capacite=?, domicile=?, actif=?, version = version + 1 WHERE id_laboratoire = ? AND version = ?`,
      [...labParams(l), id, version]
    );
    if (!r.affectedRows) return false;
    if (l.analyses) await setLabAnalyses(id, l.analyses, x, userId);
    return true;
  });
}

const setLabImage = (id, imgPath) => db.exec('UPDATE laboratoires SET image = ? WHERE id_laboratoire = ?', [imgPath, id]);
const deleteLab = (id) => db.exec('DELETE FROM laboratoires WHERE id_laboratoire = ?', [id]);

async function labImpact(id, today) {
  const [a] = await db.query('SELECT COUNT(*) AS c FROM rendez_vous WHERE id_laboratoire = ?', [id]);
  const [u] = await db.query(
    "SELECT COUNT(*) AS c FROM rendez_vous WHERE id_laboratoire = ? AND statut NOT IN ('annulé', 'refusé') AND date_rdv >= ?",
    [id, today]
  );
  const [n] = await db.query('SELECT COUNT(*) AS c FROM laboratoire_analyse WHERE id_laboratoire = ?', [id]);
  return { appointments: a.c, upcoming: u.c, analyses: n.c };
}

const labNameTaken = async (name, city, exceptId = 0) =>
  (await db.query('SELECT id_laboratoire FROM laboratoires WHERE nom = ? AND ville = ? AND id_laboratoire <> ?', [name, city, exceptId])).length > 0;

const labEmailTaken = async (email, exceptId = 0) =>
  (await db.query('SELECT id_laboratoire FROM laboratoires WHERE email = ? AND id_laboratoire <> ?', [email, exceptId])).length > 0;

module.exports = {
  listLabs,
  getLab,
  createLab,
  updateLab,
  setLabImage,
  deleteLab,
  labImpact,
  priceHistory,
  checks,
  labNameTaken,
  labEmailTaken
};
