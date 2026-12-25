/* ============================================================
   LabConnect – Modèle Laboratoires (`laboratoires`, `laboratoire_analyse`)
   ============================================================ */
'use strict';

const db = require('../config/database');
const { emptyHours, summarizeHoraires } = require('../utils/domain');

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
    analyses: analyses || [],
    services: (analyses || []).map((a) => a.name),
    minPrice: analyses && analyses.length ? Math.min(...analyses.map((a) => a.price)) : null
  };
}

async function analysesByLab(labIds, x = db) {
  const map = {};
  labIds.forEach((i) => { map[i] = []; });
  if (!labIds.length) return map;
  const rows = await x.query(
    `SELECT la.id_laboratoire, a.id_analyse, a.nom, a.categorie, a.description, la.prix
       FROM laboratoire_analyse la JOIN analyses a ON a.id_analyse = la.id_analyse
      WHERE la.id_laboratoire IN (${ph(labIds.length)}) ORDER BY a.categorie, a.nom`,
    labIds
  );
  rows.forEach((r) => map[r.id_laboratoire].push({
    id: r.id_analyse,
    name: r.nom,
    category: r.categorie,
    description: r.description || '',
    price: Number(r.prix)
  }));
  return map;
}

async function listLabs({ onlyActive = false } = {}, x = db) {
  const rows = await x.query(`SELECT * FROM laboratoires ${onlyActive ? 'WHERE actif = 1' : ''} ORDER BY ville, nom`);
  const map = await analysesByLab(rows.map((r) => r.id_laboratoire), x);
  return rows.map((r) => toLab(r, map[r.id_laboratoire]));
}

async function getLab(id, { onlyActive = false, lock = false } = {}, x = db) {
  const rows = await x.query(
    `SELECT * FROM laboratoires WHERE id_laboratoire = ? ${onlyActive ? 'AND actif = 1' : ''}${lock ? db.forUpdate : ''}`,
    [id]
  );
  if (!rows.length) return null;
  const map = await analysesByLab([rows[0].id_laboratoire], x);
  return toLab(rows[0], map[rows[0].id_laboratoire]);
}

async function setLabAnalyses(labId, items, x) {
  await x.exec('DELETE FROM laboratoire_analyse WHERE id_laboratoire = ?', [labId]);
  for (const it of items) {
    await x.exec('INSERT INTO laboratoire_analyse (id_laboratoire, id_analyse, prix) VALUES (?, ?, ?)', [labId, it.id, it.price]);
  }
}

function labParams(l) {
  return [
    l.name, l.address, l.city, l.phone, l.email, summarizeHoraires(l.hours), l.description || null,
    l.lat, l.lng, l.image || null, JSON.stringify(l.hours), l.slotMinutes, l.capacity,
    l.homeCollection ? 1 : 0, l.active ? 1 : 0
  ];
}

async function createLab(l) {
  return db.tx(async (x) => {
    const r = await x.exec(
      `INSERT INTO laboratoires (nom, adresse, ville, telephone, email, horaires, description, latitude, longitude, image, horaires_json, creneau_minutes, capacite, domicile, actif)
       VALUES (${ph(15)})`,
      labParams(l)
    );
    await setLabAnalyses(r.insertId, l.analyses, x);
    return r.insertId;
  });
}

async function updateLab(id, l) {
  return db.tx(async (x) => {
    await x.exec(
      `UPDATE laboratoires SET nom=?, adresse=?, ville=?, telephone=?, email=?, horaires=?, description=?, latitude=?, longitude=?, image=?,
         horaires_json=?, creneau_minutes=?, capacite=?, domicile=?, actif=? WHERE id_laboratoire = ?`,
      [...labParams(l), id]
    );
    if (l.analyses) await setLabAnalyses(id, l.analyses, x);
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
  labNameTaken,
  labEmailTaken
};
